// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect } from '@playwright/test';

import { faker, test } from '../utils';

const attributionCount = 40;
const resourceName = 'report-stability-root';

const attributionEntries = Array.from(
  { length: attributionCount },
  (_, index) =>
    faker.opossum.rawAttribution({
      packageName: `stability-${index.toString().padStart(3, '0')}`,
      packageVersion: '1.0.0',
      needsReview: index % 3 === 0,
      firstParty: index % 5 === 0,
    }),
);

interface Sample {
  headerWidths: Array<number>;
  headerXs: Array<number>;
  rowWidths: Array<number>;
  tableOffsetWidth: number;
  t: number;
}

// Time the layout must stay settled after the first row rendered before
// sampling stops.
const SAMPLING_SETTLE_MS = 1500;
// Safety net so a broken run yields samples and a clear assertion error
// instead of the evaluate call hanging until the test timeout.
const MAX_SAMPLING_MS = 15000;

// Samples the report table's column geometry on every frame. Runs in the
// page and resolves once rows have rendered and stayed settled for
// `settleMs`, or after `maxMs` at the latest. Must be started before the
// navigation so it captures the geometry changes during loading; the
// returned promise is therefore not awaited until the navigation is done.
const collectSamples = (options: { settleMs: number; maxMs: number }) => {
  const { settleMs, maxMs } = options;
  const samples: Array<Sample> = [];
  const start = performance.now();

  return new Promise<Array<Sample>>((resolve) => {
    let firstRowSeenAt: number | undefined;

    const cellRects = (row: Element | null) =>
      row instanceof HTMLTableRowElement
        ? Array.from(row.cells).map((cell) => cell.getBoundingClientRect())
        : [];

    const tick = () => {
      try {
        const scroller = document.querySelector('[aria-label="report view"]');
        const table = scroller?.querySelector('table') ?? null;
        const headerRow = table?.querySelector('thead tr') ?? null;
        const firstRow = table?.querySelector('tbody tr') ?? null;
        if (firstRow && firstRowSeenAt === undefined) {
          firstRowSeenAt = performance.now();
        }
        samples.push({
          t: performance.now(),
          headerWidths: cellRects(headerRow).map((rect) => rect.width),
          headerXs: cellRects(headerRow).map((rect) => rect.x),
          rowWidths: cellRects(firstRow).map((rect) => rect.width),
          tableOffsetWidth: table ? table.offsetWidth : -1,
        });
      } catch {
        // Transient DOM states while the view mounts are expected; keep
        // sampling on the next frame.
      }
      const settled =
        firstRowSeenAt !== undefined &&
        performance.now() - firstRowSeenAt >= settleMs;
      if (settled || performance.now() - start >= maxMs) {
        resolve(samples);
        return;
      }
      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });
};

test.use({
  data: {
    inputData: faker.opossum.inputData({
      resources: faker.opossum.resources({ [resourceName]: 1 }),
    }),
    outputData: faker.opossum.outputData({
      manualAttributions: Object.fromEntries(attributionEntries),
      resourcesToAttributions: faker.opossum.resourcesToAttributions({
        [faker.opossum.filePath(resourceName)]: attributionEntries.map(
          ([attributionId]) => attributionId,
        ),
      }),
    }),
  },
});

test('keeps the report view table layout stable while rows load', async ({
  window,
  topBar,
  reportView,
}) => {
  // Not awaited: sampling must already be running while the view loads.
  const sampling = window.evaluate(collectSamples, {
    settleMs: SAMPLING_SETTLE_MS,
    maxMs: MAX_SAMPLING_MS,
  });
  await topBar.gotoReportView();
  await reportView.assert.isVisible();
  const rawSamples = await sampling;
  const samples = rawSamples.filter((sample) => sample.headerWidths.length > 0);
  const frameCount = rawSamples.length;
  const samplingDurationMs = Math.round(
    rawSamples[frameCount - 1].t - rawSamples[0].t,
  );

  expect(
    samples.length,
    `the report table never appeared while sampling ${frameCount} frames over ${samplingDurationMs}ms`,
  ).toBeGreaterThan(0);
  expect(
    samples[samples.length - 1].rowWidths.length,
    `the report table rendered but no row did within ${samplingDurationMs}ms of sampling`,
  ).toBeGreaterThan(0);

  const distinctGeometry = [
    ...new Set(
      samples.map((sample) =>
        JSON.stringify([
          sample.headerWidths.map((width) => Math.round(width)),
          sample.headerXs.map((x) => Math.round(x)),
          Math.round(sample.tableOffsetWidth),
        ]),
      ),
    ),
  ];
  const geometryListing = distinctGeometry
    .map((geometry) => `  ${geometry}`)
    .join('\n');
  expect(
    distinctGeometry,
    `the column geometry must not change while rows load:\n${geometryListing}`,
  ).toHaveLength(1);

  const lastSample = samples[samples.length - 1];
  expect(
    lastSample.rowWidths.map((width) => Math.round(width)),
    'row and header geometry must match',
  ).toEqual(lastSample.headerWidths.map((width) => Math.round(width)));
});
