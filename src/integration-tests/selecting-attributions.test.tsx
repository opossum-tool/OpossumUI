// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import userEvent from '@testing-library/user-event';
import { describe, it } from 'vitest';

import { deserializeAttributions } from '../ElectronBackend/input/parseInputData';
import { getParsedInputFileEnrichedWithTestData } from '../Frontend/test-helpers/general-test-helpers';
import { text } from '../shared/text';
import { faker } from '../testing/Faker';
import { renderApp } from '../testing/render-app';
import {
  ATTRIBUTIONS_PANEL,
  clickPackageCard,
  clickPackageCardCheckbox,
  clickPanelButton,
  clickPathBarBreadcrumb,
  clickPathBarHistoryButton,
  clickPopupButton,
  clickSelectAllCheckbox,
  expectAttributionFormMatchesPackageInfo,
  expectPackageCardCheckbox,
  expectPackageCards,
  expectPathBarCrumbs,
  expectPopupHasText,
  expectPopupHidden,
  expectSelectAllCheckbox,
  expectSelectedTabIs,
  gotoResource,
  gotoResourceInOtherTree,
  gotoResourceTreeRoot,
  LINKED_RESOURCES_TREE,
  selectTab,
} from '../testing/ui';

const [resourceName1, resourceName2, resourceName3, resourceName4] =
  faker.opossum.resourceNames({ count: 4 });
// A guaranteed-unique file without attributions, so select-all is disabled
// there (resource names may collide, so it is derived from one of them).
const emptyResourceName = `${resourceName4}-few-jobs`;
const [attributionId1, packageInfo1] = faker.opossum.rawAttribution({
  packageName: 'a',
});
const [attributionId2, packageInfo2] = faker.opossum.rawAttribution({
  packageName: 'b',
});
const [attributionId3, packageInfo3] = faker.opossum.rawAttribution({
  packageName: 'c',
});

const data = getParsedInputFileEnrichedWithTestData({
  resources: faker.opossum.resources({
    [resourceName1]: {
      [resourceName2]: {
        [resourceName3]: 1,
      },
    },
    [resourceName4]: 1,
    // file without attributions, so select-all is disabled there
    [emptyResourceName]: 1,
  }),
  manualAttributions: deserializeAttributions({
    [attributionId1]: packageInfo1,
    [attributionId2]: packageInfo2,
    [attributionId3]: packageInfo3,
  }),
  resourcesToManualAttributions: faker.opossum.resourcesToAttributions({
    [faker.opossum.filePath(resourceName1, resourceName2, resourceName3)]: [
      attributionId1,
    ],
    [faker.opossum.filePath(resourceName4)]: [attributionId2],
    [faker.opossum.folderPath(resourceName1, resourceName2)]: [attributionId3],
  }),
});

describe('selecting attributions', () => {
  it('keeps the reviewed attribution when returning Home from a linked resource', async () => {
    await renderApp({ data });
    await clickPackageCard(ATTRIBUTIONS_PANEL, packageInfo1);

    await gotoResourceInOtherTree(LINKED_RESOURCES_TREE, resourceName1);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);
    await gotoResourceTreeRoot();

    await expectAttributionFormMatchesPackageInfo(packageInfo1);
    await expectSelectedTabIs(ATTRIBUTIONS_PANEL, 'children');

    await gotoResource(resourceName4);
    await expectAttributionFormMatchesPackageInfo(packageInfo2);
  });

  it('keeps the reviewed attribution through breadcrumbs and history navigation', async () => {
    await renderApp({ data });
    await gotoResource(resourceName1, resourceName2);
    await expectAttributionFormMatchesPackageInfo(packageInfo3);
    await selectTab(ATTRIBUTIONS_PANEL, 'children');
    await clickPackageCard(ATTRIBUTIONS_PANEL, packageInfo1);

    await clickPathBarBreadcrumb(resourceName1);
    await expectPathBarCrumbs(['Home', resourceName1], [resourceName2]);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);
    await expectSelectedTabIs(ATTRIBUTIONS_PANEL, 'children');

    await clickPathBarHistoryButton('go back');
    await expectPathBarCrumbs(['Home', resourceName1, resourceName2]);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);
    await expectSelectedTabIs(ATTRIBUTIONS_PANEL, 'children');

    await clickPathBarHistoryButton('go forward');
    await expectPathBarCrumbs(['Home', resourceName1], [resourceName2]);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);
    await expectSelectedTabIs(ATTRIBUTIONS_PANEL, 'children');
  });

  it('allows selecting and deselecting all attributions in the active tab', async () => {
    await renderApp({ data });
    await gotoResource(resourceName4);
    await expectSelectedTabIs(ATTRIBUTIONS_PANEL, 'resource');
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo2, false);

    await clickSelectAllCheckbox(ATTRIBUTIONS_PANEL);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo2, true);

    await clickPanelButton(ATTRIBUTIONS_PANEL, text.packageLists.delete);
    await expectPopupHasText(
      text.deleteAttributionsPopup.ariaLabel,
      `${text.deleteAttributionsPopup.deleteAttributions({
        attributions: 'attribution',
      })} 1 resource:`,
    );

    await clickPopupButton('confirm delete popup', text.buttons.cancel);
    await expectPopupHidden('confirm delete popup');
    await selectTab(ATTRIBUTIONS_PANEL, 'unrelated');
    await clickSelectAllCheckbox(ATTRIBUTIONS_PANEL);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo1, true);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo3, true);

    await clickPanelButton(ATTRIBUTIONS_PANEL, text.packageLists.delete);
    await expectPopupHasText(
      text.deleteAttributionsPopup.ariaLabel,
      `${text.deleteAttributionsPopup.deleteAttributions({
        attributions: '2 attributions',
      })} 2 resources:`,
    );

    await clickPopupButton('confirm delete popup', text.buttons.cancel);
    await expectPopupHidden('confirm delete popup');
    await clickSelectAllCheckbox(ATTRIBUTIONS_PANEL);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo1, false);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo3, false);
  });

  it('disables select-all when the selected resource has no attributions', async () => {
    // Manual attributions fall back to the closest ancestor with
    // attributions, so only a project without any attributions at all
    // yields a select-all checkbox that is disabled.
    const noAttributionsData = getParsedInputFileEnrichedWithTestData({
      resources: faker.opossum.resources({ [emptyResourceName]: 1 }),
    });
    await renderApp({ data: noAttributionsData });

    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, { enabled: false });
  });

  it('shows select-all as partially checked while only some cards are selected', async () => {
    await renderApp({ data });
    await gotoResource(resourceName4);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, { enabled: true });
    await selectTab(ATTRIBUTIONS_PANEL, 'unrelated');

    await clickPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo1);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, { indeterminate: true });
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo1, true);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo3, false);

    await clickPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo3);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, {
      checked: true,
      indeterminate: false,
    });
  });

  it('resets the bulk selection when switching tabs', async () => {
    await renderApp({ data });
    await gotoResource(resourceName4);
    await clickSelectAllCheckbox(ATTRIBUTIONS_PANEL);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo2, true);

    await selectTab(ATTRIBUTIONS_PANEL, 'unrelated');

    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo1, false);
    await expectPackageCardCheckbox(ATTRIBUTIONS_PANEL, packageInfo3, false);
    await expectSelectAllCheckbox(ATTRIBUTIONS_PANEL, {
      checked: false,
      indeterminate: false,
    });
  });

  it('allows navigating through the attributions list by keyboard', async () => {
    await renderApp({ data });
    await expectPackageCards(ATTRIBUTIONS_PANEL, [
      packageInfo1,
      packageInfo2,
      packageInfo3,
    ]);
    await clickPackageCard(ATTRIBUTIONS_PANEL, packageInfo1);
    await expectAttributionFormMatchesPackageInfo(packageInfo1);

    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');
    await expectAttributionFormMatchesPackageInfo(packageInfo3);

    await userEvent.keyboard('{ArrowUp}');
    await userEvent.keyboard('{Enter}');
    await expectAttributionFormMatchesPackageInfo(packageInfo2);
  });
});
