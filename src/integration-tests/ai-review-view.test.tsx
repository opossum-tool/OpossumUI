// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi } from 'vitest';

import {
  type CommandName,
  type CommandParams,
  executeCommand,
} from '../ElectronBackend/api/commands';
import { deserializeAttributions } from '../ElectronBackend/input/parseInputData';
import { View } from '../Frontend/enums/enums';
import { setSelectedAttributionId } from '../Frontend/state/actions/resource-actions/audit-view-simple-actions';
import { navigateToView } from '../Frontend/state/actions/view-actions/view-actions';
import {
  getAttributionSelectionPendingResourceId,
  getIsPackageInfoDirty,
  getSelectedAttributionId,
  getTemporaryDisplayPackageInfo,
} from '../Frontend/state/selectors/resource-selectors';
import { getParsedInputFileEnrichedWithTestData } from '../Frontend/test-helpers/general-test-helpers';
import type { State } from '../Frontend/types/types';
import { ATTRIBUTION_PAGE_SIZE } from '../Frontend/util/attribution-page-query';
import type { PackageInfo } from '../shared/shared-types';
import { text } from '../shared/text';
import { getAiOriginalFields } from '../testing/ai-attribution';
import { unexpectedBackendCall } from '../testing/backend-integration';
import { faker } from '../testing/Faker';
import { renderApp } from '../testing/render-app';
import {
  ATTRIBUTIONS_PANEL,
  clearPanelSearch,
  clearTreeSearch,
  clickAiReviewAction,
  clickAttributionColumnButton,
  clickPackageCard,
  clickPopupButton,
  clickTopBarViewButton,
  CONFIRMATION_DIALOG_LABEL,
  editAiReviewComment,
  editAiReviewUrl,
  expandAiReviewField,
  expectAiReviewActionShown,
  expectAiReviewFilterCount,
  expectAiReviewStateNotShown,
  expectAttributionDetailsLoading,
  expectAttributionDetailsReady,
  expectAttributionSaveButtonIsEnabled,
  expectAttributionFormMatchesPackageInfo as expectAuditFormMatchesPackageInfo,
  expectPackageCards,
  expectPopupHidden,
  expectPopupShown,
  expectResourceItemsNotShown,
  expectResourceItemsShown,
  expectTextVisible,
  expectUnsavedChangesPopupClosed,
  expectUnsavedChangesPopupOpen,
  fillPanelSearch,
  gotoResource,
  LINKED_RESOURCES_TREE,
  resourceTreeItem,
  saveChangesInAttributionColumn,
  searchTree,
} from '../testing/ui';

async function expectAiReviewDetailsMatchesPackageInfo(
  packageInfo: Pick<PackageInfo, 'packageName' | 'comment'>,
): Promise<void> {
  await screen.findByRole('table', {
    name: text.attributionColumn.packageCoordinates,
  });
  const column = screen.getByLabelText('attribution column');
  await waitFor(() => {
    expect(
      within(column).getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      }),
    ).toHaveTextContent(packageInfo.packageName || '—');
    const commentSection = within(
      within(column).getByRole('region', {
        name: text.attributionForm.comment,
      }),
    );
    expect(
      commentSection.getByRole('button', {
        name: text.attributionForm.editField(text.attributionForm.comment),
      }),
    ).toHaveTextContent(packageInfo.comment || '—');
    expect(commentSection.queryByRole('textbox')).not.toBeInTheDocument();
  });
}

const resourceName = faker.opossum.resourceName();
const [aiId, aiPackage] = faker.opossum.rawAttribution({
  packageName: 'AI package',
});
const [manualId, manualPackage] = faker.opossum.rawAttribution({
  packageName: 'Manual package',
});
const [secondAiId, secondAiPackage] = faker.opossum.rawAttribution({
  packageName: 'Other AI attribution',
  aiAttributes: {
    fields: { packageName: { value: 'original', deferred: true } },
  },
});
const data = getParsedInputFileEnrichedWithTestData({
  resources: { [resourceName]: 1 },
  manualAttributions: deserializeAttributions({
    [aiId]: {
      ...aiPackage,
      aiAttributes: { fields: getAiOriginalFields(aiPackage) },
    },
    [manualId]: manualPackage,
    [secondAiId]: secondAiPackage,
  }),
  resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
    [faker.opossum.filePath(resourceName)]: [aiId, manualId, secondAiId],
  }),
});
const [linkedResourceName1, linkedResourceName2] = faker.opossum.resourceNames({
  count: 2,
});
const linkedResourcesData = getParsedInputFileEnrichedWithTestData({
  resources: {
    [linkedResourceName1]: 1,
    [linkedResourceName2]: 1,
  },
  manualAttributions: deserializeAttributions({
    [aiId]: { ...aiPackage, aiAttributes: {} },
  }),
  resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
    [faker.opossum.filePath(linkedResourceName1)]: [aiId],
    [faker.opossum.filePath(linkedResourceName2)]: [aiId],
  }),
});

const firstResource = 'first-resource.ts';
const targetResource = 'target-resource.ts';
const firstResourcePath = faker.opossum.filePath(firstResource);
const targetResourcePath = faker.opossum.filePath(targetResource);
const [firstAuditId, firstAuditPackage] = faker.opossum.rawAttribution({
  packageName: 'A first audit attribution',
});
const [targetAuditId, targetAuditPackage] = faker.opossum.rawAttribution({
  packageName: 'Target audit attribution',
});
const [editableAiId, editableAiPackage] = faker.opossum.rawAttribution({
  packageName: 'Z editable AI attribution',
  aiAttributes: { deferredFields: {} },
});
const selectionPendingData = getParsedInputFileEnrichedWithTestData({
  resources: { [firstResource]: 1, [targetResource]: 1 },
  manualAttributions: deserializeAttributions({
    [firstAuditId]: firstAuditPackage,
    [targetAuditId]: targetAuditPackage,
    [editableAiId]: editableAiPackage,
  }),
  resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
    [firstResourcePath]: [firstAuditId, editableAiId],
    [targetResourcePath]: [targetAuditId],
  }),
});

function pauseApiRequest<C extends CommandName>(
  commandToPause: C,
  matches: (params: CommandParams<C>) => boolean,
) {
  let released = false;
  const { promise: requested, resolve: resolveRequested } =
    Promise.withResolvers<void>();
  const { promise: gate, resolve: resolveGate } = Promise.withResolvers<void>();
  const api = vi.mocked(window.electronAPI.api);
  const originalImplementation = api.getMockImplementation();
  const implementationToRestore =
    originalImplementation === unexpectedBackendCall
      ? executeCommand
      : (originalImplementation ?? executeCommand);

  const release = () => {
    if (released) {
      return;
    }
    released = true;
    resolveGate();
    api.mockImplementation(implementationToRestore);
    activePauses.delete(release);
  };

  api.mockImplementation(async (command, params) => {
    if (command === commandToPause && matches(params as CommandParams<C>)) {
      resolveRequested();
      await gate;
    }
    return executeCommand(command, params as never);
  });
  activePauses.add(release);

  return { requested, release };
}

const activePauses = new Set<() => void>();

afterEach(() => {
  activePauses.forEach((release) => release());
});

function expectAuditSelectionPending(
  store: { getState: () => State },
  resourcePath: string,
): void {
  expect(getAttributionSelectionPendingResourceId(store.getState())).toBe(
    resourcePath,
  );
}

async function expectAuditSelectionComplete(store: {
  getState: () => State;
}): Promise<void> {
  await waitFor(() =>
    expect(
      getAttributionSelectionPendingResourceId(store.getState()),
    ).toBeNull(),
  );
}

const reviewedOriginalUrl = 'https://ai-original.example';

async function renderReviewedUrlAttribution(
  currentUrl = 'https://human-value.example',
) {
  const reviewData = structuredClone(data);
  const attribution = reviewData.manualAttributions.attributions[aiId];
  attribution.url = currentUrl;
  const fields = {
    ...getAiOriginalFields(attribution),
    packageName: {
      value: attribution.packageName,
      deferred: true,
      reviewed: true,
    },
    url: {
      value: reviewedOriginalUrl,
      deferred: true,
      reviewed: true,
      reason: 'Check the upstream URL',
      details: 'Original **URL evidence**.',
    },
  };
  attribution.aiAttributes = { fields };
  const { store } = await renderApp({
    data: reviewData,
    actions: [setSelectedAttributionId(aiId), navigateToView(View.AiReview)],
  });
  return { store, fields };
}

describe('AI Review view', () => {
  it.each([undefined, { license: 'Check upstream' }])(
    'keeps legacy modification tracking unavailable while preserving draft dirty state: %j',
    async (deferredFields) => {
      const legacyData = structuredClone(data);
      legacyData.manualAttributions.attributions[aiId].aiAttributes = {
        deferredFields,
        humanModified: true,
      };
      await renderApp({
        data: legacyData,
        actions: [
          setSelectedAttributionId(aiId),
          navigateToView(View.AiReview),
        ],
      });
      await expectAttributionDetailsReady();
      await expectAiReviewStateNotShown(text.aiReviewView.modified);
      await expectAttributionSaveButtonIsEnabled(false);

      await editAiReviewUrl('https://legacy-edited.example');
      await expectAttributionSaveButtonIsEnabled(true);
      await expectAiReviewStateNotShown(text.aiReviewView.modified);

      await saveChangesInAttributionColumn();
      await expectAttributionSaveButtonIsEnabled(false);
      await expectAiReviewStateNotShown(text.aiReviewView.modified);
      // Only the other, new-style attribution is counted as modified.
      await expectAiReviewFilterCount('humanModified', 1);
    },
  );

  it.each([
    { reviewFlags: { reviewed: true }, action: 'undo' },
    { reviewFlags: {}, action: 'review' },
  ] as const)(
    'preserves review state and a clean draft when cancelling the $action action on a preferred attribution',
    async ({ reviewFlags, action }) => {
      const reviewData = structuredClone(data);
      const attribution = reviewData.manualAttributions.attributions[aiId];
      const originalId = faker.string.uuid();
      reviewData.externalAttributions.attributions[originalId] = {
        ...attribution,
        id: originalId,
        preferred: true,
      };
      attribution.originalAttributionId = originalId;
      attribution.originalAttributionWasPreferred = true;
      const field = {
        value: attribution.packageName,
        deferred: true,
        ...reviewFlags,
      };
      attribution.aiAttributes = { fields: { packageName: field } };
      const { store } = await renderApp({
        data: reviewData,
        actions: [
          setSelectedAttributionId(aiId),
          navigateToView(View.AiReview),
        ],
      });
      await expectAttributionDetailsReady();
      await expandAiReviewField(text.attributionColumn.packageName);
      const initialDraft = getTemporaryDisplayPackageInfo(store.getState());
      await expectAttributionSaveButtonIsEnabled(false);
      await clickAiReviewAction(action);
      await expectPopupShown(CONFIRMATION_DIALOG_LABEL);
      expect(getTemporaryDisplayPackageInfo(store.getState())).toEqual(
        initialDraft,
      );
      await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons.cancel);
      await expectPopupHidden(CONFIRMATION_DIALOG_LABEL);

      expect(getTemporaryDisplayPackageInfo(store.getState())).toEqual(
        initialDraft,
      );
      await expectAttributionSaveButtonIsEnabled(false);
      await expectAiReviewActionShown(action);
      expect(
        (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
          .result.packageName,
      ).toEqual(field);
    },
  );

  it('reviews expanded fields through the draft workflow without changing AI values or evidence', async () => {
    const reviewData = structuredClone(data);
    const fields = {
      packageName: {
        value: aiPackage.packageName,
        deferred: true,
        reason: 'Check upstream',
        details: 'Supporting **evidence**.',
      },
      packageVersion: { value: aiPackage.packageVersion, deferred: true },
    };
    reviewData.manualAttributions.attributions[aiId].aiAttributes = { fields };
    const { store } = await renderApp({
      data: reviewData,
      actions: [setSelectedAttributionId(aiId), navigateToView(View.AiReview)],
    });
    await expectAttributionDetailsReady();
    await expandAiReviewField(text.attributionColumn.packageName);
    await clickAiReviewAction('review');
    expect(getIsPackageInfoDirty(store.getState())).toBe(true);
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
    ).toEqual({ packageName: true });
    expect(screen.getByText(text.aiReviewView.reviewed)).toBeVisible();
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result.packageName?.deferred,
    ).toBe(true);
    await clickAiReviewAction('undo');
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
    ).toEqual({});
    expect(
      screen.queryByText(text.aiReviewView.reviewed),
    ).not.toBeInTheDocument();
    await clickAiReviewAction('review');
    await clickAttributionColumnButton('revert');
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    await clickAiReviewAction('review');
    await saveChangesInAttributionColumn();
    await expectAiReviewActionShown('undo');
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result,
    ).toEqual({
      ...fields,
      packageName: { ...fields.packageName, reviewed: true },
    });
    expect(screen.getByText(text.aiReviewView.reviewed)).toBeVisible();
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
    ).toEqual({ packageName: true });
    expect(getTemporaryDisplayPackageInfo(store.getState()).packageName).toBe(
      aiPackage.packageName,
    );
    expect(screen.getByText('evidence', { selector: 'strong' })).toBeVisible();
    // Reviewing the last field updates the attribution-level status and counts.
    await expandAiReviewField(text.attributionColumn.packageVersion);
    await clickAiReviewAction('review');
    await saveChangesInAttributionColumn();
    expect(screen.getAllByText(text.aiReviewView.reviewed)).toHaveLength(2);
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result,
    ).toEqual({
      packageName: { ...fields.packageName, reviewed: true },
      packageVersion: { ...fields.packageVersion, reviewed: true },
    });
    expect(
      (await executeCommand('getAttributionData', { attributionUuid: aiId }))
        .result.packageInfo.aiStatus?.deferred,
    ).toBe(false);
    const pills = within(
      screen.getByRole('group', { name: text.aiReviewView.statusFilters }),
    );
    expect(
      await pills.findByRole('button', { name: 'Needs human review 1' }),
    ).toBeVisible();
    expect(
      pills.getByRole('button', { name: 'No human review needed 1' }),
    ).toBeVisible();
  });

  it.each(['https://manually-edited.example', reviewedOriginalUrl])(
    'preserves reviews when manually entering %s',
    async (url) => {
      const { store } = await renderReviewedUrlAttribution();
      await expectAttributionDetailsReady();
      await editAiReviewUrl(url);
      expect(getTemporaryDisplayPackageInfo(store.getState()).url).toBe(url);
      expect(
        getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
      ).toEqual({ packageName: true, url: true });
      await saveChangesInAttributionColumn();
      const { result: saved } = await executeCommand('getAttributionData', {
        attributionUuid: aiId,
      });
      expect(saved.packageInfo.url).toBe(url);
      expect(saved.packageInfo.aiFieldReviews).toEqual({
        packageName: true,
        url: true,
      });
      expect(saved.packageInfo.aiStatus?.deferred).toBe(false);
    },
  );

  it('restores the AI value and reopens only that field for review', async () => {
    const { store, fields } = await renderReviewedUrlAttribution();
    await expectAttributionDetailsReady();
    await expandAiReviewField(text.attributionColumn.upstreamAddress);
    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );
    expect(getTemporaryDisplayPackageInfo(store.getState()).url).toBe(
      reviewedOriginalUrl,
    );
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
    ).toEqual({ packageName: true });
    expect(getIsPackageInfoDirty(store.getState())).toBe(true);
    await expectAiReviewActionShown('review');
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result.url,
    ).toEqual(fields.url);

    await saveChangesInAttributionColumn();
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    const { result: saved } = await executeCommand('getAttributionData', {
      attributionUuid: aiId,
    });
    expect(saved.packageInfo.url).toBe(reviewedOriginalUrl);
    expect(saved.packageInfo.aiFieldReviews).toEqual({ packageName: true });
    expect(saved.packageInfo.aiStatus).toEqual({
      deferred: true,
      humanModified: false,
    });
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result.url,
    ).toEqual({
      value: reviewedOriginalUrl,
      deferred: true,
      reason: 'Check the upstream URL',
      details: 'Original **URL evidence**.',
    });
  });

  it('saves the cleared review even when restoring returns to the saved value', async () => {
    const { store } = await renderReviewedUrlAttribution(reviewedOriginalUrl);
    await expectAttributionDetailsReady();
    await editAiReviewUrl('https://unsaved-edit.example');
    await expandAiReviewField(text.attributionColumn.upstreamAddress);

    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );

    expect(getTemporaryDisplayPackageInfo(store.getState()).url).toBe(
      reviewedOriginalUrl,
    );
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
    ).toEqual({ packageName: true });
    expect(getIsPackageInfoDirty(store.getState())).toBe(true);
    await saveChangesInAttributionColumn();

    const { result: saved } = await executeCommand('getAttributionData', {
      attributionUuid: aiId,
    });
    expect(saved.packageInfo.url).toBe(reviewedOriginalUrl);
    expect(saved.packageInfo.aiFieldReviews).toEqual({ packageName: true });
    expect(saved.packageInfo.aiStatus?.deferred).toBe(true);
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
  });

  it('returns to a clean draft after reviewing and undoing a legacy reviewed=false field', async () => {
    const reviewData = structuredClone(data);
    reviewData.manualAttributions.attributions[aiId].aiAttributes = {
      fields: {
        packageName: {
          value: aiPackage.packageName,
          deferred: true,
          reviewed: false,
        },
      },
    };
    const { store } = await renderApp({
      data: reviewData,
      actions: [setSelectedAttributionId(aiId), navigateToView(View.AiReview)],
    });
    await expectAttributionDetailsReady();
    await expandAiReviewField(text.attributionColumn.packageName);
    await clickAiReviewAction('review');
    expect(getIsPackageInfoDirty(store.getState())).toBe(true);
    await clickAiReviewAction('undo');
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).aiFieldReviews,
    ).toEqual({});
  });

  it('undoes a saved review through the draft workflow and saves the restored deferral', async () => {
    const reviewData = structuredClone(data);
    const field = {
      value: aiPackage.packageName,
      deferred: true,
      reviewed: true,
      reason: 'Check upstream',
      details: 'Supporting **evidence**.',
    };
    reviewData.manualAttributions.attributions[aiId].aiAttributes = {
      fields: { packageName: field },
    };
    const { store } = await renderApp({
      data: reviewData,
      actions: [setSelectedAttributionId(aiId), navigateToView(View.AiReview)],
    });
    await expectAttributionDetailsReady();
    await expandAiReviewField(text.attributionColumn.packageName);
    await clickAiReviewAction('undo');
    expect(getIsPackageInfoDirty(store.getState())).toBe(true);
    await expectAiReviewActionShown('review');
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result.packageName,
    ).toEqual(field);

    await saveChangesInAttributionColumn();

    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    expect(
      (await executeCommand('getAiReviewFields', { attributionUuid: aiId }))
        .result.packageName,
    ).toEqual({
      value: field.value,
      deferred: field.deferred,
      reason: field.reason,
      details: field.details,
    });
    expect(
      (await executeCommand('getAttributionData', { attributionUuid: aiId }))
        .result.packageInfo.aiStatus?.deferred,
    ).toBe(true);
    expect(screen.getByText('evidence', { selector: 'strong' })).toBeVisible();
  });

  it('hides details when review metadata fails instead of showing incorrect field states', async () => {
    await renderApp({
      data,
      actions: [setSelectedAttributionId(aiId), navigateToView(View.AiReview)],
    });
    await expectAttributionDetailsReady();
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);

    vi.mocked(window.electronAPI.api).mockImplementation(
      async (command, params) => {
        if (command === 'getAiReviewFields') {
          throw new Error('Failed to load review metadata');
        }
        return executeCommand(command, params as never);
      },
    );
    await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
    await waitFor(() =>
      expect(
        screen.queryByLabelText('attribution column'),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('table', {
        name: text.attributionColumn.packageCoordinates,
      }),
    ).not.toBeInTheDocument();
  });

  it.each(['getAttributionData', 'getAiReviewFields'] as const)(
    'keeps values, states and explanations together while %s loads for the next attribution',
    async (command) => {
      const metadataData = structuredClone(data);
      metadataData.manualAttributions.attributions[aiId].aiAttributes = {
        fields: {
          packageName: {
            value: aiPackage.packageName,
            reason: 'First package manifest',
            details: 'Checked **upstream evidence**.',
          },
        },
      };
      metadataData.manualAttributions.attributions[secondAiId].aiAttributes = {
        fields: {
          packageName: {
            value: secondAiPackage.packageName,
            deferred: true,
            reason: 'Second package manifest',
            details: 'Other supporting details.',
          },
        },
      };
      const { store } = await renderApp({
        data: metadataData,
        actions: [
          setSelectedAttributionId(aiId),
          navigateToView(View.AiReview),
        ],
      });
      await expectAttributionDetailsReady();
      expect(await screen.findByText('First package manifest')).toBeVisible();
      await userEvent.click(
        screen.getByRole('button', {
          name: text.aiReviewView.expandField(
            text.attributionColumn.packageName,
          ),
        }),
      );
      expect(
        screen.getByText('upstream evidence', { selector: 'strong' }),
      ).toBeVisible();
      const packageNameRow = () =>
        within(
          screen.getByRole('row', {
            name: (name) =>
              name.includes(`${text.attributionColumn.packageName} `),
          }),
        );
      expect(
        packageNameRow().getByText(text.aiReviewView.aiGenerated),
      ).toBeVisible();
      const paused = pauseApiRequest(
        command,
        (params) => params.attributionUuid === secondAiId,
      );
      await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
      await paused.requested;
      await expectAttributionDetailsLoading();
      expect(
        packageNameRow().getByText(text.aiReviewView.aiGenerated),
      ).toBeVisible();
      expect(screen.getByText('upstream evidence')).toBeVisible();
      expect(
        screen.queryByText('Second package manifest'),
      ).not.toBeInTheDocument();
      expect(getTemporaryDisplayPackageInfo(store.getState()).packageName).toBe(
        aiPackage.packageName,
      );
      paused.release();
      await expectAttributionDetailsReady();
      await expectAiReviewDetailsMatchesPackageInfo(secondAiPackage);
      expect(
        packageNameRow().getByText(text.auditingOptions.deferred),
      ).toBeVisible();
      expect(
        packageNameRow().queryByText(text.aiReviewView.modified),
      ).not.toBeInTheDocument();
      expect(await screen.findByText('Second package manifest')).toBeVisible();
      expect(
        screen.queryByText('First package manifest'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('upstream evidence')).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole('button', {
          name: text.aiReviewView.expandField(
            text.attributionColumn.packageName,
          ),
        }),
      );
      expect(screen.getByText('Other supporting details.')).toBeVisible();
    },
  );

  it.each(['getAttributionData', 'getAiReviewFields'] as const)(
    'waits for %s before enabling interaction',
    async (command) => {
      const pausedAttribution = pauseApiRequest(
        command,
        (params) => params.attributionUuid === aiId,
      );
      await renderApp({
        data,
        actions: [
          setSelectedAttributionId(aiId),
          navigateToView(View.AiReview),
        ],
      });
      await pausedAttribution.requested;
      await expectAttributionDetailsLoading();

      pausedAttribution.release();
      await expectAttributionDetailsReady();
    },
  );

  it('keeps AI Review details available while Audit selection is pending', async () => {
    const { store } = await renderApp({ data: selectionPendingData });
    await gotoResource(firstResource);
    await expectAuditFormMatchesPackageInfo(firstAuditPackage);

    const pausedPage = pauseApiRequest(
      'listAttributionsPage',
      (params) => params.resourcePathForRelationships === targetResourcePath,
    );
    await userEvent.click(resourceTreeItem(targetResource));
    await pausedPage.requested;
    expect(getSelectedAttributionId(store.getState())).toBe('');
    expectAuditSelectionPending(store, targetResourcePath);

    await clickTopBarViewButton('aiReview');
    await expectAttributionDetailsReady();
    await expectAiReviewDetailsMatchesPackageInfo(editableAiPackage);
    const reviewedComment = 'Reviewed while Audit loads';
    await editAiReviewComment(reviewedComment);
    await saveChangesInAttributionColumn();
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    expectAuditSelectionPending(store, targetResourcePath);

    await clickTopBarViewButton('audit');
    await expectAttributionDetailsLoading();
    expectAuditSelectionPending(store, targetResourcePath);
    pausedPage.release();
    await expectAuditSelectionComplete(store);
    expect(getSelectedAttributionId(store.getState())).toBe(targetAuditId);
    await expectAttributionDetailsReady();
    await expectAuditFormMatchesPackageInfo(targetAuditPackage);
    await clickTopBarViewButton('aiReview');
    await expectAttributionDetailsReady();
    await expectAiReviewDetailsMatchesPackageInfo({
      ...editableAiPackage,
      comment: reviewedComment,
    });
  });

  it('selects one status at a time while keeping overlapping counts independent', async () => {
    await renderApp({ data, actions: [navigateToView(View.AiReview)] });
    const pills = within(
      screen.getByRole('group', { name: text.aiReviewView.statusFilters }),
    );
    const all = await pills.findByRole('button', { name: 'All 2' });
    expect(all).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(
      pills.getByRole('button', { name: 'Needs human review 1' }),
    );
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [secondAiPackage],
      [aiPackage, manualPackage],
    );
    await expectAiReviewDetailsMatchesPackageInfo(secondAiPackage);
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(
      pills.getByRole('button', { name: 'Needs human review 1' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      pills.getByRole('button', { name: 'No human review needed 1' }),
    ).toBeVisible();

    await userEvent.click(pills.getByRole('button', { name: 'Modified 1' }));
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [secondAiPackage],
      [aiPackage],
    );
    expect(
      pills.getByRole('button', { name: 'Needs human review 1' }),
    ).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(
      pills.getByRole('button', { name: 'No human review needed 1' }),
    );
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage],
      [secondAiPackage],
    );
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);

    await userEvent.click(
      pills.getByRole('button', { name: 'Needs follow-up 0' }),
    );
    await expectTextVisible(text.aiReviewView.noMatchingAttributions);
    await userEvent.click(all);
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage, secondAiPackage],
      [manualPackage],
    );
  });

  it('updates status counts with search and restores matching results when cleared', async () => {
    await renderApp({ data, actions: [navigateToView(View.AiReview)] });
    const pills = within(
      screen.getByRole('group', { name: text.aiReviewView.statusFilters }),
    );
    await userEvent.click(
      await pills.findByRole('button', { name: 'Needs human review 1' }),
    );
    await fillPanelSearch('ai-review-attributions-header', 'AI package');
    expect(await pills.findByRole('button', { name: 'All 1' })).toBeVisible();
    expect(
      pills.getByRole('button', { name: 'Needs human review 0' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expectTextVisible(text.aiReviewView.noMatchingAttributions);
    await clearPanelSearch('ai-review-attributions-header');
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [secondAiPackage],
      [aiPackage],
    );
  });

  it('refreshes status counts after saving a human edit without resolving deferrals', async () => {
    const deferredPackage = {
      ...data.manualAttributions.attributions[aiId],
      aiAttributes: {
        fields: {
          ...getAiOriginalFields(aiPackage),
          licenseName: { value: aiPackage.licenseName, deferred: true },
        },
      },
    };
    await renderApp({
      data: {
        ...data,
        manualAttributions: {
          ...data.manualAttributions,
          attributions: {
            ...data.manualAttributions.attributions,
            [aiId]: deferredPackage,
          },
        },
      },
      actions: [navigateToView(View.AiReview)],
    });
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    const pills = within(
      screen.getByRole('group', { name: text.aiReviewView.statusFilters }),
    );
    expect(
      await pills.findByRole('button', { name: 'Modified 1' }),
    ).toBeVisible();
    expect(
      pills.getByRole('button', { name: 'Needs human review 2' }),
    ).toBeVisible();
    await editAiReviewUrl('https://human-reviewed.example');
    await saveChangesInAttributionColumn();
    expect(
      await pills.findByRole('button', { name: 'Modified 2' }),
    ).toBeVisible();
    expect(
      pills.getByRole('button', { name: 'Needs human review 2' }),
    ).toBeVisible();
    expect(
      pills.getByRole('button', { name: 'No human review needed 0' }),
    ).toBeVisible();
    await userEvent.click(
      pills.getByRole('button', { name: 'Needs human review 2' }),
    );
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage, secondAiPackage],
      [manualPackage],
    );
  });

  it('preserves a dirty draft when changing pills and confirms explicit navigation', async () => {
    const { store } = await renderApp({
      data,
      actions: [navigateToView(View.AiReview)],
    });
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    await editAiReviewComment('Unsaved review');
    const pills = within(
      screen.getByRole('group', { name: text.aiReviewView.statusFilters }),
    );
    await userEvent.click(
      await pills.findByRole('button', { name: 'Needs human review 1' }),
    );
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [secondAiPackage],
      [aiPackage],
    );
    expect(getTemporaryDisplayPackageInfo(store.getState()).comment).toBe(
      'Unsaved review',
    );
    await expectUnsavedChangesPopupClosed();
    await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
    await expectUnsavedChangesPopupOpen();
  });

  it('saves legal edits and reloads the license text reset after changing selection', async () => {
    const packageInfo = {
      ...data.manualAttributions.attributions[aiId],
      firstParty: false,
      copyright: 'Original copyright',
      licenseName: 'MIT',
      licenseText: 'Custom license text',
    };
    const { store } = await renderApp({
      data: {
        ...data,
        manualAttributions: {
          ...data.manualAttributions,
          attributions: {
            ...data.manualAttributions.attributions,
            [aiId]: packageInfo,
          },
        },
        frequentLicenses: {
          nameOrder: [
            { shortName: 'Apache-2.0', fullName: 'Apache License 2.0' },
          ],
          texts: {},
        },
      },
      actions: [navigateToView(View.AiReview)],
    });
    await expectAiReviewDetailsMatchesPackageInfo(packageInfo);
    await userEvent.click(
      screen.getByRole('button', { name: 'Edit Copyright' }),
    );
    const copyrightInput = screen.getByRole('textbox', { name: 'Copyright' });
    await userEvent.clear(copyrightInput);
    await userEvent.type(
      copyrightInput,
      'Reviewed copyright{Enter}Second line',
    );
    await userEvent.keyboard('{Escape}');

    await userEvent.click(
      screen.getByRole('button', {
        name: `Edit ${text.attributionColumn.licenseExpression}`,
      }),
    );
    const licenseInput = screen.getByRole('combobox', {
      name: text.attributionColumn.licenseExpression,
    });
    await userEvent.clear(licenseInput);
    await userEvent.type(licenseInput, 'Apache');
    await userEvent.click(
      await screen.findByRole('option', { name: /Apache-2.0/ }),
    );
    await userEvent.keyboard('{Escape}');
    await saveChangesInAttributionColumn();
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);

    await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
    await expectAiReviewDetailsMatchesPackageInfo(secondAiPackage);
    const savedPackage = {
      ...packageInfo,
      copyright: 'Reviewed copyright\nSecond line',
      licenseName: 'Apache-2.0',
      licenseText: '',
    };
    await clickPackageCard(ATTRIBUTIONS_PANEL, savedPackage);
    await expectAiReviewDetailsMatchesPackageInfo(savedPackage);
    expect(
      screen.getByRole('button', { name: 'Edit Copyright' }),
    ).toHaveTextContent('Reviewed copyright Second line');
    expect(
      screen.getByRole('button', {
        name: `Edit ${text.attributionColumn.licenseExpression}`,
      }),
    ).toHaveTextContent('Apache-2.0');
    expect(
      getTemporaryDisplayPackageInfo(store.getState()).licenseText,
    ).toBeFalsy();
  });

  it('shows only AI attributions and replaces a clean selection excluded by search', async () => {
    const { store } = await renderApp({
      data,
      actions: [navigateToView(View.AiReview)],
    });

    expect(
      within(screen.getByTestId('ai-review-attributions-header')).getByText(
        text.packageLists.attributionsPanelTitle,
      ),
    ).toBeVisible();
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage, secondAiPackage],
      [manualPackage],
    );
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);

    await fillPanelSearch('ai-review-attributions-header', 'AI package');
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage],
      [secondAiPackage, manualPackage],
    );
    expect(getSelectedAttributionId(store.getState())).toBe(aiId);
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    await clearPanelSearch('ai-review-attributions-header');
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage, secondAiPackage],
      [manualPackage],
    );

    await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
    await expectAiReviewDetailsMatchesPackageInfo(secondAiPackage);
    await fillPanelSearch('ai-review-attributions-header', 'AI package');
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage],
      [secondAiPackage, manualPackage],
    );
    await waitFor(() =>
      expect(getSelectedAttributionId(store.getState())).toBe(aiId),
    );
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
  });

  it('closes the inline comment when selecting another attribution', async () => {
    await renderApp({ data, actions: [navigateToView(View.AiReview)] });
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Comment' }));
    expect(screen.getByRole('textbox', { name: 'Comment' })).toBeVisible();
    await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
    await expectAiReviewDetailsMatchesPackageInfo(secondAiPackage);
    expect(
      screen.queryByRole('textbox', { name: 'Comment' }),
    ).not.toBeInTheDocument();
  });

  it('retains a dirty selection excluded by search and prompts before explicit navigation', async () => {
    const { store } = await renderApp({
      data,
      actions: [navigateToView(View.AiReview)],
    });
    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);

    await clickPackageCard(ATTRIBUTIONS_PANEL, secondAiPackage);
    await expectAiReviewDetailsMatchesPackageInfo(secondAiPackage);

    await editAiReviewComment('AI review draft');
    await fillPanelSearch('ai-review-attributions-header', 'AI package');
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage],
      [secondAiPackage, manualPackage],
    );
    expect(getTemporaryDisplayPackageInfo(store.getState()).comment).toBe(
      'AI review draft',
    );
    await expectUnsavedChangesPopupClosed();

    await clearPanelSearch('ai-review-attributions-header');
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage, secondAiPackage],
      [manualPackage],
    );
    await clickPackageCard(ATTRIBUTIONS_PANEL, aiPackage);
    await expectUnsavedChangesPopupOpen();
    expect(screen.getByText(text.unsavedChangesPopup.discard)).toBeVisible();
  });

  it('replaces a manual attribution selected before entering AI review', async () => {
    const { store } = await renderApp({
      data,
      actions: [
        setSelectedAttributionId(manualId),
        navigateToView(View.AiReview),
      ],
    });

    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    expect(getSelectedAttributionId(store.getState())).toBe(aiId);
    await expectPackageCards(
      ATTRIBUTIONS_PANEL,
      [aiPackage, secondAiPackage],
      [manualPackage],
    );
  });

  it('shows a no-matches empty state without mounting the details form', async () => {
    const { store } = await renderApp({
      data,
      actions: [navigateToView(View.AiReview)],
    });

    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    await fillPanelSearch('ai-review-attributions-header', 'Manual package');
    expect(getIsPackageInfoDirty(store.getState())).toBe(false);

    await expectTextVisible(text.aiReviewView.noMatchingAttributions);
    expect(
      screen.queryByLabelText('attribution column'),
    ).not.toBeInTheDocument();
  });

  it('searches linked resources and restores them after clearing', async () => {
    await renderApp({
      data: linkedResourcesData,
      actions: [setSelectedAttributionId(aiId), navigateToView(View.AiReview)],
    });

    await expectAiReviewDetailsMatchesPackageInfo(aiPackage);
    await expectResourceItemsShown(
      [linkedResourceName1, linkedResourceName2],
      LINKED_RESOURCES_TREE,
    );

    await searchTree(linkedResourceName1, 'linked-resources-tree-header');
    await expectResourceItemsShown(
      [linkedResourceName1],
      LINKED_RESOURCES_TREE,
    );
    await expectResourceItemsNotShown(
      [linkedResourceName2],
      LINKED_RESOURCES_TREE,
    );

    await clearTreeSearch('linked-resources-tree-header');
    await expectResourceItemsShown(
      [linkedResourceName1, linkedResourceName2],
      LINKED_RESOURCES_TREE,
    );
  });

  it('shows the project empty state without mounting the details form', async () => {
    const emptyData = getParsedInputFileEnrichedWithTestData({
      resources: {},
      manualAttributions: deserializeAttributions({}),
    });

    await renderApp({
      data: emptyData,
      actions: [navigateToView(View.AiReview)],
    });

    await expectTextVisible(text.aiReviewView.noAttributionsToReview);
    expect(
      screen.queryByLabelText('attribution column'),
    ).not.toBeInTheDocument();
  });

  it('shows the project empty state when only manual attributions exist', async () => {
    const manualOnlyData = getParsedInputFileEnrichedWithTestData({
      resources: { [resourceName]: 1 },
      manualAttributions: deserializeAttributions({
        [manualId]: manualPackage,
      }),
      resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
        [faker.opossum.filePath(resourceName)]: [manualId],
      }),
    });
    const { store } = await renderApp({
      data: manualOnlyData,
      actions: [
        setSelectedAttributionId(manualId),
        navigateToView(View.AiReview),
      ],
    });

    await expectTextVisible(text.aiReviewView.noAttributionsToReview);
    expect(getSelectedAttributionId(store.getState())).toBe('');
    expect(
      screen.queryByLabelText('attribution column'),
    ).not.toBeInTheDocument();
    await expectPackageCards(ATTRIBUTIONS_PANEL, [], [manualPackage]);
  });

  it('keeps a selection that is beyond the first page', async () => {
    const attributions = Array.from(
      { length: ATTRIBUTION_PAGE_SIZE + 1 },
      (_, index) =>
        faker.opossum.rawAttribution({
          packageName: `AI package ${String(index).padStart(3, '0')}`,
          aiAttributes: {},
        }),
    );
    const [targetAttributionId, targetPackage] =
      attributions[ATTRIBUTION_PAGE_SIZE];
    const outOfPageData = getParsedInputFileEnrichedWithTestData({
      resources: { [resourceName]: 1 },
      manualAttributions: deserializeAttributions(
        Object.fromEntries(attributions),
      ),
      resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
        [faker.opossum.filePath(resourceName)]: attributions.map(
          ([attributionId]) => attributionId,
        ),
      }),
    });

    await renderApp({
      data: outOfPageData,
      actions: [
        setSelectedAttributionId(targetAttributionId),
        navigateToView(View.AiReview),
      ],
    });

    await expectAiReviewDetailsMatchesPackageInfo(targetPackage);
  });
});
