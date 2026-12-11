<!--
SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>

SPDX-License-Identifier: CC0-1.0
-->

# Performance benchmark noise analysis (December 2026)

Analysis of the daily `Performance Test` workflow (`performance.yml`, large
profile, 3 repeats, wall-clock ms) covering **92 runs from 2026-09-11 to
2026-12-08** (73 success / 19 failure). Data sources: `performance-summary`
artifacts (22 surviving), `performance-artifacts` failure bundles (11), and
job logs for all runs (the reporter prints the full per-scenario table to the
log even on failure, so logs recover runs whose artifacts expired after 30
days). Raw dataset and scripts are one-off artifacts; this document is the
durable summary.

## 1. Failure-storm triage

Success rate dropped from **88% pre-#3505** (68/77, 2026-09-11 → 2026-11-22)
to **33% post-#3505** (5/15, 2026-11-23 → 2026-12-08). All post-merge
failures are in the measurement step, and every one lands in **one of two
mutation scenarios**, with two recurring error signatures:

| Date  | Run         | Failing scenario          | Failing phase           | Error                                         |
| ----- | ----------- | ------------------------- | ----------------------- | --------------------------------------------- |
| 12-08 | 48065136087 | edit-and-save-attribution | setup (tree navigation) | `toBeVisible` 15s: collapse arrow not found   |
| 12-07 | 47807875341 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 12-06 | 47636568606 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 12-05 | 47509237581 | edit-and-save-attribution | setup (tree navigation) | `toBeVisible` 15s: collapse arrow not found   |
| 12-04 | 47255686519 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 12-03 | 47000740000 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 12-01 | 46720518198 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 11-30 | 46408250090 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 11-28 | 46133022614 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |
| 11-24 | 45391376298 | edit-and-save-attribution | setup (tree navigation) | `toBeVisible` 15s: collapse arrow not found   |
| 11-20 | 44714225207 | bulk-link-signals         | teardown                | `locator.click` 30s: 'Clear filters' menuitem |

**No 60s-boundary timeouts.** The test-level timeout is 900s
(`playwright.config.ts`) and was never hit. Failures are 30s locator-timeouts
and 15s expect-timeouts — the UI is unresponsive for tens of seconds, not a
scenario running into a timeout boundary.

### Evidence for/against #3505 (autosave) as the destabilizer

For:

- The failure rate jumped ~15× exactly at the merge (67b7107, 2026-11-23
  10:03). Before the merge the same two signatures appeared only 3 times in
  77 runs (11-05 bulk-link teardown, 11-20 bulk-link teardown, 10-20
  edit-and-save setup).
- Both failing scenarios are mutations. The failing interactions sit in
  **setup/teardown phases between measured scenarios** — precisely where a
  background autosave (rewriting the 2M-resource zip) would compete with the
  UI. The measured `execute()` portions themselves wait for loading
  indicators, so the save lands after the measurement but before/while the
  next interactions run.

Against (or nuance):

- The error signatures pre-date #3505; autosave amplifies an existing race
  rather than creating a new failure mode.
- Measured mutation-scenario times did **not** regress post-merge:
  edit-and-save-attribution +1.6%, link-signal unchanged (~0.9s);
  bulk-link-signals actually got ~2× faster (6.4–8.3s → 2.4–4.1s).
- A pre-merge `workflow_dispatch` run from the autosave branch (707995d,
  2026-11-19) measured fast and did not fail — single sample, weak evidence.

**Verdict:** #3505 is very likely the amplifier that turned a sporadic flake
into a failure storm, but it is not the root cause. The UI becoming
unresponsive for >30s after bulk mutations is the root problem; autosave's
background zip rewrite makes it far more likely to be busy at teardown/setup
time.

## 2. Per-scenario noise ranking

"Noisy" = the run's own CV > 10% (matches the existing report convention).
Ranked by share of runs flagged noisy (91 runs with data, 2026-09-11 →
12-08; row-level flag only):

| Scenario                              | Kind      | Runs | Noisy % | Median CV | p90 CV |
| ------------------------------------- | --------- | ---- | ------- | --------- | ------ |
| application-startup                   | read-only | 91   | 97%     | 50.1%     | 104.6% |
| open-report-view.merged               | read-only | 82   | 57%     | 11.6%     | 35.3%  |
| sort-dense-signals-by-occurrence      | read-only | 89   | 27%     | 3.7%      | 22.8%  |
| filter-dense-signal-list              | read-only | 89   | 20%     | 6.5%      | 12.3%  |
| open-high-fanout-attribution-details  | read-only | 91   | 20%     | 5.2%      | 12.0%  |
| open-project-statistics               | read-only | 89   | 19%     | 3.2%      | 17.8%  |
| filter-attributions                   | read-only | 89   | 18%     | 3.4%      | 31.8%  |
| sort-signals                          | read-only | 89   | 17%     | 3.1%      | 26.9%  |
| edit-mixed-high-fanout…two-partitions | mutation  | 84   | 15%     | 2.6%      | 15.1%  |
| search-signals                        | read-only | 89   | 12%     | 4.2%      | 10.8%  |
| link-signal                           | mutation  | 89   | 7%      | 1.2%      | 3.9%   |

All other scenarios are noisy in <15% of runs (replace-high-fanout-attribution
shows 22%, but from only 9 runs — post-merge failures stop reporting after
the failing scenario, see section 3); the most stable are
search-high-fanout-linked-resources (0%), select-all-filtered-signals (0%),
merge-partitions (0%), load-file (1%), create-split.one-partition (1%).

**Important caveat:** much of this "noise" is not day-to-day variance but
one-time level shifts:

- The high-CV mode of search-signals / sort-signals /
  search-dense-signal-list / filter-attributions / open-report-view comes
  almost entirely from the **first 11 runs (Sept 11–21)**; these scenarios
  got ~5× faster on ~Sept 22 and stayed there. Overall CVs of 60–180% for
  these scenarios are an artifact of the level shift, not recurring noise.
- open-report-view stepped from ~2.5s to ~85ms on 2026-11-04.
- open-project-statistics stepped from ~450ms to ~1s on 2026-11-26
  (AI-attribution statistics, #3479).
- bulk-link-signals stepped from ~7s to ~3s with the #3505 merge.
- Within stable eras the typical scenario CV is only 1–5%.

There is also a recurring **bimodal ~1.5–1.6× pattern** affecting several
scenarios in the same run (link-signal ~0.9s vs ~1.4s, open-dense-signal-list
~0.87s vs ~1.39s, load-file ~39s vs ~60s). The modes correlate only partially
(29/43 runs agree on link-signal and dense-list mode), so this is partly a
run-level effect (suspected runner hardware variance) and partly
scenario-specific. Worth investigating separately; runner CPU model and
count are now recorded in the summary `environment` block, which should
settle it.

## 3. Pre/post-#3505 comparison (runs before vs on/after 2026-11-23)

Aggregates (median per-run CV across scenarios of that kind; "noisy" counts
only the row-level flag, i.e. the row's own CV > 10%):

| Kind      | Pre (n=2617 rows)                 | Post (n=496 rows)                 |
| --------- | --------------------------------- | --------------------------------- |
| mutation  | median 1.7%, p90 6.3%, 6% noisy   | median 1.7%, p90 14.8%, 13% noisy |
| read-only | median 2.2%, p90 15.5%, 17% noisy | median 2.3%, p90 12.8%, 13% noisy |

Measured means did not get slower post-merge — the largest apparent deltas
are explained by scenario-definition changes and level shifts, not by
autosave overhead in the measured window (bulk-link −64% is a real
improvement; open-report-view −96% and open-project-statistics +64% are the
Nov 4 / Nov 26 definition changes described above). Post-era per-scenario
statistics are additionally biased small-n because failing runs stop
reporting after the failing scenario (e.g. replace-high-fanout-attribution
and open-report-view.merged only have 9–10 post runs).

## 4. application-startup: structurally noisy on CI — yes

- Flagged noisy (CV > 10%) in **97% of 91 runs** (88 runs; the three
  exceptions are days without a cold-start outlier, CV 5–10%); median CV
  50%, p90 105%.
- Raw samples from the 33 artifact-backed runs show the cause precisely:
  **repeat 0 is the outlier in every single run** — 2–12× slower than
  repeats 1 and 2 (e.g. [5038, 490, 492] ms, [3162, 712, 716] ms). Repeats
  1–2 are tightly clustered (typically ~470–800 ms, CV of the pair well
  under 10%).
- This is a cold-start effect (first Electron launch on a fresh runner:
  cold disk caches, first-time unpacking), present since the first run and
  unrelated to #3505.

**Fix:** quarantine the warmup sample rather than discard it: exclude the
warmup repeat from the statistics (implemented in this change; the sample
remains part of the completeness validation and is reported separately as a
"Cold (ms)" column). Attributing its excess time was prototyped as an ad-hoc
launch-phase decomposition in the launch fixture and dropped in review —
hand-rolled profiling is too crude to attribute the delta reliably. The root
cause of the 2–12× delta is still only hypothesized to be cold caches;
settling it should rely on existing tooling (e.g. a Chrome trace of a cold
launch) instead of custom phase timing.

## 5. Proposed follow-up: release gating (sketch, not implemented)

The ticket's long-term goal is to gate release publication behind the
performance tests. The findings above suggest a design for a follow-up PR
(nothing below is implemented yet):

- **Durable history:** archive successful run summaries (wrapped with
  run/changelog metadata) to a dedicated branch such as `performance-data`,
  replacing the fragile last-success-artifact chain (30-day retention).
- **Baseline:** per scenario, the median of the last 7 successful runs'
  medians, with the regression margin taken from the spread actually
  observed in those runs. This absorbs the recurring ~1.5× runner
  bimodality (section 2) instead of blocking on it.
- **Blocking rules:** e.g. ≥3 scenarios beyond their margin, or any single
  scenario beyond twice its margin, confirmed by one automatic second
  measurement attempt; a crashed measurement blocks too — infrastructure
  failures must not silently publish.
- **Integration:** run the performance workflow before publishing (in
  parallel to the platform builds) and block `publish` unless it passes,
  with a dispatch input as the escape hatch.

## 6. Recommendations (December 2026)

Items 1, 3 and 5 are implemented in the same change: scenario-boundary save
settling, warmup-waived startup statistics, and runner CPU/autosave-interval
recording in the summary `environment` block. The noise policy stays a
single flat threshold (item 6): an acceptable noise level is chosen first
(10%, unchanged), and scenarios exceeding it are findings to investigate and
fix rather than being granted per-scenario budgets that codify historical
noise. The known above-threshold candidates are the bimodal runner pattern
(item 5) and startup before the warmup fix (item 3). Items 2 and 4 (durable
baseline storage and baseline resetting) remain open; section 5 sketches how
gating could build on them.

1. **Failure storm:** make inter-scenario phases resilient to background
   save activity — wait for save-worker idle (or a short quiet period)
   before teardown/setup interactions, and/or raise the teardown click
   timeout. The 2026-12-07 commit (5068d9243, "wait for filtered signals
   before bulk-link performance measurement") is a step in this direction;
   re-evaluate the failure rate after a few more daily runs.
2. **Baseline gating:** replace the last-success-artifact chain (30-day
   retention, fragile) with durable storage — e.g. commit the baseline
   summary to a branch or upload with 90-day retention (already used for
   release runs) plus fallback logic, and only gate on eras with compatible
   scenario definitions (the reporter already computes compatibility).
3. **Startup:** implement the warmup/waived-first-repeat fix (done: the
   warmup sample is quarantined from the statistics and reported
   separately); consider reporting median instead of mean for all scenarios (robust
   against the occasional single-sample spikes that drive most noisy
   flags).
4. **Level shifts:** when a scenario definition or relevant app change
   lands, reset the baseline for affected scenarios (the compatibility
   warnings already detect mismatches — make them reset rather than warn).
5. **Runner variance:** record runner CPU model / specs in the summary
   `environment` block to confirm or rule out the bimodal hardware effect;
   if confirmed, either normalize comparisons within runner class or accept
   the wider tolerance implied by it.
6. **Gating rule:** gate on medians across ≥3 recent same-era runs, exclude
   structurally noisy scenarios (startup until fixed), and treat CV > 10%
   within-era as the noise threshold.

## 7. Pre-existing noise inventory and stabilization plan

The changes in this PR (warmup quarantine, scenario-boundary save settling,
corrected noise accounting) are measurement hygiene; the ticket's goal is to
stabilize the scenarios that were regularly noisy before autosave existed
(landed on main 2026-11-19). Slicing the same dataset by era confirms
substantial pre-autosave noise. Per-scenario noisy rates (own CV > 10%)
over the 2026-09-11 → 2026-11-18 runs:

| Scenario                              | Runs | Noisy % | Median CV | p90 CV |
| ------------------------------------- | ---- | ------- | --------- | ------ |
| open-report-view.merged               | 66   | 59%     | 11.6%     | 35.3%  |
| filter-dense-signal-list              | 69   | 23%     | 6.3%      | 13.5%  |
| open-high-fanout-attribution-details  | 71   | 23%     | 5.3%      | 12.0%  |
| sort-dense-signals-by-occurrence      | 69   | 23%     | 3.7%      | 19.9%  |
| filter-attributions                   | 69   | 22%     | 2.7%      | 33.1%  |
| sort-signals                          | 69   | 20%     | 3.1%      | 28.6%  |
| open-project-statistics               | 69   | 19%     | 3.4%      | 15.0%  |
| edit-mixed-high-fanout…two-partitions | 69   | 14%     | 2.5%      | 14.7%  |
| search-dense-signal-list              | 69   | 14%     | 4.3%      | 11.6%  |

(application-startup, 96% noisy in the same era, is addressed by the warmup
quarantine in this change.)

Two signatures:

- **Spike-dominated:** sort-dense-signals-by-occurrence, sort-signals,
  filter-attributions, and expand-high-fanout-linked-resources have median
  CVs of only 2–4% but p90 CVs of 20–33% — occasional runs in which a
  single repeat blows up, consistent with the bimodal ~1.5–1.6× pattern
  from section 2.
- **Systematically noisy:** open-report-view.merged has a median CV of
  ~11.6% in every era (59% noisy pre-autosave, 80% in the 5-run
  autosave-before-merge window, 50% post-merge) — this needs a dedicated
  cause investigation, not a statistics change.

Stabilization plan (follow-ups, tracked as issues; none are part of this
change):

1. **Median-based statistics** for reporting and baseline comparisons, so
   single-sample spikes stop dominating the noisy flag and comparison
   deltas; requires resetting stored baselines (section 6, item 4).
2. **Bimodal runner pattern:** confirm it with the `cpuModel`/`cpuCount`
   now recorded in the summary `environment` block (a manually dispatched
   run on this branch starts collecting them), then either normalize
   comparisons within a runner class or set margins accordingly.
3. **open-report-view.merged investigation:** capture a trace of a flagged
   run and compare fast vs slow repeats.
4. **Spike attribution** for the sort-_/filter-_ scenarios via
   `PERFORMANCE_TRACING` on flagged runs; if the spikes turn out to be the
   run-level pattern from item 2, close as a duplicate of it.
