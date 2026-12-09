// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
// Builds a synthesized gate baseline from recent performance-summary records
// (the performance-data branch history): per scenario, gate against the
// median of the last N records' medians, with the margin derived from the
// spread actually observed across those runs. This absorbs recurring
// run-to-run variation (including the observed bimodal ~1.5x runner effect)
// instead of hard-coding thresholds that age badly.
//
// CLI:
//   node tools/perf-baseline.mjs --history-dir <dir> --out <baseline.json>
//                                [--records 7] [--min-records 3]
//
// Exits 0 and writes the file when enough valid records exist; exits 1
// (no output file) when the history is too sparse, so callers fall back to
// artifact baselines.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HISTORY_RECORD_COUNT_DEFAULT = 7;
const MINIMUM_RECORD_COUNT_DEFAULT = 3;
const DEFAULT_GATE_MARGIN_PERCENT = 10;

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}
function scenarioKey(result) {
  return [
    result.profile,
    result.scenario,
    result.operation,
    result.variant,
  ].join('\u0000');
}

export function isUsableBaselineRecord(record) {
  const summary = record?.summary;
  return (
    summary !== null &&
    typeof summary === 'object' &&
    summary.testStatus === 'passed' &&
    summary.complete === true &&
    summary.validForBaseline === true &&
    Array.isArray(summary.results) &&
    summary.results.length > 0
  );
}

function buildGateBaseline(
  records,
  { historyRecordCount = HISTORY_RECORD_COUNT_DEFAULT } = {},
) {
  const usable = records
    .filter(isUsableBaselineRecord)
    .sort((left, right) =>
      String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? '')),
    )
    .slice(-historyRecordCount);

  if (usable.length === 0) {
    return null;
  }

  const byKey = new Map();
  for (const record of usable) {
    for (const result of record.summary.results) {
      const key = scenarioKey(result);
      const group = byKey.get(key) ?? [];
      group.push(result.statistics.medianMs);
      byKey.set(key, group);
    }
  }

  const newest = usable.at(-1).summary;
  const newestByKey = new Map(
    newest.results.map((result) => [scenarioKey(result), result]),
  );
  const gateMargins = {
    defaultNoisyCvThresholdPercent: DEFAULT_GATE_MARGIN_PERCENT,
    noisyCvThresholdPercentByScenario: {},
  };
  const results = [];
  for (const [key, medians] of byKey) {
    const template = newestByKey.get(key);
    if (template === undefined) {
      // The newest run no longer reports this scenario; its definition most
      // likely changed, so comparing against old samples is misleading.
      continue;
    }
    const baselineMedianMs = median(medians);
    // Margin: observed spread of the history relative to its median, so
    // known run-to-run variance does not block releases while a regression
    // beyond the historic envelope stays detectable.
    const spreadRatio =
      baselineMedianMs === 0
        ? 0
        : (100 * (Math.max(...medians) - Math.min(...medians))) /
          baselineMedianMs;
    results.push({
      ...template,
      statistics: {
        ...template.statistics,
        medianMs: Number(baselineMedianMs.toFixed(2)),
      },
      samples: [],
    });
    if (spreadRatio > DEFAULT_GATE_MARGIN_PERCENT) {
      gateMargins.noisyCvThresholdPercentByScenario[template.scenario] =
        Math.ceil(spreadRatio);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    testStatus: 'passed',
    expectedSampleCount: usable.at(-1).summary.expectedSampleCount ?? 1,
    complete: true,
    validForBaseline: true,
    validationErrors: [],
    environment: usable.at(-1).summary.environment ?? null,
    seed: usable.at(-1).summary.seed ?? null,
    synthesized: {
      fromRecordCount: usable.length,
      records: usable.map((record) => ({
        githubRunId: record.githubRunId,
        sha: record.sha,
        createdAt: record.createdAt,
        tag: record.tag ?? null,
      })),
    },
    gateMargins,
    results: results.sort((left, right) =>
      left.scenario.localeCompare(right.scenario),
    ),
  };
}

export function buildGateBaselineWithMinimum(
  records,
  { historyRecordCount, minimumRecordCount },
) {
  const usableCount = records.filter(isUsableBaselineRecord).length;
  if (usableCount < minimumRecordCount) {
    return null;
  }
  return buildGateBaseline(records, { historyRecordCount });
}

function readHistoryRecord(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function main() {
  const argv = process.argv.slice(2);
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    const value = argv[index + 1];
    switch (name) {
      case '--history-dir':
        options.historyDir = value;
        break;
      case '--out':
        options.outPath = value;
        break;
      case '--records':
        options.records = Number(value);
        break;
      case '--min-records':
        options.minRecords = Number(value);
        break;
      default:
        throw new Error(`Unrecognized argument: ${name}`);
    }
  }
  const historyRecordCount = options.records ?? HISTORY_RECORD_COUNT_DEFAULT;
  const minimumRecordCount = options.minRecords ?? MINIMUM_RECORD_COUNT_DEFAULT;
  const records = fs
    .readdirSync(options.historyDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => readHistoryRecord(path.join(options.historyDir, name)))
    .filter((record) => record !== null);

  const baseline = buildGateBaselineWithMinimum(records, {
    historyRecordCount,
    minimumRecordCount,
  });
  if (baseline === null) {
    console.log(
      `Performance history in ${options.historyDir} has fewer than ${minimumRecordCount} usable records; no history baseline was built.`,
    );
    process.exitCode = 1;
    return;
  }
  fs.mkdirSync(path.dirname(options.outPath), { recursive: true });
  fs.writeFileSync(options.outPath, JSON.stringify(baseline, null, 2));
  console.log(
    `Built a gate baseline from ${baseline.synthesized.fromRecordCount} history records (${
      Object.keys(baseline.gateMargins.noisyCvThresholdPercentByScenario).length
    } scenarios with widened margins).`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
