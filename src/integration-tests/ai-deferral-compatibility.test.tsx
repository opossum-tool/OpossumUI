// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getSaveFileArgs } from '../ElectronBackend/api/getSaveFileArgs';
import { View } from '../Frontend/enums/enums';
import { setSelectedAttributionId } from '../Frontend/state/actions/resource-actions/audit-view-simple-actions';
import { navigateToView } from '../Frontend/state/actions/view-actions/view-actions';
import { getParsedInputFileEnrichedWithTestData } from '../Frontend/test-helpers/general-test-helpers';
import {
  Criticality,
  type PersistedAttributions,
} from '../shared/shared-types';
import { text } from '../shared/text';
import { renderApp } from '../testing/render-app';
import {
  clickAiReviewAction,
  editAiReviewUrl,
  expandAiReviewField,
  expectAiReviewActionShown,
  expectAiReviewFilterCount,
  expectAttributionDetailsReady,
  saveChangesInAttributionColumn,
} from '../testing/ui';

const legacyDeferrals = { packageName: 'Check upstream' };

async function openFile(attributions: PersistedAttributions) {
  const view = await renderApp({
    data: getParsedInputFileEnrichedWithTestData({
      resources: { 'file.ts': 1 },
      manualAttributions: attributions,
      resourcesToManualAttributions: { '/file.ts': Object.keys(attributions) },
    }),
    actions: [setSelectedAttributionId('ai'), navigateToView(View.AiReview)],
  });
  await expectAttributionDetailsReady();
  return view;
}

function expectNoFieldDeferralsOrModifications() {
  for (const name of [
    text.attributionColumn.packageCoordinates,
    text.attributionColumn.legalInformation,
  ]) {
    const rows = within(screen.getByRole('table', { name }))
      .getAllByRole('row')
      .slice(1);
    for (const row of rows) {
      const stateCell = within(row).getAllByRole('cell')[1];
      expect(stateCell).toHaveTextContent(text.aiReviewView.aiGenerated);
      expect(
        within(stateCell).queryByLabelText('Human-modified AI icon'),
      ).not.toBeInTheDocument();
    }
  }
}

describe('AI deferral file compatibility', () => {
  it('restores AI legal values when switching back to third party after reopening', async () => {
    const { unmount } = await openFile({
      ai: {
        id: 'ai',
        criticality: Criticality.None,
        firstParty: true,
        licenseName: 'Human license draft',
        aiAttributes: {
          fields: {
            firstParty: { value: false },
            licenseName: { value: 'MIT', deferred: true, reviewed: true },
          },
        },
      },
    });
    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.ai.licenseName).toBeUndefined();
    unmount();

    await openFile(saved.manualAttributions);
    await userEvent.click(
      screen.getByRole('button', { name: text.filters.thirdParty }),
    );
    await saveChangesInAttributionColumn();

    const { result: restored } = await getSaveFileArgs();
    expect(restored.manualAttributions.ai).toMatchObject({
      licenseName: 'MIT',
      aiAttributes: {
        humanModified: false,
        fields: { licenseName: { value: 'MIT', deferred: true } },
      },
    });
    expect(
      restored.manualAttributions.ai.aiAttributes?.fields?.licenseName,
    ).not.toHaveProperty('reviewed');
    await expectAiReviewFilterCount('deferred', 1);
  });

  it('keeps an old file deferred after editing, saving, and reopening it', async () => {
    const { unmount } = await openFile({
      ai: {
        id: 'ai',
        criticality: Criticality.None,
        packageName: 'Package',
        aiAttributes: { deferredFields: legacyDeferrals },
      },
    });
    await expectAiReviewFilterCount('deferred', 1);
    expectNoFieldDeferralsOrModifications();

    await editAiReviewUrl('https://human-edited.example');
    expectNoFieldDeferralsOrModifications();
    await saveChangesInAttributionColumn();
    expectNoFieldDeferralsOrModifications();

    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.ai.aiAttributes?.deferredFields).toEqual(
      legacyDeferrals,
    );
    expect(saved.manualAttributions.ai.aiAttributes).not.toHaveProperty(
      'fields',
    );
    unmount();
    await openFile(saved.manualAttributions);
    await expectAiReviewFilterCount('deferred', 1);
    expectNoFieldDeferralsOrModifications();
  });

  it('resolves a new file through field review while preserving its compatibility copy', async () => {
    const { unmount } = await openFile({
      ai: {
        id: 'ai',
        criticality: Criticality.None,
        packageName: 'Package',
        aiAttributes: {
          fields: {
            packageName: {
              value: 'Package',
              deferred: true,
              reason: 'Check upstream',
            },
          },
          deferredFields: legacyDeferrals,
        },
      },
    });
    await expectAiReviewFilterCount('deferred', 1);
    await expandAiReviewField(text.attributionColumn.packageName);

    await clickAiReviewAction('review');
    await saveChangesInAttributionColumn();

    await expectAiReviewFilterCount('deferred', 0);
    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.ai.aiAttributes?.deferredFields).toEqual(
      legacyDeferrals,
    );
    unmount();
    await openFile(saved.manualAttributions);
    await expectAiReviewFilterCount('deferred', 0);
    await expectAiReviewFilterCount('fullyResolved', 1);
    await expandAiReviewField(text.attributionColumn.packageName);
    await expectAiReviewActionShown('undo');
  });
});
