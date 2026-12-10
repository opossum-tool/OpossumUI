// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { ElectronApplication, Page, TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import { test as baseTest, type StartupPhases } from '../../e2e-tests/utils';
import type { ElectronAPI, SaveResult } from '../../shared/shared-types';
import {
  getSyntheticFileProfile,
  type SyntheticFileProfile,
} from '../synthetic-file/profiles';
import { getSyntheticFilePath } from '../synthetic-file/writer';
import { PerformanceDiagnostics } from './performance-diagnostics';
import { runWithCleanup } from './run-with-cleanup';

const APP_LOAD_TIMEOUT = 180000;
const selectedPerformanceScenarios = process.env.PERFORMANCE_SCENARIOS?.split(
  ',',
)
  .map((scenario) => scenario.trim())
  .filter(Boolean);
const profileConfig = getSyntheticFileProfile(
  process.env.PERFORMANCE_PROFILE ?? 'small',
);
const profile = profileConfig.name;
const performanceFilePath = getSyntheticFilePath(profileConfig);

const TRACE_CONFIG = {
  included_categories: [
    'blink.user_timing',
    'devtools.timeline',
    'electron',
    'ipc',
    'node',
    'toplevel',
  ],
  recording_mode: 'record-until-full' as const,
};

type PerformanceWindow = Page & { app: ElectronApplication };

interface ArtifactMetadata {
  scenario: string;
  operation: string;
  variant: string;
  profile: string;
  seed: number;
  environment: Record<string, unknown>;
}

async function mark(window: Page, name: string): Promise<void> {
  await window.evaluate((markerName) => {
    globalThis.performance.mark(markerName);
  }, name);
}

async function measureTrace(
  window: Page,
  name: string,
  startMark: string,
  endMark: string,
): Promise<void> {
  await window.evaluate(
    ({ end, measureName, start }) => {
      globalThis.performance.measure(measureName, { start, end });
    },
    { end: endMark, measureName: name, start: startMark },
  );
}

async function getEnvironment(
  window: PerformanceWindow,
  testInfo: TestInfo,
): Promise<Record<string, unknown>> {
  const versions = await window.app.evaluate(() => ({
    node: process.versions.node,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    autosaveIntervalMs: process.env.OPOSSUM_AUTOSAVE_INTERVAL_MS ?? null,
  }));
  const cpus = os.cpus();

  return {
    buildType:
      process.env.CI || process.env.RELEASE ? 'release' : 'development',
    platform: process.platform,
    architecture: process.arch,
    workerCount: testInfo.config.workers,
    cpuModel: cpus[0]?.model ?? 'unknown',
    cpuCount: cpus.length,
    viewport: window.viewportSize(),
    ...versions,
  };
}

/**
 * Waits for the save worker to settle: tracked operations conclude and
 * dirty edits are written. Mutations of the previous scenario otherwise
 * trigger a background autosave whose multi-second project-file rewrite
 * starves the UI during the following teardown and setup phases and has
 * repeatedly timed out CI runs. A reported flush failure while the app
 * responds means the state is not settled and subsequent measurements
 * would be made against an unpredictable state, so the scenario fails.
 * Only an inability to query the app itself (e.g. it is already shutting
 * down when the final scenario's flush races teardown) is merely reported.
 */
async function waitForSavesSettled(window: Page): Promise<void> {
  let result: SaveResult;
  try {
    result = await window.evaluate(async () => {
      const electronAPI = (
        globalThis as unknown as { electronAPI: ElectronAPI }
      ).electronAPI;
      return electronAPI.flushPendingSaves();
    });
  } catch (error) {
    console.warn(`Unable to wait for pending saves: ${String(error)}`);
    return;
  }
  if (result.status === 'failed') {
    throw new Error(
      `Pending saves could not be written: ${result.failure.fileName}: ${result.failure.message}`,
    );
  }
}

async function createArtifactMetadata({
  scenario,
  operation = scenario,
  variant = 'baseline',
  testInfo,
  window,
}: {
  scenario: string;
  operation?: string;
  variant?: string;
  testInfo: TestInfo;
  window: PerformanceWindow;
}): Promise<ArtifactMetadata> {
  return {
    scenario,
    operation,
    variant,
    profile,
    seed: profileConfig.seed,
    environment: await getEnvironment(window, testInfo),
  };
}

async function writeResult({
  durationMs,
  scenario,
  testInfo,
  metadata,
  startupPhases,
}: {
  durationMs: number;
  scenario: string;
  testInfo: TestInfo;
  metadata: ArtifactMetadata;
  startupPhases?: StartupPhases;
}): Promise<void> {
  const result = {
    ...metadata,
    repeatIndex: testInfo.repeatEachIndex,
    durationMs,
    measuredAt: new Date().toISOString(),
    ...(startupPhases ? { startupPhases } : {}),
  };

  const serializedResult = JSON.stringify(result, null, 2);

  await fs.writeFile(
    testInfo.outputPath(`performance-result.${scenario}.json`),
    serializedResult,
  );
  await testInfo.attach(`performance-result.${scenario}.json`, {
    body: serializedResult,
    contentType: 'application/json',
  });
  console.log(`PERFORMANCE ${scenario}: ${durationMs.toFixed(2)} ms`);
}

async function writeTraceMetadata({
  scenario,
  durationMs,
  tracePath,
  completed,
  testInfo,
  metadata,
}: {
  scenario: string;
  durationMs: number | undefined;
  tracePath: string;
  completed: boolean;
  testInfo: TestInfo;
  metadata: ArtifactMetadata;
}): Promise<void> {
  await fs.writeFile(
    testInfo.outputPath(`performance-profile.${scenario}.json`),
    JSON.stringify(
      {
        ...metadata,
        traceFile: path.basename(tracePath),
        traceConfig: TRACE_CONFIG,
        durationMs,
        completed,
        capturedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
}

interface PerformanceScenario {
  id: string;
  title: string;
  operation?: string;
  variant?: string;
  setup?: () => Promise<void>;
  execute: () => Promise<void>;
  teardown?: () => Promise<void>;
}

export type RunScenario = (scenario: PerformanceScenario) => Promise<void>;

type PerformanceFixtures = {
  performanceDiagnostics: PerformanceDiagnostics;
  performanceProfile: SyntheticFileProfile;
  runFilePath: string;
  runScenario: RunScenario;
};

export const test = baseTest.extend<PerformanceFixtures>({
  performanceDiagnostics: [
    async ({ window }, provide, testInfo) => {
      const diagnostics = new PerformanceDiagnostics(window, testInfo);
      try {
        await provide(diagnostics);
      } finally {
        await diagnostics.dispose();
      }
    },
    { auto: true },
  ],
  performanceProfile: profileConfig,
  runFilePath: async ({ window }, provide, testInfo) => {
    if (window.startupDurationMs === null) {
      throw new Error('Startup timing was not enabled for this test.');
    }

    const metadata = await createArtifactMetadata({
      scenario: 'application-startup',
      operation: 'application-startup',
      variant: 'startup',
      testInfo,
      window,
    });
    await writeResult({
      durationMs: window.startupDurationMs,
      scenario: 'application-startup',
      testInfo,
      metadata,
      startupPhases: window.startupPhases,
    });

    const runFilePath = testInfo.outputPath(`synthetic-${profile}.opossum`);
    await fs.copyFile(performanceFilePath, runFilePath);
    await provide(runFilePath);
  },
  runScenario: async (
    { window, performanceDiagnostics },
    provide,
    testInfo,
  ) => {
    await provide(
      async ({ id, title, operation, variant, setup, execute, teardown }) => {
        const isSelected =
          selectedPerformanceScenarios === undefined ||
          selectedPerformanceScenarios.includes(id) ||
          id === 'load-file';
        if (!isSelected) {
          return;
        }

        await baseTest.step(title, async () => {
          const measured =
            selectedPerformanceScenarios === undefined ||
            selectedPerformanceScenarios.includes(id);
          const tracing = process.env.PERFORMANCE_TRACING === '1' && measured;
          const tracePath = testInfo.outputPath(`chrome-trace.${id}.json`);
          let completed = false;
          let durationMs: number | undefined;
          let recordingStarted = false;
          let metadata: ArtifactMetadata | undefined;
          const getMetadata = async (): Promise<ArtifactMetadata> => {
            metadata ??= await createArtifactMetadata({
              scenario: id,
              operation,
              variant,
              testInfo,
              window,
            });
            return metadata;
          };

          await runWithCleanup(id, async () => {
            await waitForSavesSettled(window);

            await performanceDiagnostics.runPhase(id, 'setup', async () => {
              await setup?.();
            });

            await performanceDiagnostics.runPhase(id, 'execute', async () => {
              if (tracing) {
                await window.app.evaluate(
                  async ({ contentTracing }, config) => {
                    await contentTracing.startRecording(config);
                  },
                  TRACE_CONFIG,
                );
                recordingStarted = true;
                await mark(window, 'opossum.workflow.setup-complete');
                await mark(window, 'opossum.workflow.action-start');
              }
              const start = performance.now();
              await execute();
              durationMs = performance.now() - start;
              if (tracing) {
                await mark(window, 'opossum.workflow.complete');
                await measureTrace(
                  window,
                  `opossum.workflow.${id}`,
                  'opossum.workflow.action-start',
                  'opossum.workflow.complete',
                );
                completed = true;
              }
              if (measured) {
                await writeResult({
                  durationMs,
                  scenario: id,
                  testInfo,
                  metadata: await getMetadata(),
                });
              }
            });
          }, [
            async () => {
              // Settle the saves triggered by this scenario's mutations
              // before teardown and the next scenario interact with the UI.
              await waitForSavesSettled(window);
            },
            async () => {
              await performanceDiagnostics.runPhase(
                id,
                'trace-finalization',
                async () => {
                  if (recordingStarted) {
                    await window.app.evaluate(
                      async ({ contentTracing }, outputPath) => {
                        await contentTracing.stopRecording(outputPath);
                      },
                      tracePath,
                    );
                    await writeTraceMetadata({
                      scenario: id,
                      durationMs,
                      tracePath,
                      completed,
                      testInfo,
                      metadata: await getMetadata(),
                    });
                  }
                },
              );
            },
            async () => {
              await performanceDiagnostics.runPhase(
                id,
                'teardown',
                async () => {
                  await teardown?.();
                },
              );
            },
          ]);
        });
      },
    );
  },
});

test.use({
  appLoadTimeout: APP_LOAD_TIMEOUT,
  measureStartup: true,
  openFromCLI: false,
  existingFilePath: performanceFilePath,
  releasePathOverride: process.env.PERFORMANCE_RELEASE_PATH ?? null,
  playwrightTracing: false,
});
