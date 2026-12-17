// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';

import {
  type AggregatedPerformanceResult,
  aggregatePerformanceResults,
  comparePerformanceSummaries,
  findPerformanceComparisonResult,
  type PerformanceResult,
  type PerformanceSummary,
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
    expect(warm.samples).toHaveLength(2);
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
    const comparisonResult = findPerformanceComparisonResult(comparison, cold)!;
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

function createAggregatedResult(
  overrides: Partial<AggregatedPerformanceResult> & { scenario: string },
): AggregatedPerformanceResult {
  return {
    scenario: overrides.scenario,
    operation: overrides.operation ?? overrides.scenario,
    variant: overrides.variant ?? 'baseline',
    profile: overrides.profile ?? 'test',
    samples: overrides.samples ?? [],
    statistics: overrides.statistics ?? {
      meanMs: 100,
      medianMs: 100,
      sampleStandardDeviationMs: null,
      coefficientOfVariationPercent: null,
      minimumMs: 100,
      maximumMs: 100,
    },
    noisy: overrides.noisy ?? null,
  };
}

function createSummary(options: {
  environment?: Record<string, unknown>;
  results?: Array<AggregatedPerformanceResult>;
}): PerformanceSummary {
  return {
    generatedAt: '2026-12-08T00:00:00.000Z',
    testStatus: 'passed',
    expectedSampleCount: 3,
    complete: true,
    validForBaseline: true,
    validationErrors: [],
    environment: options.environment ?? null,
    seed: 1,
    results: options.results ?? [],
    comparisons: [],
  };
}

describe('comparePerformanceSummaries environment compatibility', () => {
  it('warns when a comparable environment field changed', () => {
    const baseline = createSummary({
      environment: { buildType: 'release', platform: 'linux' },
    });
    const current = createSummary({
      environment: { buildType: 'release', platform: 'darwin' },
    });

    const comparison = comparePerformanceSummaries(current, baseline);

    expect(comparison.compatible).toBe(false);
    expect(comparison.compatibilityWarnings).toHaveLength(1);
    expect(comparison.compatibilityWarnings[0]).toContain(
      'Run environment changed: platform changed from "linux" to "darwin"',
    );
  });

  it('treats runner hardware drift as informational only', () => {
    const baseline = createSummary({
      environment: { platform: 'linux', cpuModel: 'Model A', cpuCount: 4 },
    });
    const current = createSummary({
      environment: { platform: 'linux', cpuModel: 'Model B', cpuCount: 8 },
    });

    const comparison = comparePerformanceSummaries(current, baseline);

    expect(comparison.compatible).toBe(true);
    expect(comparison.compatibilityWarnings).toHaveLength(0);
    expect(comparison.informationalWarnings).toHaveLength(2);
    expect(comparison.informationalWarnings[0]).toContain('cpuModel');
  });

  it('treats an absent autosave interval as equal to null', () => {
    const baseline = createSummary({ environment: { platform: 'linux' } });
    const current = createSummary({
      environment: { platform: 'linux', autosaveIntervalMs: null },
    });

    const comparison = comparePerformanceSummaries(current, baseline);

    expect(comparison.compatible).toBe(true);
    expect(comparison.compatibilityWarnings).toHaveLength(0);
    expect(comparison.informationalWarnings).toHaveLength(0);
  });
});

describe('single-sample reporting', () => {
  it('annotates single-sample results in the markdown table', () => {
    const summary = createSummary({
      results: [
        createAggregatedResult({
          scenario: 'load-file',
          samples: [{ repeatIndex: 0, durationMs: 300 }],
        }),
      ],
    });

    const view = renderPerformanceMarkdown(summary);

    expect(view).toContain('— (1 sample)');
  });
});
