// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { describe, it } from 'vitest';

import { deserializeAttributions } from '../ElectronBackend/input/parseInputData';
import { getParsedInputFileEnrichedWithTestData } from '../Frontend/test-helpers/general-test-helpers';
import { text } from '../shared/text';
import { faker } from '../testing/Faker';
import { renderApp } from '../testing/render-app';
import {
  ATTRIBUTIONS_PANEL,
  clickPackageCard,
  clickSelectAllCheckbox,
  expectAttributionFormIsEmpty,
  expectAttributionFormMatchesPackageInfo,
  expectPackageCardOrder,
  expectSelectAllCheckbox,
  expectUnsavedChangesPopupClosed,
  fillFormField,
  SIGNALS_PANEL,
  sortPanelBy,
} from '../testing/ui';

const [resourceName1, resourceName2, resourceName3] =
  faker.opossum.resourceNames({ count: 3 });
const source = { name: 'sorting-test-source', documentConfidence: 0 };
const [attributionId1, packageInfo1] = faker.opossum.rawAttribution({
  packageName: 'a',
  packageVersion: undefined,
  classification: 0,
  source,
});
const [attributionId2, packageInfo2] = faker.opossum.rawAttribution({
  packageName: 'b',
  packageVersion: undefined,
  classification: 1,
  source,
});
const [attributionId3, packageInfo3] = faker.opossum.rawAttribution({
  packageName: 'c',
  packageVersion: undefined,
  classification: 2,
  source,
});
const [signalId1, signal1] = faker.opossum.rawAttribution({
  packageName: 'signal a',
  packageVersion: undefined,
  classification: 0,
  source,
});
const [signalId2, signal2] = faker.opossum.rawAttribution({
  packageName: 'signal b',
  packageVersion: undefined,
  classification: 1,
  source,
});

const data = getParsedInputFileEnrichedWithTestData({
  resources: faker.opossum.resources({
    [resourceName1]: 1,
    [resourceName2]: 1,
    [resourceName3]: 1,
  }),
  manualAttributions: deserializeAttributions({
    [attributionId1]: packageInfo1,
    [attributionId2]: packageInfo2,
    [attributionId3]: packageInfo3,
  }),
  resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
    [faker.opossum.filePath(resourceName1)]: [attributionId1],
    [faker.opossum.filePath(resourceName2)]: [attributionId2],
    [faker.opossum.filePath(resourceName3)]: [attributionId3],
  }),
  externalAttributions: deserializeAttributions({
    [signalId1]: signal1,
    [signalId2]: signal2,
  }),
  resourcesToExternalAttributions: faker.opossum.resourcesToAttributions({
    [faker.opossum.filePath(resourceName1)]: [signalId1],
    [faker.opossum.filePath(resourceName2)]: [signalId2],
  }),
});

describe('sorting attributions', () => {
  it('sorts attributions by classification', async () => {
    await renderApp({ data });

    await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [
      packageInfo1,
      packageInfo2,
      packageInfo3,
    ]);

    await sortPanelBy(ATTRIBUTIONS_PANEL, text.sortings.classification);

    await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [
      packageInfo3,
      packageInfo2,
      packageInfo1,
    ]);
  });

  it('clears the selected attribution and the multi-selection when sorting', async () => {
    await renderApp({ data });

    await clickPackageCard(ATTRIBUTIONS_PANEL, packageInfo1);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);
    await clickSelectAllCheckbox(ATTRIBUTIONS_PANEL);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, { checked: true });

    await sortPanelBy(ATTRIBUTIONS_PANEL, text.sortings.classification);

    await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [
      packageInfo3,
      packageInfo2,
      packageInfo1,
    ]);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, {
      checked: false,
      indeterminate: false,
    });
    await expectAttributionFormIsEmpty();
  });

  it('does not open the unsaved-changes prompt when selecting the current sorting', async () => {
    await renderApp({ data });

    await clickPackageCard(ATTRIBUTIONS_PANEL, packageInfo1);
    fillFormField('comment', faker.lorem.sentences());

    await sortPanelBy(ATTRIBUTIONS_PANEL, text.sortings.name);

    await expectUnsavedChangesPopupClosed();
    await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [
      packageInfo1,
      packageInfo2,
      packageInfo3,
    ]);
  });

  it('keeps the reviewed attribution when sorting the signals panel', async () => {
    await renderApp({ data });

    await clickPackageCard(ATTRIBUTIONS_PANEL, packageInfo1);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);

    await sortPanelBy(SIGNALS_PANEL, text.sortings.classification);

    await expectPackageCardOrder(SIGNALS_PANEL, [signal2, signal1]);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);
  });

  it('keeps the reviewed signal but clears the multi-selection when sorting the attributions panel', async () => {
    await renderApp({ data });

    await clickPackageCard(SIGNALS_PANEL, signal1);
    await expectAttributionFormMatchesPackageInfo(signal1);
    await clickSelectAllCheckbox(ATTRIBUTIONS_PANEL);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, { checked: true });

    await sortPanelBy(ATTRIBUTIONS_PANEL, text.sortings.classification);

    await expectPackageCardOrder(ATTRIBUTIONS_PANEL, [
      packageInfo3,
      packageInfo2,
      packageInfo1,
    ]);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, { checked: false });
    await expectAttributionFormMatchesPackageInfo(signal1);
  });
});
