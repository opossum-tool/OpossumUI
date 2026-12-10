// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect } from '@playwright/test';

import { parseOpossumFile } from '../../ElectronBackend/input/parseFile';
import { text } from '../../shared/text';
import { getAiOriginalFields } from '../../testing/ai-attribution';
import { faker, test } from '../utils';

const cliResourceName = faker.opossum.resourceName();
const cliResourcePath = faker.opossum.filePath(cliResourceName);
const [preselectedAttributionId, preselectedPackageInfo] =
  faker.opossum.rawAttribution({
    preSelected: true,
  });

test.describe('saving an archive opened from the CLI', () => {
  test.use({
    data: {
      inputData: faker.opossum.inputData({
        externalAttributions: faker.opossum.rawAttributions({
          [preselectedAttributionId]: preselectedPackageInfo,
        }),
        resources: faker.opossum.resources({ [cliResourceName]: 1 }),
        resourcesToAttributions: faker.opossum.resourcesToAttributions({
          [cliResourcePath]: [preselectedAttributionId],
        }),
      }),
    },
    openFromCLI: true,
  });

  test('persists a modification', async ({
    attributionDetails,
    attributionsPanel,
    filePaths,
    menuBar,
    resourcesTree,
  }) => {
    const comment = faker.lorem.sentences();

    await menuBar.assert.initiallyDisabledEntriesAreEnabled();
    await resourcesTree.goto(cliResourceName);
    await attributionsPanel.packageCard.click(preselectedPackageInfo);
    await attributionDetails.attributionForm.comment.fill(comment);
    await menuBar.saveChanges();

    // wait for the changes to be written to disk before loading
    await expect
      .poll(
        () => archiveContainsSavedAttribution(filePaths!.opossum, comment),
        {
          message: 'Expected saved output to contain the updated attribution',
        },
      )
      .toBe(true);

    await menuBar.openFileAndWaitForLoad(filePaths!.opossum);
    await resourcesTree.goto(cliResourceName);
    await attributionsPanel.packageCard.click(preselectedPackageInfo);
    await attributionDetails.attributionForm.assert.commentIs(comment);
  });

  test.describe('attribution form save with autosave', () => {
    test.use({ autosaveIntervalMs: 1_000 });

    test('persists a modification to the archive', async ({
      attributionDetails,
      attributionsPanel,
      filePaths,
      resourcesTree,
    }) => {
      const comment = `Autosaved comment ${faker.string.uuid()}`;

      await resourcesTree.goto(cliResourceName);
      await attributionsPanel.packageCard.click(preselectedPackageInfo);
      await attributionDetails.attributionForm.comment.fill(comment);
      await attributionDetails.saveButton.click();
      await expect(attributionDetails.saveButton).toBeDisabled();

      await expect
        .poll(
          () => archiveContainsSavedAttribution(filePaths!.opossum, comment),
          { message: 'Expected autosave to persist the submitted comment' },
        )
        .toBe(true);
    });
  });
});

const [
  auditLinkedResourceName,
  auditDeletedResourceName,
  auditRejectedResourceName,
] = faker.opossum.resourceNames({ count: 3 });
const auditLinkedResourcePath = faker.opossum.filePath(auditLinkedResourceName);
const auditDeletedResourcePath = faker.opossum.filePath(
  auditDeletedResourceName,
);
const auditRejectedResourcePath = faker.opossum.filePath(
  auditRejectedResourceName,
);
const [auditLinkedAttributionId, auditLinkedPackageInfo] =
  faker.opossum.rawAttribution();
const [auditPreservedAttributionId, auditPreservedPackageInfo] =
  faker.opossum.rawAttribution();
const auditPreservedAiMetadata = {
  source: 'saved output',
  nested: { value: 2 },
};
const [auditRejectedAttributionId, auditRejectedPackageInfo] =
  faker.opossum.rawAttribution();
const [auditDeletedAttributionId, auditDeletedPackageInfo] =
  faker.opossum.rawAttribution();

test.describe('saving an archive opened with the file dialog', () => {
  test.use({
    data: {
      inputData: faker.opossum.inputData({
        externalAttributions: faker.opossum.rawAttributions({
          [auditLinkedAttributionId]: auditLinkedPackageInfo,
          [auditRejectedAttributionId]: auditRejectedPackageInfo,
        }),
        resources: faker.opossum.resources({
          [auditLinkedResourceName]: 1,
          [auditDeletedResourceName]: 1,
          [auditRejectedResourceName]: 1,
        }),
        resourcesToAttributions: faker.opossum.resourcesToAttributions({
          [auditLinkedResourcePath]: [auditLinkedAttributionId],
          [auditRejectedResourcePath]: [auditRejectedAttributionId],
        }),
      }),
      outputData: faker.opossum.outputData({
        manualAttributions: faker.opossum.rawAttributions({
          [auditDeletedAttributionId]: auditDeletedPackageInfo,
          [auditPreservedAttributionId]: {
            ...auditPreservedPackageInfo,
            ...{ aiAttributes: auditPreservedAiMetadata },
          },
        }),
        resourcesToAttributions: faker.opossum.resourcesToAttributions({
          [auditDeletedResourcePath]: [auditDeletedAttributionId],
          [auditRejectedResourcePath]: [auditDeletedAttributionId],
          [auditLinkedResourcePath]: [auditPreservedAttributionId],
        }),
      }),
    },
    openFromCLI: false,
  });

  test('persists modifications', async ({
    attributionDetails,
    attributionsPanel,
    confirmDeletePopup,
    filePaths,
    menuBar,
    resourcesTree,
    signalsPanel,
  }) => {
    const comment = `Persisted audit value ${faker.string.uuid()}`;

    await menuBar.openFileAndWaitForLoad(filePaths!.opossum);

    await resourcesTree.goto(auditLinkedResourceName);
    await signalsPanel.packageCard.click(auditLinkedPackageInfo);
    await attributionDetails.linkButton.click();

    await resourcesTree.goto(auditDeletedResourceName);
    await attributionsPanel.packageCard.click(auditDeletedPackageInfo);
    await attributionDetails.deleteButton.click();
    await confirmDeletePopup.deleteGloballyButton.click();

    await resourcesTree.goto(auditRejectedResourceName);
    await signalsPanel.packageCard.click(auditRejectedPackageInfo);
    await attributionDetails.deleteButton.click();
    await signalsPanel.packageCard.assert.isHidden(auditRejectedPackageInfo);

    await resourcesTree.goto(auditLinkedResourceName);
    await attributionsPanel.packageCard.click(auditLinkedPackageInfo);
    await attributionDetails.attributionForm.comment.fill(comment);
    await menuBar.saveChanges();

    // Wait for the changes to be written to disk before loading.
    await expectSavedComment(filePaths!.opossum, comment);
    await expectSavedAiMetadata(
      filePaths!.opossum,
      auditPreservedAttributionId,
      auditPreservedAiMetadata,
    );

    await menuBar.openFileAndWaitForLoad(filePaths!.opossum);

    await resourcesTree.goto(auditLinkedResourceName);
    await attributionsPanel.packageCard.click(auditLinkedPackageInfo);
    await attributionDetails.attributionForm.assert.commentIs(comment);

    await resourcesTree.goto(auditDeletedResourceName);
    await attributionsPanel.packageCard.assert.isHidden(
      auditDeletedPackageInfo,
    );

    await resourcesTree.goto(auditRejectedResourceName);
    await attributionsPanel.packageCard.assert.isHidden(
      auditDeletedPackageInfo,
    );
    await signalsPanel.packageCard.assert.isHidden(auditRejectedPackageInfo);
    await signalsPanel.showDeletedButton.click();
    await signalsPanel.packageCard.assert.isVisible(auditRejectedPackageInfo);
  });
});

const aiReviewResourceName = 'ai-review-save-sanity.ts';
const aiReviewResourcePath = faker.opossum.filePath(aiReviewResourceName);
const aiReviewOriginalUrl = 'https://ai-original.example/project';
const [aiReviewAttributionId, aiReviewPackageInfo] =
  faker.opossum.rawAttribution({
    packageName: 'ai-review-save-sanity',
    packageNamespace: '@example',
    packageType: 'npm',
    packageVersion: '1.0.0',
    copyright: 'Copyright 2026 Example contributors',
    licenseName: 'MIT',
    firstParty: false,
    url: aiReviewOriginalUrl,
  });
const aiReviewUrlField = {
  value: aiReviewOriginalUrl,
  deferred: true,
  reason: 'URL found in the package manifest.',
  details: 'Verified against the **upstream project**.',
};
const aiReviewMetadata = {
  model: 'e2e-review-model',
  fields: {
    ...getAiOriginalFields(aiReviewPackageInfo),
    url: aiReviewUrlField,
  },
};
const reviewedAiMetadata = {
  ...aiReviewMetadata,
  humanModified: true,
  fields: {
    ...aiReviewMetadata.fields,
    url: { ...aiReviewUrlField, reviewed: true },
  },
};

test.describe('saving AI Review changes', () => {
  test.use({
    data: {
      inputData: faker.opossum.inputData({
        resources: faker.opossum.resources({ [aiReviewResourceName]: 1 }),
      }),
      outputData: faker.opossum.outputData({
        manualAttributions: {
          [aiReviewAttributionId]: {
            ...aiReviewPackageInfo,
            aiAttributes: aiReviewMetadata,
          },
        },
        resourcesToAttributions: {
          [aiReviewResourcePath]: [aiReviewAttributionId],
        },
      }),
    },
    openFromCLI: true,
  });

  test('persists an edited and reviewed AI field through File Save and reopening', async ({
    aiReviewView,
    attributionDetails,
    attributionsPanel,
    filePaths,
    menuBar,
    topBar,
  }) => {
    const editedUrl = 'https://human-reviewed.example/project';
    await aiReviewView.open();
    await attributionsPanel.packageCard.click(aiReviewPackageInfo);
    await aiReviewView.editUrl(editedUrl);
    await aiReviewView.expandField(text.attributionColumn.upstreamAddress);
    await aiReviewView.markReviewed();
    await attributionDetails.assert.saveButtonIsEnabled();

    await menuBar.saveChanges();

    await expectSavedAiMetadata(
      filePaths!.opossum,
      aiReviewAttributionId,
      reviewedAiMetadata,
    );
    const savedAttributions = await readSavedAttributions(filePaths!.opossum);
    expect(savedAttributions[aiReviewAttributionId]).toMatchObject({
      url: editedUrl,
    });
    expect(savedAttributions[aiReviewAttributionId]).not.toHaveProperty(
      'aiFieldReviews',
    );
    const savedOutput = await readSavedOutput(filePaths!.opossum);
    expect(savedOutput).toMatchObject({
      resourcesToAttributions: {
        [aiReviewResourcePath]: [aiReviewAttributionId],
      },
    });
    await attributionDetails.assert.saveButtonIsDisabled();

    await topBar.auditViewButton.click();
    await menuBar.openFileAndWaitForLoad(filePaths!.opossum);
    await aiReviewView.open();
    await attributionsPanel.packageCard.click(aiReviewPackageInfo);

    await aiReviewView.assert.fieldValueIs(
      text.attributionColumn.upstreamAddress,
      editedUrl,
    );
    await aiReviewView.assert.fieldIsReviewed(
      text.attributionColumn.upstreamAddress,
    );
    await aiReviewView.assert.fieldIsModified(
      text.attributionColumn.upstreamAddress,
    );
    await aiReviewView.expandField(text.attributionColumn.upstreamAddress);
    await aiReviewView.assert.originalSuggestionIs({
      value: aiReviewOriginalUrl,
      reason: aiReviewUrlField.reason,
      detailsText: 'upstream project',
    });
  });
});

async function expectSavedComment(filePath: string, comment: string) {
  await expect
    .poll(() => archiveContainsSavedAttribution(filePath, comment), {
      message: 'Expected saved output to contain the updated attribution',
    })
    .toBe(true);
}

async function expectSavedAiMetadata(
  filePath: string,
  attributionId: string,
  metadata: Record<string, unknown>,
) {
  await expect
    .poll(
      async () => {
        const attributions = await readSavedAttributions(filePath);
        return attributions[attributionId]?.aiAttributes;
      },
      { message: 'Expected saved output to preserve the AI metadata' },
    )
    .toMatchObject(metadata);
}

async function archiveContainsSavedAttribution(
  filePath: string,
  comment: string,
): Promise<boolean> {
  const attributions = await readSavedAttributions(filePath);
  return Object.values(attributions).some(
    (attribution) => attribution.comment === comment,
  );
}

async function readSavedAttributions(filePath: string) {
  const output = await readSavedOutput(filePath);
  return output?.manualAttributions ?? {};
}

async function readSavedOutput(filePath: string) {
  const parsedFile = await parseOpossumFile(filePath);
  if (!('input' in parsedFile) || parsedFile.output === null) {
    return null;
  }
  return parsedFile.output;
}
