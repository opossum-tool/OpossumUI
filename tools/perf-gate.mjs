// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
// Release performance gate: decides whether a release candidate's
// performance measurement regressed against its baseline. See
// docs/performance-noise-analysis-2026-12.md for the rationale.
//
// CLI (used by .github/workflows/performance.yml):
//   node tools/perf-gate.mjs --current <summary.json> [--baseline <summary.json>]
//                            [--budgets <noise-budgets.json>]
//                            [--conclusion <conclusion.json>]
//
// Exit codes: 0 pass / no baseline (fail-open), 1 regressed, 2 crashed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERDICT_PASS = 'pass';
export const VERDICT_REGRESSED = 'regressed';
export const VERDICT_CRASHED = 'crashed';
export const VERDICT_NO_BASELINE = 'no-baseline';

/**
 * A regression is release-blocking if at least AGGREGATE_REGRESSION_COUNT
 * scenarios exceed their margin, or if a single scenario is so much slower
 * that even twice its margin is exceeded (a severe regression).
 */
const AGGREGATE_REGRESSION_COUNT = 3;
const SEVERE_REGRESSION_FACTOR = 2;

const DEFAULT_BUDGETS_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'performance-tests',
  'playwright',
  'noise-budgets.json',
);

/**
 * A measurement is usable for a gate decision only if the whole benchmark
 * suite passed and reported a complete, baseline-valid summary. Anything
 * else (a crashed or failed run) carries no verdict of its own.
 */
export function classifyMeasurement(summary) {
  if (summary === null || typeof summary !== 'object') {
    return 'unusable';
  }
  if (
    summary.testStatus !== 'passed' ||
    summary.complete !== true ||
    summary.validForBaseline !== true
  ) {
    return 'unusable';
  }
  if (!Array.isArray(summary.results) || summary.results.length === 0) {
    return 'unusable';
  }
  return 'usable';
}

function scenarioKey(result) {
  return [
    result.profile,
    result.scenario,
    result.operation,
    result.variant,
  ].join('\u0000');
}

export function evaluateGate({
  current,
  baseline,
  budgets = {
    defaultNoisyCvThresholdPercent: 10,
    noisyCvThresholdPercentByScenario: {},
  },
}) {
  // Synthesized history baselines (see tools/perf-baseline.mjs) carry margins
  // derived from their own observed spread; they are authoritative because
  // they reflect recent, era-matched run-to-run variance.
  const effectiveBudgets = baseline?.gateMargins ?? budgets;
  const currentClass = classifyMeasurement(current);
  if (currentClass === 'unusable') {
    return {
      verdict: VERDICT_CRASHED,
      reason: 'The performance measurement is not complete and passed.',
      matchedScenarioCount: 0,
      unmatchedCurrentScenarios: [],
      regressions: [],
    };
  }

  if (baseline === null || baseline === undefined) {
    return {
      verdict: VERDICT_NO_BASELINE,
      reason: 'No baseline summary was provided; comparisons are unavailable.',
      matchedScenarioCount: 0,
      unmatchedCurrentScenarios: [],
      regressions: [],
    };
  }
  if (classifyMeasurement(baseline) === 'unusable') {
    return {
      verdict: VERDICT_NO_BASELINE,
      reason: 'The baseline summary is not complete and passed.',
      matchedScenarioCount: 0,
      unmatchedCurrentScenarios: [],
      regressions: [],
    };
  }

  const baselineByKey = new Map(
    baseline.results.map((result) => [scenarioKey(result), result]),
  );
  const unmatchedCurrentScenarios = [];
  const regressions = [];
  const matchedScenarios = [];
  for (const currentResult of current.results) {
    const baselineResult = baselineByKey.get(scenarioKey(currentResult));
    if (baselineResult === undefined) {
      unmatchedCurrentScenarios.push(currentResult.scenario);
      continue;
    }
    matchedScenarios.push(currentResult.scenario);
    const marginPercent = Math.max(
      effectiveBudgets.defaultNoisyCvThresholdPercent,
      effectiveBudgets.noisyCvThresholdPercentByScenario[
        currentResult.scenario
      ] ?? 0,
    );
    const baselineMedianMs = baselineResult.statistics.medianMs;
    const currentMedianMs = currentResult.statistics.medianMs;
    const percentageChange =
      baselineMedianMs === 0
        ? null
        : ((currentMedianMs - baselineMedianMs) / baselineMedianMs) * 100;
    const isRegression =
      percentageChange !== null && percentageChange > marginPercent;
    const isSevere =
      percentageChange !== null &&
      percentageChange > SEVERE_REGRESSION_FACTOR * marginPercent;
    if (isRegression) {
      regressions.push({
        scenario: currentResult.scenario,
        marginPercent,
        baselineMedianMs,
        currentMedianMs,
        percentageChange,
        severe: isSevere,
      });
    }
  }

  if (matchedScenarios.length === 0) {
    return {
      verdict: VERDICT_NO_BASELINE,
      reason:
        'The baseline shares no scenarios with the current run (definitions changed?).',
      matchedScenarioCount: 0,
      unmatchedCurrentScenarios,
      regressions: [],
    };
  }

  const severeRegressions = regressions.filter((entry) => entry.severe);
  const verdict =
    regressions.length >= AGGREGATE_REGRESSION_COUNT ||
    severeRegressions.length >= 1
      ? VERDICT_REGRESSED
      : VERDICT_PASS;

  return {
    verdict,
    matchedScenarioCount: matchedScenarios.length,
    unmatchedCurrentScenarios,
    regressions,
  };
}

function readSummary(filePath) {
  if (!filePath) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function parseArguments(argv) {
  const options = {};
  for (let index = 2; index < argv.length; index += 2) {
    const name = argv[index];
    const value = argv[index + 1];
    switch (name) {
      case '--current':
        options.currentPath = value;
        break;
      case '--baseline':
        options.baselinePath = value;
        break;
      case '--budgets':
        options.budgetsPath = value;
        break;
      case '--conclusion':
        options.conclusionPath = value;
        break;
      default:
        throw new Error(`Unrecognized argument: ${name}`);
    }
  }
  return options;
}

function formatRegression(entry) {
  return `${entry.scenario}: ${entry.percentageChange.toFixed(1)}% (margin ${entry.marginPercent}%)${entry.severe ? ', severe' : ''}`;
}

function main() {
  const options = parseArguments(process.argv);
  const budgets = readSummary(options.budgetsPath ?? DEFAULT_BUDGETS_PATH) ?? {
    defaultNoisyCvThresholdPercent: 10,
    noisyCvThresholdPercentByScenario: {},
  };
  const outcome = evaluateGate({
    current: readSummary(options.currentPath ?? ''),
    baseline: readSummary(options.baselinePath ?? ''),
    budgets,
  });

  const lines = [`Performance gate: ${outcome.verdict}`];
  if (outcome.reason !== undefined) {
    lines.push(outcome.reason);
  }
  if (outcome.regressions?.length > 0) {
    lines.push(
      `Regressions (${outcome.regressions.length}):`,
      ...outcome.regressions.map(formatRegression),
    );
  }
  if (outcome.unmatchedCurrentScenarios?.length > 0) {
    lines.push(
      `Unmatched scenarios (ignored): ${outcome.unmatchedCurrentScenarios.join(', ')}`,
    );
  }
  for (const line of lines) {
    console.log(line);
  }

  if (options.conclusionPath) {
    fs.mkdirSync(path.dirname(options.conclusionPath), { recursive: true });
    fs.writeFileSync(options.conclusionPath, JSON.stringify(outcome, null, 2));
  }

  switch (outcome.verdict) {
    case VERDICT_PASS:
    case VERDICT_NO_BASELINE:
      process.exitCode = 0;
      break;
    case VERDICT_REGRESSED:
      process.exitCode = 1;
      break;
    default:
      process.exitCode = 2;
      break;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
