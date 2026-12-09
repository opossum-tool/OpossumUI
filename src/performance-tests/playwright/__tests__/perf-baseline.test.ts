// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';

import {
  buildGateBaselineWithMinimum,
  isUsableBaselineRecord,
} from '../../../../tools/perf-baseline.mjs';

const MARGIN_DEFAULT = 10;

type GateBaseline = NonNullable<
  ReturnType<typeof buildGateBaselineWithMinimum>
>;

type GateMargins = Record<string, number | undefined>;

function createRecord(
  runId: number,
  createdAt: string,
  scenarioMedians: Record<string, number>,
  overrides: Record<string, unknown> = {},
) {
  return {
    githubRunId: runId,
    createdAt,
    sha: `deadbee${runId}`,
    tag: null,
    summary: {
      testStatus: 'passed',
      complete: true,
      validForBaseline: true,
      expectedSampleCount: 3,
      results: Object.entries(scenarioMedians).map(([scenario, medianMs]) => ({
        scenario,
        operation: scenario,
        variant: 'baseline',
        profile: 'large',
        statistics: { medianMs },
      })),
      ...overrides,
    },
  };
}

function buildBaselineOrFail(
  records: unknown[],
  options: {
    historyRecordCount: number;
    minimumRecordCount: number;
  },
): GateBaseline {
  const baseline = buildGateBaselineWithMinimum(records, options);
  if (baseline === null) {
    throw new Error('Expected enough usable history records.');
  }
  return baseline;
}

describe('isUsableBaselineRecord', () => {
  it('rejects failed or incomplete run summaries', () => {
    const failed = createRecord(
      1,
      '2026-12-01',
      { a: 1 },
      {
        testStatus: 'failed',
      },
    );
    const incomplete = createRecord(
      2,
      '2026-12-02',
      { a: 1 },
      {
        complete: false,
      },
    );
    expect(isUsableBaselineRecord(failed)).toBe(false);
    expect(isUsableBaselineRecord(incomplete)).toBe(false);
  });
});

describe('buildGateBaselineWithMinimum', () => {
  it('requires the minimum number of usable records', () => {
    const records = [createRecord(1, '2026-12-01', { a: 100 })];
    expect(
      buildGateBaselineWithMinimum(records, {
        historyRecordCount: 3,
        minimumRecordCount: 3,
      }),
    ).toBeNull();
  });

  it('uses only the newest records for comparison', () => {
    const records = [
      createRecord(1, '2026-12-01', { load: 100 }),
      createRecord(2, '2026-12-02', { load: 200 }),
      createRecord(3, '2026-12-03', { load: 300 }),
      createRecord(4, '2026-12-04', { load: 400 }),
    ];
    const baseline = buildBaselineOrFail(records, {
      historyRecordCount: 2,
      minimumRecordCount: 2,
    });

    // Median of the two newest medians.
    expect(baseline.results[0].statistics.medianMs).toBe(350);
    expect(
      baseline.synthesized.records.map(
        (r: { githubRunId: number }) => r.githubRunId,
      ),
    ).toEqual([3, 4]);
  });

  it('derives margins from the observed historical spread', () => {
    // Bimodal-like history: 870 and 1390 ms modes.
    const records = [
      createRecord(1, '2026-12-01', { dense: 1390 }),
      createRecord(2, '2026-12-02', { dense: 875 }),
      createRecord(3, '2026-12-03', { dense: 1390 }),
      createRecord(4, '2026-12-04', { dense: 870 }),
      createRecord(5, '2026-12-05', { dense: 1385 }),
    ];
    const baseline = buildBaselineOrFail(records, {
      historyRecordCount: 5,
      minimumRecordCount: 3,
    });
    const margins = baseline.gateMargins
      .noisyCvThresholdPercentByScenario as GateMargins;

    expect(baseline.results[0].statistics.medianMs).toBe(1385);
    expect(margins.dense).toBeGreaterThan(MARGIN_DEFAULT);
    expect(margins.dense).toBeGreaterThanOrEqual(
      Math.ceil((100 * (1390 - 870)) / 1385),
    );
  });

  it('keeps the default margin for stable scenarios', () => {
    const records = [
      createRecord(1, '2026-12-01', { stable: 1000 }),
      createRecord(2, '2026-12-02', { stable: 1010 }),
      createRecord(3, '2026-12-03', { stable: 1005 }),
    ];
    const baseline = buildBaselineOrFail(records, {
      historyRecordCount: 3,
      minimumRecordCount: 3,
    });
    const margins = baseline.gateMargins
      .noisyCvThresholdPercentByScenario as GateMargins;

    expect(margins.stable).toBeUndefined();
    expect(baseline.results[0].statistics.medianMs).toBe(1005);
  });

  it('drops scenarios that the newest run no longer reports', () => {
    const records = [
      createRecord(1, '2026-12-01', { old: 100, kept: 100 }),
      createRecord(2, '2026-12-02', { old: 110, kept: 100 }),
      createRecord(3, '2026-12-03', { kept: 100 }),
    ];
    const baseline = buildBaselineOrFail(records, {
      historyRecordCount: 3,
      minimumRecordCount: 3,
    });

    expect(
      baseline.results.map((r: { scenario: string }) => r.scenario),
    ).toEqual(['kept']);
  });

  it('synthesizes a summary the gate classifies as usable', () => {
    const records = [
      createRecord(1, '2026-12-01', { a: 100 }),
      createRecord(2, '2026-12-02', { a: 105 }),
      createRecord(3, '2026-12-03', { a: 102 }),
    ];
    const baseline = buildBaselineOrFail(records, {
      historyRecordCount: 3,
      minimumRecordCount: 3,
    });

    expect(baseline.testStatus).toBe('passed');
    expect(baseline.complete).toBe(true);
    expect(baseline.validForBaseline).toBe(true);
    expect(baseline.results.length).toBeGreaterThan(0);
  });
});
