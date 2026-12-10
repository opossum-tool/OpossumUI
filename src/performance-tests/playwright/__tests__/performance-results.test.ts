// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';

import { getNoisyCvThresholdPercent } from '../noise-budgets';
import {
  aggregatePerformanceResults,
  type PerformanceResult,
  renderPerformanceMarkdown,
} from '../performance-results';

function createResult(overrides: {
  scenario: string;
  repeatIndex: number;
  durationMs: number;
}): PerformanceResult {
  return {
    scenario: overrides.scenario,
    operation: overrides.scenario,
    variant: 'baseline',
    profile: 'test',
    seed: 1,
    repeatIndex: overrides.repeatIndex,
    durationMs: overrides.durationMs,
    measuredAt: '2026-12-08T00:00:00.000Z',
    environment: {},
  };
}

function createRun(
  scenario: string,
  durations: Array<number>,
): Array<PerformanceResult> {
  return durations.map((durationMs, repeatIndex) =>
    createResult({ scenario, repeatIndex, durationMs }),
  );
}

describe('aggregatePerformanceResults warmup exclusion', () => {
  it('excludes the warmup repeat from application-startup statistics', () => {
    const summary = aggregatePerformanceResults(
      createRun('application-startup', [5000, 500, 520]),
      3,
    );

    const result = summary.results[0];
    expect(result.samples).toHaveLength(3);
    expect(result.statistics.meanMs).toBe(510);
    expect(result.statistics.minimumMs).toBe(500);
    expect(result.statistics.maximumMs).toBe(520);
    // The warmup sample is quarantined, not discarded.
    expect(result.warmupStatistics?.meanMs).toBe(5000);
    expect(result.warmupStatistics?.maximumMs).toBe(5000);
  });

  it('exposes no warmup statistics for non-exempt scenarios', () => {
    const summary = aggregatePerformanceResults(
      createRun('load-file', [5000, 500, 520]),
      3,
    );

    expect(summary.results[0].warmupStatistics).toBeNull();
  });

  it('keeps all samples for non-exempt scenarios', () => {
    const summary = aggregatePerformanceResults(
      createRun('load-file', [5000, 500, 520]),
      3,
    );

    const result = summary.results[0];
    expect(result.statistics.meanMs).toBeCloseTo((5000 + 500 + 520) / 3);
  });

  it('falls back to all samples when only the warmup exists', () => {
    const summary = aggregatePerformanceResults(
      createRun('application-startup', [900]),
      1,
    );

    expect(summary.results[0].statistics.meanMs).toBe(900);
  });
});

describe('warmup reporting', () => {
  it('renders quarantined warmup samples as a separate column', () => {
    const summary = aggregatePerformanceResults(
      [
        ...createRun('application-startup', [5000, 500, 520]),
        ...createRun('load-file', [300, 320, 340]),
      ],
      3,
    );

    const view = renderPerformanceMarkdown(summary);
    expect(view).toContain('Cold (ms)');
    expect(view).toContain('| 5000.00 |');
    expect(view).toContain('| — ');
  });

  it('omits the cold column when no quarantined sample exists', () => {
    const summary = aggregatePerformanceResults(
      createRun('load-file', [300, 320, 340]),
      3,
    );

    const view = renderPerformanceMarkdown(summary);
    expect(view).not.toContain('Cold (ms)');
  });
});

describe('startup phase attribution', () => {
  it('accepts startup phase decomposition in results', () => {
    const results = createRun('application-startup', [5000, 500, 520]);
    for (const result of results) {
      result.startupPhases = {
        mainBootMs: 100,
        playwrightOverheadMs: 4000,
        rendererToDomMs: 200,
        domToReadyMs: 700,
      };
    }
    const summary = aggregatePerformanceResults(results, 3);

    expect(summary.complete).toBe(true);
    expect(summary.results[0].statistics.meanMs).toBe(510);
  });

  it('stays complete without startup phases', () => {
    const summary = aggregatePerformanceResults(
      createRun('application-startup', [5000, 500, 520]),
      3,
    );

    expect(summary.complete).toBe(true);
  });
});

describe('aggregatePerformanceResults noise budgets', () => {
  it('does not flag scenarios within their historical noise budget', () => {
    // filter-attributions has a budget of 34%; ~20% CV is not noisy.
    const summary = aggregatePerformanceResults(
      createRun('filter-attributions', [1000, 1250, 1100]),
      3,
    );

    expect(summary.results[0].noisy).toBe(false);
  });

  it('flags scenarios above their noise budget', () => {
    const summary = aggregatePerformanceResults(
      createRun('load-file', [1000, 1400, 1050]),
      3,
    );

    // load-file uses the default budget of 10%; ~20% CV is noisy.
    expect(summary.results[0].noisy).toBe(true);
  });
});

describe('getNoisyCvThresholdPercent', () => {
  it('returns scenario budgets where defined', () => {
    expect(getNoisyCvThresholdPercent('filter-attributions')).toBe(34);
    expect(getNoisyCvThresholdPercent('open-report-view.merged')).toBe(37);
  });

  it('falls back to the default threshold', () => {
    expect(getNoisyCvThresholdPercent('load-file')).toBe(10);
    expect(getNoisyCvThresholdPercent('unknown-scenario')).toBe(10);
  });
});
