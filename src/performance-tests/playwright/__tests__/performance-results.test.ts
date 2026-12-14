// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';

import {
  aggregatePerformanceResults,
  comparePerformanceSummaries,
  findPerformanceComparisonResult,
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

describe('aggregatePerformanceResults cold-startup separation', () => {
  it('separates the cold repeat into its own benchmark result', () => {
    const summary = aggregatePerformanceResults(
      createRun('application-startup', [5000, 500, 520]),
      3,
    );

    expect(summary.results).toHaveLength(2);
    const warm = summary.results[0];
    expect(warm).toMatchObject({
      scenario: 'application-startup',
      variant: 'baseline',
    });
    expect(warm.samples).toHaveLength(3);
    expect(warm.statistics.meanMs).toBe(510);
    expect(warm.statistics.minimumMs).toBe(500);
    expect(warm.statistics.maximumMs).toBe(520);
    const cold = summary.results[1];
    expect(cold).toMatchObject({
      scenario: 'application-startup',
      variant: 'cold',
    });
    expect(cold.samples).toHaveLength(1);
    expect(cold.statistics.meanMs).toBe(5000);
  });

  it('emits no separate result for non-exempt scenarios', () => {
    const summary = aggregatePerformanceResults(
      createRun('load-file', [5000, 500, 520]),
      3,
    );

    expect(summary.results).toHaveLength(1);
    expect(summary.results[0].variant).toBe('baseline');

    const result = summary.results[0];
    expect(result.statistics.meanMs).toBeCloseTo((5000 + 500 + 520) / 3);
  });

  it('falls back to all samples when only the warmup exists', () => {
    const summary = aggregatePerformanceResults(
      createRun('application-startup', [900]),
      1,
    );

    expect(summary.results).toHaveLength(1);
    expect(summary.results[0].statistics.meanMs).toBe(900);
  });
});

describe('cold-startup reporting', () => {
  it('renders the cold sample as a separate benchmark result row', () => {
    const summary = aggregatePerformanceResults(
      [
        ...createRun('application-startup', [5000, 500, 520]),
        ...createRun('load-file', [300, 320, 340]),
      ],
      3,
    );

    const view = renderPerformanceMarkdown(summary);
    expect(view).not.toContain('Cold (ms)');
    expect(view).toContain('| application-startup (cold) |');
    expect(view).toContain('| 5000.00 |');
  });

  it('compares the cold result against its own baseline entry', () => {
    const baseline = aggregatePerformanceResults(
      createRun('application-startup', [4000, 480, 520]),
      3,
    );
    const current = aggregatePerformanceResults(
      createRun('application-startup', [5000, 500, 520]),
      3,
    );
    const comparison = comparePerformanceSummaries(current, baseline);
    const cold = current.results.find(({ variant }) => variant === 'cold')!;

    expect(cold).toBeDefined();
    const comparisonResult = findPerformanceComparisonResult(
      comparison,
      cold,
    )!;
    expect(comparisonResult.baselineMeanMs).toBe(4000);
    expect(comparisonResult.currentMeanMs).toBe(5000);
    expect(comparisonResult.percentageChange).toBeCloseTo(25);
  });
});

describe('aggregatePerformanceResults noisy flag', () => {
  it('does not flag scenarios within the flat noise threshold', () => {
    const summary = aggregatePerformanceResults(
      createRun('filter-attributions', [1000, 1050, 1100]),
      3,
    );

    expect(summary.results[0].noisy).toBe(false);
  });

  it('flags scenarios above the flat noise threshold', () => {
    const summary = aggregatePerformanceResults(
      createRun('load-file', [1000, 1400, 1050]),
      3,
    );

    // CV ~20% > 10% threshold.
    expect(summary.results[0].noisy).toBe(true);
  });
});
