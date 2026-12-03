// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect } from '@playwright/test';

import { ATTRIBUTION_PAGE_SIZE } from '../../Frontend/util/attribution-page-query';
import { faker, test } from '../utils';

const resourceName = 'pagination-resource';
const resourcePath = faker.opossum.filePath(resourceName);
const deferred = Array.from({ length: ATTRIBUTION_PAGE_SIZE + 1 }, (_, index) =>
  faker.opossum.rawAttribution({
    packageName: `Deferred package ${String(index).padStart(3, '0')}`,
    aiAttributes: { deferredFields: {} },
  }),
);
const [resolvedId, resolved] = faker.opossum.rawAttribution({
  packageName: 'Resolved package',
  aiAttributes: {},
});
const [manualId, manual] = faker.opossum.rawAttribution({
  packageName: 'Manual package',
});
const allAttributions = [
  ...deferred,
  [resolvedId, resolved],
  [manualId, manual],
];
const finalDeferred = deferred.at(-1)?.[1];

test.use({
  data: {
    inputData: faker.opossum.inputData({
      resources: faker.opossum.resources({ [resourceName]: 1 }),
    }),
    outputData: faker.opossum.outputData({
      manualAttributions: faker.opossum.rawAttributions(
        Object.fromEntries(allAttributions),
      ),
      resourcesToAttributions: faker.opossum.resourcesToAttributions({
        [resourcePath]: [...deferred.map(([id]) => id), resolvedId, manualId],
      }),
    }),
  },
});

test('loads and selects the final deferred AI attribution while scrolling', async ({
  aiReviewView,
  attributionsPanel,
}) => {
  await aiReviewView.open();
  await aiReviewView.selectDeferredFilter(deferred.length);

  await attributionsPanel.packageCard.assert.isVisible(deferred[0][1]);
  await expect(
    attributionsPanel.packageCard.node(finalDeferred!),
  ).not.toBeAttached();

  await attributionsPanel.scrollToBottomUntilVisible(finalDeferred!);
  await attributionsPanel.packageCard.click(finalDeferred!);
  await aiReviewView.assertPackageNameIsDisplayed(finalDeferred!.packageName!);
});
