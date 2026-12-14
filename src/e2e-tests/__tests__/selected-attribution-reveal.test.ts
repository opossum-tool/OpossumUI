// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Locator } from '@playwright/test';

import { ATTRIBUTION_PAGE_SIZE } from '../../Frontend/util/attribution-page-query';
import { text } from '../../shared/text';
import { faker, test } from '../utils';

const packageVersion = '1.0.0';
const manualAttributionCount = ATTRIBUTION_PAGE_SIZE + 20;
// The selected row is arranged with its vertical center at this fraction of
// the scroller's visible height: clearly inside the viewport, but
// deliberately off-center, so that an unnecessary re-reveal is detectable —
// the reveal requests center alignment for the selected row, which would
// move the row away from its arranged position.
const arrangedRowPosition = 0.75;
// Slack for sub-pixel rounding when comparing a row's position against the
// position arranged before the save.
const rowPositionTolerance = 0.01;
const resourceNames = {
  origin: 'origin',
  destination: 'destination',
  other: 'other',
  target: 'target',
  child: 'child',
  leaf: 'leaf',
};
const [targetId, target] = faker.opossum.rawAttribution({
  packageName: 'shared-target',
  packageVersion,
  licenseName: 'Target-License',
});
const [competingId, competing] = faker.opossum.rawAttribution({
  packageName: 'origin-competing',
  packageVersion,
  licenseName: 'Competing-License',
});
const [destinationManualId, destinationManual] = faker.opossum.rawAttribution({
  packageName: 'destination-manual',
  packageVersion,
  licenseName: 'Destination-License',
});
const manualPrecedingAttributions = Array.from(
  { length: manualAttributionCount },
  (_, index) =>
    faker.opossum.rawAttribution({
      packageName: `manual-${index.toString().padStart(3, '0')}`,
      packageVersion,
    }),
);
// The target row must have list content below it, so that reveals can align
// it inside the viewport.
const rowsBelowTarget = Array.from({ length: 4 }, (_, index) =>
  faker.opossum.rawAttribution({
    packageName: `zzzz-below-${index.toString().padStart(2, '0')}`,
    packageVersion,
  }),
);
const [manualGroupSignalId, manualGroupSignal] = faker.opossum.rawAttribution({
  packageName: 'origin-signal-for-navigation',
  packageVersion,
  source: { name: 'Manual-group scan', documentConfidence: 0 },
});
const source = { name: 'ScanCode', documentConfidence: 0 };
const [signalId, signal] = faker.opossum.rawAttribution({
  packageName: 'zzzz-target',
  packageVersion,
  licenseName: 'Signal-License',
  source,
});
const [otherSignalId, otherSignal] = faker.opossum.rawAttribution({
  packageName: 'origin-signal',
  packageVersion,
  licenseName: 'Other-Signal-License',
  source,
});
const precedingSignals = Array.from(
  { length: ATTRIBUTION_PAGE_SIZE + 20 },
  (_, index) =>
    faker.opossum.rawAttribution({
      packageName: `destination-${index.toString().padStart(3, '0')}`,
      packageVersion,
      source,
    }),
);

test.beforeEach(async ({ window }) => {
  await window.emulateMedia({ reducedMotion: 'reduce' });
});

const resources = faker.opossum.resources({
  [resourceNames.origin]: {
    [resourceNames.target]: 1,
    [resourceNames.child]: 1,
  },
  [resourceNames.destination]: { [resourceNames.leaf]: 1 },
  [resourceNames.other]: { [resourceNames.leaf]: 1 },
});

const directPaths = {
  origin: faker.opossum.folderPath(resourceNames.origin),
  child: faker.opossum.filePath(resourceNames.origin, resourceNames.child),
  destination: faker.opossum.filePath(
    resourceNames.destination,
    resourceNames.leaf,
  ),
  other: faker.opossum.filePath(resourceNames.other, resourceNames.leaf),
};

test.describe('selected manual attribution', () => {
  test.use({
    data: {
      inputData: faker.opossum.inputData({
        resources,
        externalAttributions: faker.opossum.rawAttributions({
          [manualGroupSignalId]: manualGroupSignal,
        }),
        resourcesToAttributions: faker.opossum.resourcesToAttributions({
          [directPaths.origin]: [manualGroupSignalId],
        }),
      }),
      outputData: faker.opossum.outputData({
        manualAttributions: faker.opossum.rawAttributions({
          [targetId]: target,
          [competingId]: competing,
          [destinationManualId]: destinationManual,
          ...Object.fromEntries(manualPrecedingAttributions),
          ...Object.fromEntries(rowsBelowTarget),
        }),
        resourcesToAttributions: faker.opossum.resourcesToAttributions({
          [directPaths.origin]: [
            targetId,
            competingId,
            ...manualPrecedingAttributions.map(([id]) => id),
            ...rowsBelowTarget.map(([id]) => id),
          ],
          [faker.opossum.folderPath(resourceNames.destination)]: [competingId],
          [directPaths.destination]: [
            destinationManualId,
            targetId,
            ...manualPrecedingAttributions.map(([id]) => id),
          ],
          [faker.opossum.folderPath(resourceNames.other)]: [competingId],
          [directPaths.other]: [targetId],
        }),
      }),
    },
  });

  test('reveals the selected attribution when returning Home from a linked resource', async ({
    linkedResourcesTree,
    attributionsPanel,
    attributionDetails,
    pathBar,
  }) => {
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.assert.selectedTabIs('onChildren');
    await attributionsPanel.packageCard.assert.isNotInViewport(target);
    await attributionsPanel.scrollToBottomUntilVisible(target);
    await attributionsPanel.packageCard.click(target);
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);

    await linkedResourcesTree.clickResource(resourceNames.destination);
    await attributionsPanel.packageCard.assert.isInViewport(target);
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);

    await pathBar.clickOnBreadcrumb('Home');

    await attributionsPanel.assert.selectedTabIs('onChildren');
    await attributionsPanel.packageCard.assert.isInViewport(target);
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);
    await attributionsPanel.assert.selectedAttributionIs(targetId);
  });

  test('reveals a selected attribution after saving a changed sort value globally', async ({
    resourcesTree,
    attributionsPanel,
    attributionDetails,
    confirmSavePopup,
  }) => {
    const updatedPackageName = 'manual-150-renamed-target';

    await resourcesTree.goto(resourceNames.origin);
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.scrollToBottomUntilVisible(target);
    await attributionsPanel.packageCard.click(target);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);

    await attributionsPanel.scrollToTop();
    await attributionsPanel.packageCard.assert.isFirstVisible(
      manualPrecedingAttributions[0][1],
    );
    await attributionsPanel.packageCard.assert.isNotInViewport(target);
    await attributionDetails.attributionForm.name.fill(updatedPackageName);
    await attributionsPanel.packageCard.assert.isNotInViewport(target);

    await attributionDetails.saveButton.click();
    await confirmSavePopup.assert.isVisible();
    await confirmSavePopup.saveGloballyButton.click();
    await confirmSavePopup.assert.isHidden();

    await attributionDetails.attributionForm.assert.nameIs(updatedPackageName);
    await attributionDetails.assert.saveButtonIsDisabled();
    const updatedTarget = { ...target, packageName: updatedPackageName };
    await attributionsPanel.packageCard.assert.isInViewport(updatedTarget);
    await attributionsPanel.packageCard.assert.signalAboveSecondSignal(
      manualPrecedingAttributions[149][1],
      updatedTarget,
    );
    await attributionsPanel.packageCard.assert.signalAboveSecondSignal(
      updatedTarget,
      manualPrecedingAttributions[150][1],
    );
    await attributionsPanel.assert.selectedAttributionIs(targetId);
  });

  test('reveals repeated comment-only saves without moving an already visible row', async ({
    window,
    resourcesTree,
    attributionsPanel,
    attributionDetails,
    confirmSavePopup,
  }) => {
    const scroller = window
      .getByTestId('attributions-panel')
      .locator('[data-virtuoso-scroller]');
    await resourcesTree.goto(resourceNames.origin);
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.scrollToBottomUntilVisible(target);
    await attributionsPanel.packageCard.click(target);
    await attributionDetails.assert.loadingIndicatorIsHidden();

    // First save: the row is arranged unambiguously outside the viewport,
    // so the reveal must bring it back in.
    const firstSaveBaseline = await scroller.getAttribute(
      'data-selection-reveal-settled',
    );
    await attributionsPanel.scrollToTop();
    await attributionsPanel.packageCard.assert.isNotInViewport(target);
    await attributionDetails.attributionForm.comment.fill('first comment');
    await attributionDetails.saveButton.click();
    await confirmSavePopup.saveGloballyButton.click();
    await confirmSavePopup.assert.isHidden();
    await attributionDetails.assert.saveButtonIsDisabled();
    // The save triggers a reveal that re-aligns the selected row once the
    // save has been persisted; the scroller is stamped with the reveal key
    // only once the reveal has fully settled, so await that before asserting
    // or arranging.
    await waitForSaveRevealSettled(scroller, firstSaveBaseline);
    await attributionsPanel.packageCard.assert.isInViewport(target);

    // Arrangement only: park the row clearly inside the viewport but
    // deliberately off-center, and record its position. The reveal requests
    // center alignment for the selected row, so an unnecessary re-reveal
    // would move the row away from its arranged position.
    const arrangedPosition = await positionRowInViewport(
      scroller,
      attributionsPanel.packageCard.node(target),
      arrangedRowPosition,
    );

    // Repeated saves: the row is arranged unambiguously inside the viewport,
    // so the reveal must keep it at its arranged position.
    for (const comment of ['second comment', 'visible comment']) {
      const saveBaseline = await scroller.getAttribute(
        'data-selection-reveal-settled',
      );
      await attributionDetails.attributionForm.comment.fill(comment);
      await attributionDetails.saveButton.click();
      await confirmSavePopup.saveGloballyButton.click();
      await confirmSavePopup.assert.isHidden();
      await attributionDetails.assert.saveButtonIsDisabled();
      await waitForSaveRevealSettled(scroller, saveBaseline);
      // A comment-only save re-runs the reveal, which requests center
      // alignment; with the row fully visible the reveal must keep the
      // scroll position, so the row must stay at its arranged off-center
      // position.
      await assertRowKeepsArrangedPosition(
        scroller,
        attributionsPanel.packageCard.node(target),
        arrangedPosition,
      );
    }
  });

  test('reveals a save that moves the selected row beyond the loaded pages', async ({
    resourcesTree,
    attributionsPanel,
    attributionDetails,
    confirmSavePopup,
  }) => {
    const selected = manualPrecedingAttributions[0][1];
    const packageName = 'zzzz-saved-beyond-loaded-pages';
    await resourcesTree.goto(resourceNames.origin);
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.packageCard.click(selected);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.name.fill(packageName);
    await attributionDetails.saveButton.click();
    await confirmSavePopup.saveGloballyButton.click();
    await confirmSavePopup.assert.isHidden();
    await attributionsPanel.packageCard.assert.isInViewport({
      ...selected,
      packageName,
    });
    await attributionDetails.assert.saveButtonIsDisabled();
  });

  test('does not reveal a selected attribution after a batch flag change', async ({
    window,
    resourcesTree,
    attributionsPanel,
    attributionDetails,
    confirmSavePopup,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.scrollToBottomUntilVisible(target);
    await attributionsPanel.packageCard.click(target);
    await attributionsPanel.packageCard.checkbox(target).check();
    const comment = 'Saved before changing review status';
    await attributionDetails.attributionForm.comment.fill(comment);
    await attributionDetails.saveButton.click();
    await confirmSavePopup.assert.isVisible();
    await confirmSavePopup.saveGloballyButton.click();
    await confirmSavePopup.assert.isHidden();
    await attributionDetails.assert.saveButtonIsDisabled();
    await attributionsPanel.scrollToTop();
    await attributionsPanel.packageCard.assert.isNotInViewport(target);

    await window
      .getByRole('button', {
        name: text.packageLists.moreActions,
        exact: true,
      })
      .click();
    await window
      .getByRole('menuitem', { name: 'Mark as Needs Review by QA' })
      .click();

    await expect(
      attributionDetails.attributionForm.auditingLabels.needsReviewLabel,
    ).toBeVisible();
    await attributionsPanel.packageCard.assert.isNotInViewport(target);
    await attributionsPanel.assert.selectedAttributionIs(targetId);
  });

  test('keeps a saved selected attribution outside the viewport while loading another page', async ({
    resourcesTree,
    attributionsPanel,
    attributionDetails,
    confirmSavePopup,
  }) => {
    const [selectedId, selectedAttribution] = manualPrecedingAttributions[0];
    const comment = 'Saved before loading another page';

    await resourcesTree.goto(resourceNames.origin);
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.packageCard.click(selectedAttribution);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.comment.fill(comment);
    await attributionDetails.saveButton.click();
    await confirmSavePopup.assert.isVisible();
    await confirmSavePopup.saveGloballyButton.click();
    await confirmSavePopup.assert.isHidden();
    await attributionDetails.assert.saveButtonIsDisabled();

    await attributionsPanel.scrollToBottomUntilVisible(
      manualPrecedingAttributions[manualAttributionCount - 1][1],
    );
    await attributionsPanel.packageCard.assert.isNotInViewport(
      selectedAttribution,
    );
    await attributionsPanel.assert.selectedAttributionIs(selectedId);
  });

  test('preserves a manual attribution across linked destinations', async ({
    resourcesTree,
    linkedResourcesTree,
    attributionsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await attributionsPanel.sortButton.click();
    await attributionsPanel.sortings.name.click();
    await attributionsPanel.assert.selectedTabIs('onResource');
    await attributionsPanel.packageCard.assert.isFirstVisible(
      manualPrecedingAttributions[0][1],
    );
    await attributionsPanel.scrollToBottomUntilVisible(target);
    await attributionsPanel.packageCard.click(target);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);
    await linkedResourcesTree.assert.resourceAtPathIsVisible(
      faker.opossum.folderPath(resourceNames.destination),
    );
    await linkedResourcesTree.assert.resourceAtPathIsVisible(
      faker.opossum.folderPath(resourceNames.other),
    );
    await linkedResourcesTree.assert.totalCountIs(3);
    await linkedResourcesTree.ensureResourceExpanded(
      faker.opossum.folderPath(resourceNames.destination),
    );
    await linkedResourcesTree.assert.resourceAtPathIsVisible(
      directPaths.destination,
    );
    await linkedResourcesTree.ensureResourceExpanded(
      faker.opossum.folderPath(resourceNames.other),
    );
    await linkedResourcesTree.assert.resourceAtPathIsVisible(directPaths.other);

    await linkedResourcesTree.clickResource(resourceNames.destination);
    await linkedResourcesTree.assert.resourceAtPathIsSelected(
      faker.opossum.folderPath(resourceNames.destination),
    );
    await attributionsPanel.assert.selectedTabIs('onChildren');
    await attributionsPanel.packageCard.assert.isInViewport(target);
    await attributionsPanel.packageCard.assert.isNotInViewport(
      manualPrecedingAttributions[0][1],
    );
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);

    await linkedResourcesTree.clickResource(resourceNames.other);
    await attributionsPanel.assert.selectedTabIs('onChildren');
    await attributionsPanel.packageCard.assert.isInViewport(target);
    await attributionsPanel.assert.loadingIndicatorIsHidden();
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);
    await linkedResourcesTree.clickResource(resourceNames.destination);
    await linkedResourcesTree.assert.resourceAtPathIsSelected(
      faker.opossum.folderPath(resourceNames.destination),
    );
    await attributionsPanel.assert.selectedTabIs('onChildren');
    await attributionsPanel.packageCard.assert.isInViewport(target);
    await attributionsPanel.assert.loadingIndicatorIsHidden();
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);

    await attributionsPanel.scrollToTop();
    await attributionsPanel.packageCard.assert.isInViewport(
      manualPrecedingAttributions[0][1],
    );
    await attributionsPanel.packageCard.assert.isNotInViewport(target);

    await linkedResourcesTree.clickResourceAtPath(directPaths.destination);
    await linkedResourcesTree.assert.resourceAtPathIsSelected(
      directPaths.destination,
    );
    await attributionsPanel.assert.selectedTabIs('onResource');
    await attributionsPanel.scrollToBottomUntilVisible(target);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(target);
  });

  test('selects direct manual attribution on ordinary resource navigation', async ({
    resourcesTree,
    signalsPanel,
    attributionsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await signalsPanel.tabs.onResource.click();
    await signalsPanel.packageCard.click(manualGroupSignal);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(
      manualGroupSignal,
    );
    await resourcesTree.ensureResourceExpanded(
      faker.opossum.folderPath(resourceNames.destination),
    );
    await resourcesTree.clickResourceAtPath(directPaths.destination);
    await attributionsPanel.assert.selectedTabIs('onResource');
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(
      destinationManual,
    );
  });
});

test.describe('selected signal', () => {
  test.use({
    data: {
      inputData: faker.opossum.inputData({
        resources,
        externalAttributions: faker.opossum.rawAttributions({
          [signalId]: signal,
          [otherSignalId]: otherSignal,
          ...Object.fromEntries(precedingSignals),
        }),
        resourcesToAttributions: faker.opossum.resourcesToAttributions({
          [directPaths.origin]: [signalId, otherSignalId],
          [directPaths.child]: [signalId],
          [faker.opossum.folderPath(resourceNames.destination)]: [
            otherSignalId,
          ],
          [directPaths.destination]: [
            signalId,
            ...precedingSignals.map(([id]) => id),
          ],
          [directPaths.other]: [
            signalId,
            ...precedingSignals.map(([id]) => id),
          ],
        }),
      }),
    },
  });

  test('changes relation and loads an offscreen signal from a linked destination', async ({
    resourcesTree,
    linkedResourcesTree,
    signalsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await signalsPanel.sortButton.click();
    await signalsPanel.sortings.name.click();
    await signalsPanel.tabs.onResource.click();
    await signalsPanel.packageCard.click(signal);
    await linkedResourcesTree.assert.resourceAtPathIsVisible(
      directPaths.destination,
    );
    await linkedResourcesTree.assert.resourceAtPathIsVisible(directPaths.other);
    await linkedResourcesTree.assert.totalCountIs(4);

    await linkedResourcesTree.clickResource(resourceNames.destination);
    await linkedResourcesTree.assert.resourceAtPathIsSelected(
      faker.opossum.folderPath(resourceNames.destination),
    );
    await signalsPanel.assert.selectedTabIs('onChildren');
    await signalsPanel.packageCard.assert.isInViewport(signal);
    await signalsPanel.packageCard.assert.isNotInViewport(
      precedingSignals[0][1],
    );
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(signal);
    await attributionDetails.assert.linkButtonIsVisible();
    await attributionDetails.assert.linkButtonIsEnabled();
  });

  test('keeps a filtered selected signal linkable after linked navigation', async ({
    resourcesTree,
    linkedResourcesTree,
    signalsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await signalsPanel.tabs.onResource.click();
    await signalsPanel.packageCard.click(signal);
    await signalsPanel.searchField.fill('no matching signal');
    await signalsPanel.packageCard.assert.isHidden(signal);
    await signalsPanel.assert.loadingIndicatorIsHidden();
    await linkedResourcesTree.clickResource(resourceNames.destination);
    await attributionDetails.attributionForm.assert.matchesPackageInfo(signal);
    await attributionDetails.assert.linkButtonIsVisible();
    await attributionDetails.assert.linkButtonIsEnabled();
    await signalsPanel.searchField.clear();
    await signalsPanel.packageCard.assert.isVisible(signal);
    await signalsPanel.assert.selectedTabIs('onChildren');
    await attributionDetails.assert.linkButtonIsEnabled();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(signal);

    await signalsPanel.filterButton.click();
    await signalsPanel.filters.firstParty.click();
    await signalsPanel.closeFilterMenu();
    await signalsPanel.packageCard.assert.isHidden(signal);
    await attributionDetails.assert.linkButtonIsEnabled();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(signal);
    await signalsPanel.filterButton.click();
    await signalsPanel.filters.firstParty.click();
    await signalsPanel.closeFilterMenu();
    await signalsPanel.packageCard.assert.isVisible(signal);
  });

  test('reveals again on same-relation navigation and cached revisits', async ({
    resourcesTree,
    linkedResourcesTree,
    signalsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await signalsPanel.sortButton.click();
    await signalsPanel.sortings.name.click();
    await signalsPanel.tabs.onResource.click();
    await signalsPanel.packageCard.click(signal);

    for (const destination of [
      resourceNames.destination,
      resourceNames.other,
    ]) {
      await linkedResourcesTree.clickResource(destination);
      await linkedResourcesTree.assert.resourceAtPathIsSelected(
        destination === resourceNames.destination
          ? faker.opossum.folderPath(resourceNames.destination)
          : faker.opossum.folderPath(resourceNames.other),
      );
      await signalsPanel.assert.selectedTabIs('onChildren');
      await signalsPanel.packageCard.assert.isInViewport(signal);
      await attributionDetails.assert.loadingIndicatorIsHidden();
      await attributionDetails.attributionForm.assert.matchesPackageInfo(
        signal,
      );
      await signalsPanel.scrollToTop();
      await signalsPanel.packageCard.assert.isInViewport(
        precedingSignals[0][1],
      );
      await signalsPanel.packageCard.assert.isNotInViewport(signal);
    }

    for (const destination of [
      resourceNames.destination,
      resourceNames.other,
    ]) {
      await linkedResourcesTree.clickResource(destination);
      await signalsPanel.assert.selectedTabIs('onChildren');
      await signalsPanel.packageCard.assert.isInViewport(signal);
      await attributionDetails.assert.loadingIndicatorIsHidden();
      await attributionDetails.attributionForm.assert.matchesPackageInfo(
        signal,
      );
      await signalsPanel.scrollToTop();
      await signalsPanel.packageCard.assert.isInViewport(
        precedingSignals[0][1],
      );
      await signalsPanel.packageCard.assert.isNotInViewport(signal);
    }
  });

  test('preserves deliberate tab changes and resumes selected signal reveal on navigation', async ({
    resourcesTree,
    linkedResourcesTree,
    signalsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await signalsPanel.sortButton.click();
    await signalsPanel.sortings.name.click();
    await signalsPanel.tabs.onResource.click();
    await signalsPanel.packageCard.click(signal);
    await linkedResourcesTree.clickResource(resourceNames.destination);
    await signalsPanel.assert.selectedTabIs('onChildren');
    await signalsPanel.packageCard.assert.isInViewport(signal);

    await signalsPanel.tabs.onResource.click();
    await signalsPanel.assert.selectedTabIs('onResource');
    await signalsPanel.packageCard.assert.isVisible(otherSignal);
    await signalsPanel.assert.loadingIndicatorIsHidden();
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(signal);
    await linkedResourcesTree.clickResource(resourceNames.other);
    await signalsPanel.assert.selectedTabIs('onChildren');
    await signalsPanel.packageCard.assert.isInViewport(signal);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(signal);
  });

  test('recovers a parent-only signal after returning through the linked tree', async ({
    resourcesTree,
    linkedResourcesTree,
    signalsPanel,
    attributionDetails,
  }) => {
    await resourcesTree.goto(resourceNames.origin);
    await signalsPanel.sortButton.click();
    await signalsPanel.sortings.name.click();
    await signalsPanel.tabs.onResource.click();
    await signalsPanel.packageCard.click(otherSignal);
    await linkedResourcesTree.clickResource(resourceNames.child);

    await linkedResourcesTree.assert.resourceAtPathIsSelected(
      directPaths.child,
    );
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(
      otherSignal,
    );
    await signalsPanel.packageCard.assert.isHidden(otherSignal);
    await attributionDetails.assert.linkButtonIsHidden();

    await linkedResourcesTree.clickResource(resourceNames.origin);
    await linkedResourcesTree.assert.resourceAtPathIsSelected(
      faker.opossum.folderPath(resourceNames.origin),
    );
    await signalsPanel.assert.selectedTabIs('onResource');
    await signalsPanel.packageCard.assert.isInViewport(otherSignal);
    await attributionDetails.assert.loadingIndicatorIsHidden();
    await attributionDetails.attributionForm.assert.matchesPackageInfo(
      otherSignal,
    );
    await attributionDetails.assert.linkButtonIsVisible();
    await attributionDetails.assert.linkButtonIsEnabled();
  });
});

// Reads the row center's relative position within the scroller's visible
// area, where 0 is the top edge and 1 the bottom edge.
async function getRowCenterPosition(
  scroller: Locator,
  row: Locator,
): Promise<number> {
  const rowHandle = await row.elementHandle();
  return scroller.evaluate((scrollerElement, rowElement) => {
    if (!rowElement) {
      throw new Error('Row element not found');
    }
    const rowRect = rowElement.getBoundingClientRect();
    const scrollerRect = scrollerElement.getBoundingClientRect();
    return (
      ((rowRect.top + rowRect.bottom) / 2 - scrollerRect.top) /
      (scrollerRect.bottom - scrollerRect.top)
    );
  }, rowHandle);
}

// Performs an instant scroll so that the row's vertical center matches the
// given fraction of the scroller's visible height, keeping the row clearly
// away from the viewport edges where fractional pixel rounding could flip
// in/out decisions. Returns the row center's relative position after the
// scroll.
async function positionRowInViewport(
  scroller: Locator,
  row: Locator,
  rowPosition: number,
): Promise<number> {
  const rowHandle = await row.elementHandle();
  const { rowCenter, scrollerTop, scrollerHeight } = await scroller.evaluate(
    (scrollerElement, rowElement) => {
      if (!rowElement) {
        throw new Error('Row element not found');
      }
      const rowRect = rowElement.getBoundingClientRect();
      const scrollerRect = scrollerElement.getBoundingClientRect();
      return {
        rowCenter: (rowRect.top + rowRect.bottom) / 2,
        scrollerTop: scrollerRect.top,
        scrollerHeight: scrollerRect.bottom - scrollerRect.top,
      };
    },
    rowHandle,
  );
  await scroller.evaluate(
    (scrollerElement, scrollDelta) => {
      scrollerElement.scrollBy({ top: scrollDelta, behavior: 'instant' });
    },
    rowCenter - (scrollerTop + rowPosition * scrollerHeight),
  );
  return getRowCenterPosition(scroller, row);
}

// Resolves once the save's reveal has fully settled: the app stamps the
// scroller with the reveal key when Virtuoso invokes the reveal's done
// callback, which happens only after the reveal scroll — including
// Virtuoso's internal retries after list refreshes — has finished.
async function waitForSaveRevealSettled(
  scroller: Locator,
  previousRevision: string | null,
): Promise<void> {
  await expect
    .poll(async () => {
      const revision = await scroller.getAttribute(
        'data-selection-reveal-settled',
      );
      return revision !== null && revision !== previousRevision
        ? revision
        : null;
    })
    .not.toBeNull();
}

// Fails unless the row's vertical center rests at the arranged relative
// position. Only called after the save's reveal has settled, so the first
// sample is final.
async function assertRowKeepsArrangedPosition(
  scroller: Locator,
  row: Locator,
  arrangedPosition: number,
): Promise<void> {
  await expect
    .poll(async () => {
      const rowPosition = await getRowCenterPosition(scroller, row);
      return Math.abs(rowPosition - arrangedPosition) <= rowPositionTolerance;
    })
    .toBe(true);
}
