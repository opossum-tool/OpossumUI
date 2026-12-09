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

// Samples the report table's column geometry on every frame until stopped.
const collect = `
  window.__reportSamples = [];
  window.__collecting = true;
  const tick = () => {
    if (!window.__collecting) return;
    try {
      const scroller = document.querySelector('[aria-label="report view"]');
      const table = scroller && scroller.querySelector('table');
      const headerRow = table && table.querySelector('thead tr');
      const firstRow = table && table.querySelector('tbody tr');
      const cellRects = (cells) => (cells ? Array.from(cells).map((c) => c.getBoundingClientRect()) : []);
      window.__reportSamples.push({
        t: performance.now(),
        headerWidths: cellRects(headerRow && headerRow.cells).map((r) => r.width),
        headerXs: cellRects(headerRow && headerRow.cells).map((r) => r.x),
        rowWidths: cellRects(firstRow && firstRow.cells).map((r) => r.width),
        tableOffsetWidth: table ? table.offsetWidth : -1,
      });
    } catch (e) {}
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
`;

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
  await window.evaluate(collect);
  await topBar.gotoReportView();
  await reportView.assert.isVisible();
  await window.waitForFunction(
    () =>
      document.querySelectorAll('[aria-label="report view"] tbody tr').length >
      0,
  );
  await window.waitForTimeout(1500);
  await window.evaluate(() => {
    (globalThis as unknown as { __collecting: boolean }).__collecting = false;
  });

  const samples: Array<Sample> = (
    await window.evaluate(() => {
      const collected = (
        globalThis as unknown as { __reportSamples?: Array<Sample> }
      ).__reportSamples;
      return collected ?? [];
    })
  ).filter((sample) => sample.headerWidths.length > 0);

  expect(samples.length, 'sampled the table geometry').toBeGreaterThan(0);
  expect(
    samples[samples.length - 1].rowWidths.length,
    'rows must have rendered during sampling',
  ).toBeGreaterThan(0);

  const distinctGeometry = new Set(
    samples.map((sample) =>
      JSON.stringify([
        sample.headerWidths.map((width) => Math.round(width)),
        sample.headerXs.map((x) => Math.round(x)),
        Math.round(sample.tableOffsetWidth),
      ]),
    ),
  );
  const geometryListing = [...distinctGeometry]
    .map((geometry) => `  ${geometry}`)
    .join('\n');
  expect(
    [...distinctGeometry],
    `the column geometry must not change while rows load:\n${geometryListing}`,
  ).toHaveLength(1);

  const lastSample = samples[samples.length - 1];
  expect(
    lastSample.rowWidths.map((width) => Math.round(width)),
    'row and header geometry must match',
  ).toEqual(lastSample.headerWidths.map((width) => Math.round(width)));
});
