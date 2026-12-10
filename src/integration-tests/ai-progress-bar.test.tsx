// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { waitFor } from '@testing-library/react';

import {
  getPendingAttributionNavigation,
  getSelectedAttributionId,
  getSelectedResourceId,
} from '../Frontend/state/selectors/resource-selectors';
import { getParsedInputFileEnrichedWithTestData } from '../Frontend/test-helpers/general-test-helpers';
import { text } from '../shared/text';
import { faker } from '../testing/Faker';
import { renderApp } from '../testing/render-app';
import {
  ATTRIBUTIONS_PANEL,
  clickAiReviewAction,
  clickAiReviewFilter,
  clickPackageCard,
  clickPopupButton,
  clickProgressBar,
  clickTopBarViewButton,
  editAiReviewComment,
  editAiReviewPackageName,
  expandAiReviewField,
  expectAiProgressBarCounts,
  expectAiReviewComment,
  expectAiReviewFilterSelected,
  expectAiReviewPackageName,
  expectPackageCards,
  expectPathBarCrumbs,
  expectPopupHidden,
  expectProgressBarModeIs,
  expectProgressBarOptionNotOffered,
  expectSearchValue,
  expectViewIsActive,
  fillPanelSearch,
  saveChangesInAttributionColumn,
  selectProgressBar,
} from '../testing/ui';

async function renderAiProject(selectAiBar = true) {
  await renderApp({
    data: getParsedInputFileEnrichedWithTestData({
      resources: { 'file.ts': 1, 'other.ts': 1 },
      manualAttributions: {
        ordinary: { id: 'ordinary', criticality: 0, packageName: 'Ordinary' },
        a: {
          id: 'a',
          criticality: 0,
          packageName: 'Pending A',
          aiAttributes: {
            fields: { packageName: { value: 'Pending A', deferred: true } },
          },
        },
        b: {
          id: 'b',
          criticality: 0,
          packageName: 'Pending B',
          aiAttributes: {
            fields: { packageName: { value: 'Pending B', deferred: true } },
          },
        },
        c: {
          id: 'c',
          criticality: 0,
          packageName: 'Modified deferred',
          aiAttributes: {
            fields: { packageName: { value: 'original', deferred: true } },
          },
        },
        d: {
          id: 'd',
          criticality: 0,
          packageName: 'AI output',
          aiAttributes: { fields: { packageName: { value: 'AI output' } } },
        },
        e: {
          id: 'e',
          criticality: 0,
          packageName: 'Modified AI output',
          aiAttributes: { fields: { packageName: { value: 'original' } } },
        },
        f: {
          id: 'f',
          criticality: 0,
          packageName: 'Reviewed output',
          aiAttributes: {
            fields: {
              packageName: {
                value: 'Reviewed output',
                deferred: true,
                reviewed: true,
              },
            },
          },
        },
      },
      resourcesToManualAttributions: {
        '/file.ts': ['ordinary', 'a', 'b', 'c', 'd', 'e', 'f'],
        '/other.ts': ['a'],
      },
    }),
  });
  await expectProgressBarModeIs('Attributions');
  if (selectAiBar) {
    await selectProgressBar('AI');
  }
}

test('checks AI availability on opening a file but only loads counts after selecting AI review', async () => {
  await renderAiProject(false);
  const api = vi.mocked(window.electronAPI.api);
  await expectProgressBarModeIs('Attributions');
  expect(
    api.mock.calls.some(([command]) => command === 'hasAiAttributions'),
  ).toBe(true);
  expect(
    api.mock.calls.some(([command]) => command === 'getAiProgressBarData'),
  ).toBe(false);
  await selectProgressBar('AI');
  await expectAiProgressBarCounts({ needsReview: 3 });
  expect(
    api.mock.calls.some(([command]) => command === 'getAiProgressBarData'),
  ).toBe(true);
});

test('shows four states, cycles through pending attributions in AI review, and updates after an edit', async () => {
  await renderAiProject();
  await expectAiProgressBarCounts({
    noReviewNeeded: 1,
    humanModified: 1,
    reviewed: 1,
    needsReview: 3,
  });
  await fillPanelSearch('attributions-panel-header', 'Ordinary');
  await clickProgressBar();
  await expectAiReviewPackageName('Pending A');
  await expectAiReviewFilterSelected('deferred');
  await clickProgressBar();
  await expectAiReviewPackageName('Pending B');
  await editAiReviewPackageName('Pending B edited');
  await saveChangesInAttributionColumn();
  await expectAiProgressBarCounts({ humanModified: 1, needsReview: 3 });
  await clickProgressBar();
  await expectAiReviewPackageName('Modified deferred');
  await clickProgressBar();
  await expectAiReviewPackageName('Pending A');
  await clickProgressBar();
  await expectAiReviewPackageName('Pending B edited');
});

test('moves an attribution to Reviewed only after saving its last field review', async () => {
  await renderAiProject();
  await clickTopBarViewButton('aiReview');
  await clickPackageCard(ATTRIBUTIONS_PANEL, {
    id: 'b',
    criticality: 0,
    packageName: 'Pending B',
  });
  await expandAiReviewField(text.attributionColumn.packageName);
  await clickAiReviewAction('review');
  await expectAiProgressBarCounts({ needsReview: 3, reviewed: 1 });
  await saveChangesInAttributionColumn();
  await expectAiProgressBarCounts({
    needsReview: 2,
    reviewed: 2,
    humanModified: 1,
    noReviewNeeded: 1,
  });
});

test('reselecting the current pending AI attribution resets incompatible filters and search', async () => {
  const { store } = await renderApp({
    data: getParsedInputFileEnrichedWithTestData({
      resources: faker.opossum.resources({
        folder: { 'file.ts': 1, 'other.ts': 1 },
      }),
      manualAttributions: {
        other: { id: 'other', criticality: 0, packageName: 'Other' },
        pending: {
          id: 'pending',
          criticality: 0,
          packageName: 'Pending',
          aiAttributes: {
            fields: { packageName: { value: 'Pending', deferred: true } },
          },
        },
      },
      resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
        [faker.opossum.filePath('folder', 'file.ts')]: ['pending'],
        [faker.opossum.filePath('folder', 'other.ts')]: ['other'],
      }),
    }),
  });
  await selectProgressBar('AI');
  await clickProgressBar();
  await expectAiReviewPackageName('Pending');
  await waitFor(() => {
    expect(getPendingAttributionNavigation(store.getState())).toBeNull();
  });
  const selectedResourceId = getSelectedResourceId(store.getState());
  const selectedAttributionId = getSelectedAttributionId(store.getState());

  await fillPanelSearch('ai-review-attributions-header', 'No matching package');
  await expectPackageCards(ATTRIBUTIONS_PANEL, []);
  await clickAiReviewFilter('reviewed');
  await expectAiReviewFilterSelected('reviewed');

  await clickProgressBar();
  await expectAiReviewFilterSelected('deferred');
  await expectSearchValue('ai-review-attributions-header', '');
  await expectAiReviewPackageName('Pending');
  await expectPackageCards(ATTRIBUTIONS_PANEL, [
    {
      id: 'pending',
      criticality: 0,
      packageName: 'Pending',
    },
  ]);
  expect(getSelectedResourceId(store.getState())).toBe(selectedResourceId);
  expect(getSelectedAttributionId(store.getState())).toBe(
    selectedAttributionId,
  );
  await waitFor(() => {
    expect(getPendingAttributionNavigation(store.getState())).toBeNull();
  });
});

test('preserves unsaved edits on cancel and navigates on discard', async () => {
  await renderAiProject();
  await clickProgressBar();
  await expectAiReviewPackageName('Pending A');
  await editAiReviewComment('Unsaved input');
  await clickAiReviewFilter('reviewed');
  await fillPanelSearch('ai-review-attributions-header', 'Reviewed');
  await clickProgressBar();
  await clickPopupButton('unsaved changes popup', text.buttons.cancel);
  await expectPopupHidden('unsaved changes popup');
  await expectAiReviewPackageName('Pending A');
  await expectAiReviewComment('Unsaved input');
  await expectAiReviewFilterSelected('reviewed');
  await expectSearchValue('ai-review-attributions-header', 'Reviewed');
  await clickProgressBar();
  await clickPopupButton(
    'unsaved changes popup',
    text.unsavedChangesPopup.discard,
  );
  await expectAiReviewPackageName('Pending B');
  await expectAiReviewComment('—');
  await expectAiReviewFilterSelected('deferred');
  await expectSearchValue('ai-review-attributions-header', '');
});

test('offers a completed AI review bar when no AI attribution is deferred', async () => {
  await renderApp({
    data: getParsedInputFileEnrichedWithTestData({
      resources: { 'file.ts': 1 },
      manualAttributions: {
        ai: {
          id: 'ai',
          criticality: 0,
          packageName: 'AI output',
          aiAttributes: { fields: { packageName: { value: 'AI output' } } },
        },
      },
      resourcesToManualAttributions: { '/file.ts': ['ai'] },
    }),
  });
  await selectProgressBar('AI');
  await expectAiProgressBarCounts({
    noReviewNeeded: 1,
    humanModified: 0,
    reviewed: 0,
    needsReview: 0,
  });
  await clickProgressBar();
  await expectPathBarCrumbs([], ['file.ts']);
});

test('does not offer AI review without AI attributions', async () => {
  await renderApp({
    data: getParsedInputFileEnrichedWithTestData({
      resources: { 'file.ts': 1 },
    }),
    userSettings: { showCriticality: true },
  });
  await expectProgressBarOptionNotOffered('AI');
});

test('opens the next pending attribution in AI review when navigating from Report', async () => {
  const ordinary = Object.fromEntries(
    Array.from({ length: 205 }, (_, index) => [
      `ordinary-${index}`,
      {
        id: `ordinary-${index}`,
        criticality: 0,
        packageName: `Package ${index}`,
      },
    ]),
  );
  await renderApp({
    data: getParsedInputFileEnrichedWithTestData({
      resources: { 'file.ts': 1 },
      manualAttributions: {
        ...ordinary,
        target: {
          id: 'target',
          criticality: 0,
          packageName: 'ZZZ pending',
          aiAttributes: {
            fields: { packageName: { value: 'ZZZ pending', deferred: true } },
          },
        },
      },
      resourcesToManualAttributions: {
        '/file.ts': [...Object.keys(ordinary), 'target'],
      },
    }),
  });
  await selectProgressBar('AI');
  await clickTopBarViewButton('report');
  await clickProgressBar();
  await expectAiReviewPackageName('ZZZ pending');
  await expectAiReviewFilterSelected('deferred');
  await expectViewIsActive('aiReview');
});
