// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { View } from '../Frontend/enums/enums';
import { setVariable } from '../Frontend/state/actions/variables-actions/variables-actions';
import { navigateToView } from '../Frontend/state/actions/view-actions/view-actions';
import {
  initialAttributionFilters,
  MANUAL_ATTRIBUTION_FILTERS_AUDIT,
} from '../Frontend/state/variables/use-filters';
import { getParsedInputFileEnrichedWithTestData } from '../Frontend/test-helpers/general-test-helpers';
import { Criticality } from '../shared/shared-types';
import { text } from '../shared/text';
import { renderApp } from '../testing/render-app';
import {
  ATTRIBUTIONS_PANEL,
  clickPackageCard,
  clickTopBarViewButton,
  editAiReviewComment,
  expectAiReviewComment,
  expectAiReviewPackageName,
  expectAiReviewSortButtonVisible,
  expectPackageCardOrder,
  expectUnsavedChangesPopupClosed,
  gotoResource,
  selectAiReviewSort,
} from '../testing/ui';

const sortingData = getParsedInputFileEnrichedWithTestData({
  resources: { first: 1, second: 1, third: 1 },
  config: { classifications: { 1: 'Low', 2: 'Medium', 3: 'High' } },
  manualAttributions: {
    alpha: {
      id: 'alpha',
      packageName: 'Alpha',
      comment: 'Original AI comment',
      criticality: Criticality.None,
      classification: 3,
      aiAttributes: { deferredFields: {} },
    },
    bravo: {
      id: 'bravo',
      packageName: 'Bravo',
      criticality: Criticality.Medium,
      classification: 1,
      aiAttributes: {},
    },
    charlie: {
      id: 'charlie',
      packageName: 'Charlie',
      criticality: Criticality.High,
      classification: 2,
      aiAttributes: { deferredFields: {} },
    },
  },
  resourcesToManualAttributions: {
    '/first': ['alpha', 'bravo', 'charlie'],
    '/second': ['bravo', 'charlie'],
    '/third': ['bravo'],
  },
});
const { alpha, bravo, charlie } = sortingData.manualAttributions.attributions;

async function renderSortingView() {
  return renderApp({
    data: sortingData,
    actions: [
      setVariable(MANUAL_ATTRIBUTION_FILTERS_AUDIT, {
        ...initialAttributionFilters,
        sorting: 'occurrence',
      }),
      navigateToView(View.AiReview),
    ],
    userSettings: { showCriticality: true, showClassifications: true },
  });
}

test('sorts AI attributions by each available mode', async () => {
  await renderSortingView();
  await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [alpha, bravo, charlie]);
  expectAiReviewSortButtonVisible();
  const sortCases = [
    [text.sortings.occurrence, [bravo, charlie, alpha]],
    [text.sortings.criticality, [charlie, bravo, alpha]],
    [text.sortings.classification, [alpha, charlie, bravo]],
    [text.sortings.name, [alpha, bravo, charlie]],
  ] as const;
  for (const [sortLabel, expectedOrder] of sortCases) {
    await selectAiReviewSort(sortLabel);
    await expectPackageCardOrder(ATTRIBUTIONS_PANEL, expectedOrder);
  }
});

test('sorting preserves an AI edit', async () => {
  await renderSortingView();
  await clickPackageCard(ATTRIBUTIONS_PANEL, alpha);
  await expectAiReviewPackageName('Alpha');
  await editAiReviewComment('Edited AI comment');

  await selectAiReviewSort(text.sortings.criticality);
  await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [charlie, bravo, alpha]);
  await expectAiReviewPackageName('Alpha');
  await expectAiReviewComment('Edited AI comment');
  await expectUnsavedChangesPopupClosed();
});

test('AI and Audit sorting are independent', async () => {
  await renderSortingView();
  await selectAiReviewSort(text.sortings.criticality);
  await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [charlie, bravo, alpha]);

  await clickTopBarViewButton('audit');
  await gotoResource('first');
  await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [bravo, charlie, alpha]);

  await clickTopBarViewButton('aiReview');
  expectAiReviewSortButtonVisible();
  await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [alpha, bravo, charlie]);
});
