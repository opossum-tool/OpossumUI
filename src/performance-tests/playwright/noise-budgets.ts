// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import budgets from './noise-budgets.json';

/**
 * Per-scenario coefficients of variation (in percent) above which a run's
 * samples are considered noisy, in place of a single flat threshold.
 *
 * The values are derived from CI history of the daily performance workflow
 * (large profile): for every scenario, the 90th percentile of the per-run CV
 * observed in the stable era 2026-09-24 to 2026-11-03 (after the September
 * level shift, before the November scenario-definition changes), rounded up.
 * Scenarios without sufficient history use the default threshold. Scenarios
 * whose variance is dominated by a fixed defect (for example the
 * application-startup warmup sample) are intentionally not granted a budget
 * so that fixing the defect restores the default threshold.
 *
 * The release gate reads the same file directly, so keep the schema stable.
 */
const DEFAULT_NOISY_CV_THRESHOLD_PERCENT =
  budgets.defaultNoisyCvThresholdPercent;

const NOISY_CV_THRESHOLD_PERCENT_BY_SCENARIO: Record<string, number> =
  budgets.noisyCvThresholdPercentByScenario;

export function getNoisyCvThresholdPercent(scenario: string): number {
  return (
    NOISY_CV_THRESHOLD_PERCENT_BY_SCENARIO[scenario] ??
    DEFAULT_NOISY_CV_THRESHOLD_PERCENT
  );
}
