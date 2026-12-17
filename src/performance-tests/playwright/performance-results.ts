// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
const NOISY_CV_THRESHOLD_PERCENT = 10;

/**
 * The first application-startup repeat is cold (first Electron launch of the
 * run: app boot and profile warm-up, environment-side rather than
 * diff-driven) and would make the CV meaningless, so it is aggregated as a
 * separate benchmark result (same scenario, variant `cold`) that
 * participates in baseline comparisons like any other scenario.
 */
const WARMUP_REPEAT_INDEX = 0;
const WARMUP_VARIANT = 'cold';
const WARMUP_SPLIT_SCENARIOS = new Set(['application-startup']);
const SINGLE_SAMPLE_CV_SUFFIX = ' (1 sample)';

const COMPARABLE_ENVIRONMENT_FIELDS = [
  'architecture',
  'autosaveIntervalMs',
  'buildType',
  'chrome',
  'electron',
  'node',
  'platform',
  'viewport',
  'workerCount',
] as const;

const HARDWARE_ENVIRONMENT_FIELDS = ['cpuModel', 'cpuCount'] as const;

export interface PerformanceResult {
  scenario: string;
  operation: string;
  variant: string;
  profile: string;
  seed: number;
  repeatIndex: number;
  durationMs: number;
  measuredAt: string;
  environment: Record<string, unknown>;
}

interface PerformanceSample {
  repeatIndex: number;
  durationMs: number;
}

interface PerformanceStatistics {
  meanMs: number;
  medianMs: number;
  sampleStandardDeviationMs: number | null;
  coefficientOfVariationPercent: number | null;
  minimumMs: number;
  maximumMs: number;
}

export interface AggregatedPerformanceResult {
  scenario: string;
  operation: string;
  variant: string;
  profile: string;
  samples: PerformanceSample[];
  statistics: PerformanceStatistics;
  noisy: boolean | null;
}

export interface PerformanceComparisonResult {
  scenario: string;
  operation: string;
  variant: string;
  profile: string;
  baselineMeanMs: number;
  currentMeanMs: number;
  absoluteChangeMs: number;
  percentageChange: number | null;
  noisy: boolean;
}

export interface PerformanceComparison {
  baselineLabel: string;
  baselineGeneratedAt: string | null;
  compatible: boolean;
  compatibilityWarnings: string[];
  informationalWarnings: string[];
  unmatchedCurrentScenarios: string[];
  unmatchedBaselineScenarios: string[];
  results: PerformanceComparisonResult[];
}

export type PerformanceTestStatus =
  'passed' | 'failed' | 'timedout' | 'interrupted';

export interface PerformanceSummary {
  generatedAt: string;
  testStatus: PerformanceTestStatus;
  expectedSampleCount: number;
  complete: boolean;
  validForBaseline: boolean;
  validationErrors: string[];
  environment: Record<string, unknown> | null;
  seed: number | null;
  results: AggregatedPerformanceResult[];
  comparisons: PerformanceComparison[];
}

function getKey(
  result: Pick<
    PerformanceResult,
    'profile' | 'scenario' | 'operation' | 'variant'
  >,
): string {
  return [
    result.profile,
    result.scenario,
    result.operation,
    result.variant,
  ].join('\u0000');
}

export function findPerformanceComparisonResult(
  comparison: PerformanceComparison,
  result: PerformanceResult | AggregatedPerformanceResult,
): PerformanceComparisonResult | undefined {
  const key = getKey(result);
  return comparison.results.find(
    (comparisonResult) => getKey(comparisonResult) === key,
  );
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function statistics(samples: PerformanceSample[]): PerformanceStatistics {
  const values = samples.map(({ durationMs }) => durationMs);
  const meanMs = values.reduce((sum, value) => sum + value, 0) / values.length;
  const sampleStandardDeviationMs =
    values.length < 2
      ? null
      : Math.sqrt(
          values.reduce((sum, value) => sum + (value - meanMs) ** 2, 0) /
            (values.length - 1),
        );
  const coefficientOfVariationPercent =
    sampleStandardDeviationMs === null || meanMs === 0
      ? null
      : (sampleStandardDeviationMs / meanMs) * 100;

  return {
    meanMs,
    medianMs: median(values),
    sampleStandardDeviationMs,
    coefficientOfVariationPercent,
    minimumMs: Math.min(...values),
    maximumMs: Math.max(...values),
  };
}

function assertResult(value: unknown): asserts value is PerformanceResult {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Performance result must be an object.');
  }
  const result = value as Record<string, unknown>;
  const stringFields = [
    'scenario',
    'operation',
    'variant',
    'profile',
    'measuredAt',
  ];
  if (
    stringFields.some(
      (field) => typeof result[field] !== 'string' || result[field] === '',
    )
  ) {
    throw new Error('Performance result has missing identity metadata.');
  }
  if (
    typeof result.seed !== 'number' ||
    !Number.isFinite(result.seed) ||
    typeof result.repeatIndex !== 'number' ||
    !Number.isInteger(result.repeatIndex) ||
    result.repeatIndex < 0 ||
    typeof result.durationMs !== 'number' ||
    !Number.isFinite(result.durationMs) ||
    result.durationMs < 0 ||
    typeof result.environment !== 'object' ||
    result.environment === null
  ) {
    throw new Error('Performance result has invalid metadata or duration.');
  }
}

function sameMetadata(
  left: PerformanceResult,
  right: PerformanceResult,
): boolean {
  return (
    left.seed === right.seed &&
    JSON.stringify(left.environment) === JSON.stringify(right.environment)
  );
}

function statisticsSplits(
  scenario: string,
  samples: PerformanceSample[],
): {
  steadyState: PerformanceSample[];
  warmup: PerformanceSample[] | null;
} {
  if (!WARMUP_SPLIT_SCENARIOS.has(scenario) || samples.length < 2) {
    return { steadyState: samples, warmup: null };
  }
  const steadyState = samples.filter(
    ({ repeatIndex }) => repeatIndex !== WARMUP_REPEAT_INDEX,
  );
  return {
    steadyState: steadyState.length > 0 ? steadyState : samples,
    warmup: samples.filter(
      ({ repeatIndex }) => repeatIndex === WARMUP_REPEAT_INDEX,
    ),
  };
}

function aggregateGroup(group: PerformanceResult[]): {
  result: AggregatedPerformanceResult;
  warmup: PerformanceSample[];
} {
  const first = group[0];
  const samples = group
    .sort((left, right) => left.repeatIndex - right.repeatIndex)
    .map(({ repeatIndex, durationMs }) => ({ repeatIndex, durationMs }));
  const statisticsSamples = statisticsSplits(first.scenario, samples);
  const summaryStatistics = statistics(statisticsSamples.steadyState);
  return {
    result: {
      scenario: first.scenario,
      operation: first.operation,
      variant: first.variant,
      profile: first.profile,
      samples: statisticsSamples.steadyState,
      statistics: summaryStatistics,
      noisy:
        summaryStatistics.coefficientOfVariationPercent === null
          ? null
          : summaryStatistics.coefficientOfVariationPercent >
            NOISY_CV_THRESHOLD_PERCENT,
    },
    warmup: statisticsSamples.warmup ?? [],
  };
}

export function getScenarioDisplayName(
  result: Pick<AggregatedPerformanceResult, 'scenario' | 'variant'>,
): string {
  return result.variant === 'baseline'
    ? result.scenario
    : `${result.scenario} (${result.variant})`;
}

export function aggregatePerformanceResults(
  input: unknown[],
  expectedSampleCount: number,
  testStatus: PerformanceTestStatus = 'passed',
): PerformanceSummary {
  if (!Number.isInteger(expectedSampleCount) || expectedSampleCount < 1) {
    throw new Error('Expected sample count must be a positive integer.');
  }

  const validationErrors: string[] = [];
  const results: PerformanceResult[] = [];
  for (const value of input) {
    try {
      assertResult(value);
      results.push(value);
    } catch (error) {
      validationErrors.push(
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  const groups = new Map<string, PerformanceResult[]>();
  for (const result of results) {
    const key = getKey(result);
    const group = groups.get(key) ?? [];
    group.push(result);
    groups.set(key, group);
  }

  const firstResult = results[0];
  const metadataConsistent =
    firstResult === undefined ||
    results.every((result) => sameMetadata(result, firstResult));
  if (!metadataConsistent) {
    validationErrors.push(
      'Performance results have inconsistent run metadata.',
    );
  }
  const environment = metadataConsistent
    ? (firstResult?.environment ?? null)
    : null;
  const seed = metadataConsistent ? (firstResult?.seed ?? null) : null;

  const repeatKeys = new Map<number, Set<string>>();
  for (const result of results) {
    const key = getKey(result);
    const keys = repeatKeys.get(result.repeatIndex) ?? new Set<string>();
    if (keys.has(key)) {
      validationErrors.push(
        `Scenario ${result.scenario} has a duplicate repeat index ${result.repeatIndex}.`,
      );
    }
    keys.add(key);
    repeatKeys.set(result.repeatIndex, keys);
  }

  const expectedIndexes = Array.from(
    { length: expectedSampleCount },
    (_, index) => index,
  );
  const expectedKeySet = new Set(groups.keys());
  for (const repeatIndex of expectedIndexes) {
    const keys = repeatKeys.get(repeatIndex);
    if (!keys) {
      validationErrors.push(`Missing repeat index ${repeatIndex}.`);
      continue;
    }
    if (
      keys.size !== expectedKeySet.size ||
      [...expectedKeySet].some((key) => !keys.has(key))
    ) {
      validationErrors.push(
        `Repeat index ${repeatIndex} does not contain the complete scenario set.`,
      );
    }
  }
  for (const [key, group] of groups) {
    if (group.length !== expectedSampleCount) {
      validationErrors.push(
        `Scenario ${key.split('\u0000')[1]} has ${group.length} samples; expected ${expectedSampleCount}.`,
      );
    }
  }

  const complete = validationErrors.length === 0 && groups.size > 0;
  const aggregatedResults = [...groups.values()]
    .filter((group) => group.length > 0)
    .map(aggregateGroup);
  const coldResults: AggregatedPerformanceResult[] = [];
  for (const { result, warmup } of aggregatedResults) {
    if (warmup.length === 0) {
      continue;
    }
    const coldStatistics = statistics(warmup);
    coldResults.push({
      scenario: result.scenario,
      operation: result.operation,
      variant: WARMUP_VARIANT,
      profile: result.profile,
      samples: warmup,
      statistics: coldStatistics,
      noisy:
        coldStatistics.coefficientOfVariationPercent === null
          ? null
          : coldStatistics.coefficientOfVariationPercent >
            NOISY_CV_THRESHOLD_PERCENT,
    });
  }
  return {
    generatedAt: new Date().toISOString(),
    testStatus,
    expectedSampleCount,
    complete,
    validForBaseline: complete && testStatus === 'passed',
    validationErrors: [...new Set(validationErrors)],
    environment,
    seed,
    results: [
      ...aggregatedResults.map(({ result }) => result),
      ...coldResults,
    ].sort((left, right) => left.scenario.localeCompare(right.scenario)),
    comparisons: [],
  };
}

function formatEnvironmentValue(value: unknown): string {
  return value === undefined || value === null
    ? 'absent'
    : JSON.stringify(value);
}

function environmentFieldChanged(
  current: Record<string, unknown>,
  baseline: Record<string, unknown>,
  field: string,
): boolean {
  return (
    JSON.stringify(current[field] ?? null) !==
    JSON.stringify(baseline[field] ?? null)
  );
}

/**
 * Compares the environment fields that materially affect timings, and
 * reports runner hardware drift separately: hardware changes carry noise,
 * but they do not invalidate a comparison.
 */
function compareRunEnvironments(
  current: Record<string, unknown> | null,
  baseline: Record<string, unknown> | null,
): { environmentChanges: string[]; hardwareDrift: string[] } {
  if (current === null || baseline === null) {
    return { environmentChanges: [], hardwareDrift: [] };
  }
  const environmentChanges = COMPARABLE_ENVIRONMENT_FIELDS.filter((field) =>
    environmentFieldChanged(current, baseline, field),
  ).map(
    (field) =>
      `${field} changed from ${formatEnvironmentValue(baseline[field])} to ${formatEnvironmentValue(current[field])}`,
  );
  const hardwareDrift = HARDWARE_ENVIRONMENT_FIELDS.filter((field) =>
    environmentFieldChanged(current, baseline, field),
  ).map(
    (field) =>
      `${field} changed from ${formatEnvironmentValue(baseline[field])} to ${formatEnvironmentValue(current[field])}`,
  );
  return { environmentChanges, hardwareDrift };
}

export function comparePerformanceSummaries(
  current: PerformanceSummary,
  baseline: PerformanceSummary,
  baselineLabel = 'Baseline',
): PerformanceComparison {
  const compatibilityWarnings: string[] = [];
  const informationalWarnings: string[] = [];
  if (!baseline.validForBaseline) {
    compatibilityWarnings.push('The baseline is not valid for comparison.');
  }
  if (current.expectedSampleCount !== baseline.expectedSampleCount) {
    compatibilityWarnings.push(
      `Sample count changed from ${baseline.expectedSampleCount} to ${current.expectedSampleCount}.`,
    );
  }
  if (current.seed !== baseline.seed) {
    compatibilityWarnings.push(
      `Synthetic-file seed changed from ${String(baseline.seed)} to ${String(current.seed)}.`,
    );
  }
  const { environmentChanges, hardwareDrift } = compareRunEnvironments(
    current.environment,
    baseline.environment,
  );
  compatibilityWarnings.push(
    ...environmentChanges.map(
      (change) => `Run environment changed: ${change}.`,
    ),
  );
  informationalWarnings.push(
    ...hardwareDrift.map((change) => `Runner hardware changed: ${change}.`),
  );

  const currentByKey = new Map(
    current.results.map((result) => [getKey(result), result]),
  );
  const baselineByKey = new Map(
    baseline.results.map((result) => [getKey(result), result]),
  );
  const unmatchedCurrentScenarios = current.results
    .filter((result) => !baselineByKey.has(getKey(result)))
    .map(({ scenario }) => scenario)
    .sort();
  const unmatchedBaselineScenarios = baseline.results
    .filter((result) => !currentByKey.has(getKey(result)))
    .map(({ scenario }) => scenario)
    .sort();
  if (
    unmatchedCurrentScenarios.length > 0 ||
    unmatchedBaselineScenarios.length > 0
  ) {
    compatibilityWarnings.push('Benchmark scenario definitions changed.');
  }

  const results: PerformanceComparisonResult[] = [];
  for (const baselineResult of baseline.results) {
    const currentResult = currentByKey.get(getKey(baselineResult));
    if (currentResult === undefined) {
      continue;
    }
    const baselineMeanMs = baselineResult.statistics.meanMs;
    const currentMeanMs = currentResult.statistics.meanMs;
    const absoluteChangeMs = currentMeanMs - baselineMeanMs;
    results.push({
      scenario: currentResult.scenario,
      operation: currentResult.operation,
      variant: currentResult.variant,
      profile: currentResult.profile,
      baselineMeanMs,
      currentMeanMs,
      absoluteChangeMs,
      percentageChange:
        baselineMeanMs === 0 ? null : (absoluteChangeMs / baselineMeanMs) * 100,
      noisy: currentResult.noisy === true || baselineResult.noisy === true,
    });
  }

  return {
    baselineLabel,
    baselineGeneratedAt: baseline.generatedAt,
    compatible: compatibilityWarnings.length === 0,
    compatibilityWarnings,
    informationalWarnings,
    unmatchedCurrentScenarios,
    unmatchedBaselineScenarios,
    results: results.sort((left, right) =>
      left.scenario.localeCompare(right.scenario),
    ),
  };
}

function formatStatistic(value: number | null): string {
  return value === null ? '—' : value.toFixed(2);
}

export function renderPerformanceMarkdown(summary: PerformanceSummary): string {
  const environment =
    summary.environment === null
      ? '—'
      : `\n\n\`\`\`json\n${JSON.stringify(summary.environment, null, 2)}\n\`\`\``;
  const lines = [
    `## Performance results (${summary.expectedSampleCount} samples)`,
    '',
    `- Test status: **${summary.testStatus}**`,
    `- Complete: **${summary.complete ? 'yes' : 'no'}**`,
    `- Valid for baseline: **${summary.validForBaseline ? 'yes' : 'no'}**`,
    `- Seed: **${summary.seed === null ? '—' : summary.seed}**`,
    `- Environment: ${environment}`,
    '',
  ];
  if (summary.comparisons.length > 0) {
    lines.push('### Baseline comparisons', '');
    for (const comparison of summary.comparisons) {
      lines.push(
        `- ${comparison.baselineLabel}: compatible **${comparison.compatible ? 'yes' : 'no'}**; generated **${comparison.baselineGeneratedAt ?? 'unavailable'}**`,
      );
    }
    lines.push('');
  }
  const comparisonHeaders = summary.comparisons.map(
    ({ baselineLabel }) => `${baselineLabel} (mean / change)`,
  );
  const headers = [
    'Scenario',
    'Mean (ms)',
    'Median (ms)',
    'CV',
    'Min (ms)',
    'Max (ms)',
    ...comparisonHeaders,
  ];
  lines.push(
    `| ${headers.join(' | ')} |`,
    `| ${headers.map((_, index) => (index === 0 ? '---' : '---:')).join(' | ')} |`,
  );
  for (const result of summary.results) {
    const stats = result.statistics;
    const singleSampleSuffix =
      result.samples.length === 1 ? SINGLE_SAMPLE_CV_SUFFIX : '';
    const cv = formatStatistic(stats.coefficientOfVariationPercent);
    const cvSuffix = result.noisy === null ? '' : '%';
    const noisySuffix = result.noisy === true ? ' (noisy)' : '';
    const comparisonCells = summary.comparisons.map((comparison) => {
      const comparisonResult = findPerformanceComparisonResult(
        comparison,
        result,
      );
      if (comparisonResult === undefined) {
        return '—';
      }
      const percentageChange = comparisonResult.percentageChange;
      const formattedPercentageChange =
        percentageChange === null
          ? '—'
          : `${percentageChange >= 0 ? '+' : ''}${percentageChange.toFixed(2)}%`;
      return `${comparisonResult.baselineMeanMs.toFixed(2)} (${formattedPercentageChange})${comparisonResult.noisy ? ' (noisy)' : ''}`;
    });
    lines.push(
      `| ${[
        getScenarioDisplayName(result),
        formatStatistic(stats.meanMs),
        formatStatistic(stats.medianMs),
        `${cv}${cvSuffix}${singleSampleSuffix}${noisySuffix}`,
        formatStatistic(stats.minimumMs),
        formatStatistic(stats.maximumMs),
        ...comparisonCells,
      ].join(' | ')} |`,
    );
  }
  if (summary.validationErrors.length > 0) {
    lines.push('', '### Validation errors', '');
    lines.push(...summary.validationErrors.map((error) => `- ${error}`));
  }
  if (summary.comparisons.length > 0) {
    for (const comparison of summary.comparisons) {
      const unmatchedScenarios = [
        ...comparison.unmatchedCurrentScenarios,
        ...comparison.unmatchedBaselineScenarios,
      ];
      if (
        comparison.compatibilityWarnings.length > 0 ||
        comparison.informationalWarnings.length > 0 ||
        unmatchedScenarios.length > 0
      ) {
        lines.push('', `#### ${comparison.baselineLabel} warnings`, '');
        lines.push(
          ...comparison.compatibilityWarnings.map((warning) => `- ${warning}`),
        );
        lines.push(
          ...comparison.informationalWarnings.map(
            (warning) => `- ${warning} (informational).`,
          ),
        );
        if (comparison.unmatchedCurrentScenarios.length > 0) {
          lines.push(
            `- Unmatched current scenarios: ${comparison.unmatchedCurrentScenarios.join(', ')}.`,
          );
        }
        if (comparison.unmatchedBaselineScenarios.length > 0) {
          lines.push(
            `- Unmatched baseline scenarios: ${comparison.unmatchedBaselineScenarios.join(', ')}.`,
          );
        }
      }
    }
  }
  return `${lines.join('\n')}\n`;
}
