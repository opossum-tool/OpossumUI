// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';

import {
  classifyMeasurement,
  evaluateGate,
  VERDICT_CRASHED,
  VERDICT_NO_BASELINE,
  VERDICT_PASS,
  VERDICT_REGRESSED,
} from '../../../../tools/perf-gate.mjs';

const DEFAULT_BUDGETS = {
  defaultNoisyCvThresholdPercent: 10,
  noisyCvThresholdPercentByScenario: {
    'filter-attributions': 34,
    'open-report-view.merged': 37,
  },
};

type SummaryOverrides = Record<string, unknown>;

function createResult(
  scenario: string,
  medianMs: number,
  overrides: SummaryOverrides = {},
) {
  return {
    scenario,
    operation: scenario,
    variant: 'baseline',
    profile: 'large',
    statistics: { medianMs },
    ...overrides,
  };
}

function createSummary(results: unknown[], overrides: SummaryOverrides = {}) {
  return {
    testStatus: 'passed',
    complete: true,
    validForBaseline: true,
    results,
    ...overrides,
  };
}

describe('classifyMeasurement', () => {
  it('accepts a complete passed summary', () => {
    expect(classifyMeasurement(createSummary([createResult('a', 1)]))).toBe(
      'usable',
    );
  });

  it.each([
    ['missing summary', null],
    [
      'failed run',
      createSummary([createResult('a', 1)], { testStatus: 'failed' }),
    ],
    [
      'incomplete run',
      createSummary([createResult('a', 1)], { complete: false }),
    ],
    [
      'baseline-invalid run',
      createSummary([createResult('a', 1)], { validForBaseline: false }),
    ],
    ['no results', createSummary([])],
  ])('rejects: %s', (_label, summary) => {
    expect(classifyMeasurement(summary)).toBe('unusable');
  });
});

describe('evaluateGate', () => {
  it('passes when scenarios stay within their margins', () => {
    const outcome = evaluateGate({
      current: createSummary([
        createResult('load-file', 1050),
        createResult('filter-attributions', 1300),
      ]),
      baseline: createSummary([
        createResult('load-file', 1000),
        createResult('filter-attributions', 1000),
      ]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_PASS);
  });

  it('applies per-scenario noise budgets instead of the default margin', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('filter-attributions', 1299)]),
      baseline: createSummary([createResult('filter-attributions', 1000)]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_PASS);
  });

  it('blocks on severe individual regressions', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('load-file', 1250)]),
      baseline: createSummary([createResult('load-file', 1000)]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_REGRESSED);
    expect(outcome.regressions[0]).toMatchObject({
      scenario: 'load-file',
      severe: true,
      percentageChange: 25,
    });
  });

  it('blocks when three or more scenarios regress', () => {
    const outcome = evaluateGate({
      current: createSummary([
        createResult('a', 112),
        createResult('b', 113),
        createResult('c', 114),
      ]),
      baseline: createSummary([
        createResult('a', 100),
        createResult('b', 100),
        createResult('c', 100),
      ]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_REGRESSED);
    expect(outcome.regressions.every((entry) => !entry.severe)).toBe(true);
  });

  it('passes when fewer than three mild scenarios regress without severity', () => {
    const outcome = evaluateGate({
      current: createSummary([
        createResult('a', 118),
        createResult('b', 119),
        createResult('c', 100),
      ]),
      baseline: createSummary([
        createResult('a', 100),
        createResult('b', 100),
        createResult('c', 100),
      ]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_PASS);
    expect(outcome.regressions).toHaveLength(2);
  });

  it('never blocks on improvements', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('a', 50)]),
      baseline: createSummary([createResult('a', 100)]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_PASS);
    expect(outcome.regressions).toHaveLength(0);
  });

  it('unmatched scenarios are ignored for the verdict', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('a', 1180), createResult('new', 1)]),
      baseline: createSummary([createResult('a', 1000)]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_PASS);
    expect(outcome.unmatchedCurrentScenarios).toEqual(['new']);
  });
  it('treats a missing baseline as fail-open', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('a', 1000)]),
      baseline: null,
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_NO_BASELINE);
  });

  it('treats an unusable baseline as fail-open', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('a', 1000)]),
      baseline: createSummary([createResult('a', 1000)], {
        testStatus: 'failed',
      }),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_NO_BASELINE);
  });

  it('treats zero scenario overlap as fail-open', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('renamed', 1000)]),
      baseline: createSummary([createResult('a', 1000)]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_NO_BASELINE);
  });

  it('reports a crash for unusable measurements', () => {
    const outcome = evaluateGate({
      current: createSummary([createResult('a', 1000)], {
        testStatus: 'timedout',
      }),
      baseline: createSummary([createResult('a', 1000)]),
      budgets: DEFAULT_BUDGETS,
    });

    expect(outcome.verdict).toBe(VERDICT_CRASHED);
  });

  it('prefers margins carried by synthesized history baselines', () => {
    const historyBaseline = {
      ...createSummary([createResult('bimodal', 1000)]),
      gateMargins: {
        defaultNoisyCvThresholdPercent: 10,
        noisyCvThresholdPercentByScenario: { bimodal: 60 },
      },
    };
    const outcome = evaluateGate({
      current: createSummary([createResult('bimodal', 1400)]),
      baseline: historyBaseline,
      budgets: DEFAULT_BUDGETS,
    });

    // +40% is within the history-derived margin, above the default.
    expect(outcome.verdict).toBe(VERDICT_PASS);
  });
});
