// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { type ElectronApplication, expect, type Page } from '@playwright/test';
import {
  clickMenuItemById,
  getMenuItemAttribute,
  getMenuItemById,
} from 'electron-playwright-helpers';

import { menuItemIds } from '../../ElectronBackend/main/menu/menuItemIds';
import { stubOpenDialogSync } from '../utils/dialog';
import {
  assertNoFinishedProcessPopup,
  dismissFinishedProcessPopup,
} from '../utils/process-popup';
import { ResourcesTree } from './ResourcesTree';

const initiallyDisabledMenuItems = [
  menuItemIds.projectStatistics,
  menuItemIds.projectMetadata,
  menuItemIds.saveFile,
  menuItemIds.selectAll,
  menuItemIds.searchAttributions,
  menuItemIds.searchSignals,
  menuItemIds.searchLinkedResources,
  menuItemIds.searchResources,
  menuItemIds.splitOpossumFile,
  menuItemIds.export,
  menuItemIds.exportFollowUp,
  menuItemIds.exportCompactBom,
  menuItemIds.exportDetailedBom,
  menuItemIds.exportSpdxYaml,
  menuItemIds.exportSpdxJson,
];

const projectCommandsWithoutFilePrerequisites = [
  menuItemIds.openFile,
  menuItemIds.import,
  menuItemIds.importLegacyOpossumFile,
  menuItemIds.importScanCodeFile,
  menuItemIds.importOwaspDependencyCheckFile,
  menuItemIds.mergeOpossumFiles,
  menuItemIds.setBaseUrl,
];

const projectCommandsWithFilePrerequisites = [
  menuItemIds.openRecent,
  menuItemIds.splitOpossumFile,
  menuItemIds.forceUnlock,
  menuItemIds.saveFile,
  menuItemIds.export,
  menuItemIds.exportFollowUp,
  menuItemIds.exportCompactBom,
  menuItemIds.exportDetailedBom,
  menuItemIds.exportSpdxYaml,
  menuItemIds.exportSpdxJson,
  menuItemIds.projectStatistics,
];

const allProjectCommandMenuItems = [
  ...projectCommandsWithoutFilePrerequisites,
  ...projectCommandsWithFilePrerequisites,
];

const referenceAvailableMenuItems = [
  menuItemIds.helpWhatsNew,
  menuItemIds.projectMetadata,
];

const modalFocusSensitiveMenuItems = [
  menuItemIds.undo,
  menuItemIds.redo,
  menuItemIds.searchAttributions,
  menuItemIds.searchSignals,
  menuItemIds.searchResources,
  menuItemIds.searchLinkedResources,
];

export class MenuBar {
  private readonly window: Page & { app: ElectronApplication };
  private readonly resourcesTree: ResourcesTree;

  constructor(window: Page & { app: ElectronApplication }) {
    this.window = window;
    this.resourcesTree = new ResourcesTree(window);
  }

  private async clickEnabledMenuItem(menuItemId: string): Promise<void> {
    await expect
      .poll(
        () => getMenuItemAttribute(this.window.app, menuItemId, 'enabled'),
        { message: `Expected menu item ${menuItemId} to be enabled` },
      )
      .toBe(true);
    await clickMenuItemById(this.window.app, menuItemId);
  }

  private async assertMenuItemEnabledState(
    menuItemId: string,
    enabled: boolean,
  ) {
    await expect
      .poll(
        () => getMenuItemAttribute(this.window.app, menuItemId, 'enabled'),
        {
          message: `Expected menu item ${menuItemId} to be ${enabled ? 'enabled' : 'disabled'}`,
        },
      )
      .toBe(enabled);
  }

  private async assertMenuItemsEnabledState(
    menuItemIds: Array<string>,
    enabled: boolean,
  ) {
    for (const menuItemId of menuItemIds) {
      await this.assertMenuItemEnabledState(menuItemId, enabled);
    }
  }

  public assert = {
    hasTitle: async (title: string): Promise<void> => {
      expect(await this.window.title()).toBe(title);
    },
    openRecentIsEnabled: async (): Promise<void> => {
      await this.assertMenuItemEnabledState(menuItemIds.openRecent, true);
    },
    openRecentIsDisabled: async (): Promise<void> => {
      await this.assertMenuItemEnabledState(menuItemIds.openRecent, false);
    },
    forceUnlockIsEnabled: async (): Promise<void> => {
      await this.assertMenuItemEnabledState(menuItemIds.forceUnlock, true);
    },
    forceUnlockIsDisabled: async (): Promise<void> => {
      await this.assertMenuItemEnabledState(menuItemIds.forceUnlock, false);
    },
    checkForUpdatesIsEnabled: async (): Promise<void> => {
      await this.assertMenuItemEnabledState(
        menuItemIds.helpCheckForUpdates,
        true,
      );
    },
    initiallyDisabledEntriesAreEnabled: async (): Promise<void> => {
      await this.assertMenuItemsEnabledState(initiallyDisabledMenuItems, true);

      await this.assertMenuItemsEnabledState(
        [
          menuItemIds.importLegacyOpossumFile,
          menuItemIds.importScanCodeFile,
          menuItemIds.importOwaspDependencyCheckFile,
        ],
        true,
      );
    },
    initiallyDisabledEntriesAreDisabled: async (): Promise<void> => {
      await this.assertMenuItemsEnabledState(initiallyDisabledMenuItems, false);
    },
    projectCommandsAreEnabled: async (
      isSplitProject = false,
    ): Promise<void> => {
      await this.assertMenuItemsEnabledState(
        allProjectCommandMenuItems.filter(
          (menuItemId) => menuItemId !== menuItemIds.forceUnlock,
        ),
        true,
      );
      await this.assertMenuItemEnabledState(
        menuItemIds.forceUnlock,
        isSplitProject,
      );
    },
    projectCommandsAreDisabled: async (): Promise<void> => {
      await this.assertMenuItemsEnabledState(allProjectCommandMenuItems, false);
    },
    referenceAvailableEntriesAreEnabled: async (): Promise<void> => {
      await this.assertMenuItemsEnabledState(referenceAvailableMenuItems, true);
    },
    modalFocusSensitiveEntriesAreDisabled: async (): Promise<void> => {
      await this.assertMenuItemsEnabledState(
        modalFocusSensitiveMenuItems,
        false,
      );
    },

    hasRecentlyOpenedProject: async (filePath: string): Promise<void> => {
      const menuItem = await getMenuItemById(this.window.app, filePath);
      expect(menuItem).toBeDefined();
    },
  };

  async openProjectMetadata(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.projectMetadata);
  }

  async openFile(filePath?: string): Promise<void> {
    if (filePath) {
      await stubOpenDialogSync(this.window.app, [filePath]);
    }
    await this.clickEnabledMenuItem(menuItemIds.openFile);
  }

  async openFileAndWaitForLoad(
    filePath: string,
    timeout = 30000,
    { warningsExpected = false }: { warningsExpected?: boolean } = {},
  ): Promise<void> {
    const previousResourcesTree = await this.resourcesTree.getElementHandle();

    await this.openFile(filePath);

    await previousResourcesTree?.waitForElementState('hidden', {
      timeout,
    });
    await this.resourcesTree.assert.isVisible(timeout);
    // A file loaded with warnings keeps the finished popup open, which
    // would block the tests behind its modal backdrop.
    if (warningsExpected) {
      await dismissFinishedProcessPopup(this.window);
    } else {
      await assertNoFinishedProcessPopup(this.window);
    }
  }

  async createSplit(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.splitOpossumFile);
  }

  async openProjectStatistics(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.projectStatistics);
  }

  async openOpossumUiNotices(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.aboutOpossumUiNotices);
  }

  async openChromiumNotices(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.aboutChromiumNotices);
  }

  async importLegacyOpossumFile(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.importLegacyOpossumFile);
  }

  async importScanCodeFile(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.importScanCodeFile);
  }

  async importOwaspDependencyScanFile(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.importOwaspDependencyCheckFile);
  }

  async mergeSplitFilesIntoCurrentFile(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.mergeOpossumFiles);
  }

  async mergeSplitOpossumFiles(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.mergeOpossumFiles);
  }

  async exportFollowUp(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.exportFollowUp);
  }

  async exportCompactBom(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.exportCompactBom);
  }

  async exportDetailedBom(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.exportDetailedBom);
  }

  async exportSpdxYaml(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.exportSpdxYaml);
  }

  async exportSpdxJson(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.exportSpdxJson);
  }

  async toggleQaMode(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.qaMode);
  }

  async checkForUpdates(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.helpCheckForUpdates);
  }

  async showWhatsNew(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.helpWhatsNew);
  }

  async toggleAutomaticUpdateChecks(): Promise<void> {
    const previousIcon = await this.getMenuItemIconReference(
      menuItemIds.helpAutomaticallyCheckForUpdates,
    );
    await this.clickEnabledMenuItem(
      menuItemIds.helpAutomaticallyCheckForUpdates,
    );
    await expect
      .poll(() =>
        this.getMenuItemIconReference(
          menuItemIds.helpAutomaticallyCheckForUpdates,
        ),
      )
      .not.toBe(previousIcon);
  }

  /** Clicks a menu item even if it is currently disabled, e.g. to test click handler guards. */
  async forceClickMenuItem(menuItemId: string): Promise<void> {
    await clickMenuItemById(this.window.app, menuItemId);
  }

  /** Returns a reference identifying the menu item's icon, e.g. to distinguish check states. */
  async getMenuItemIconReference(menuItemId: string): Promise<string> {
    const item = await getMenuItemById(this.window.app, menuItemId);
    const icon = item.icon;
    if (typeof icon === 'string') {
      return icon;
    }
    if (icon && 'dataURL' in icon) {
      return icon.dataURL;
    }
    throw new Error(`Menu item ${menuItemId} has no icon`);
  }

  async toggleShowClassification(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.showClassifications);
  }

  async toggleShowCriticality(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.showCriticality);
  }

  async searchAttributions(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.searchAttributions);
  }

  async searchSignals(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.searchSignals);
  }

  async searchResources(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.searchResources);
  }

  async searchLinkedResources(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.searchLinkedResources);
  }

  async saveChanges(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.saveFile);
  }

  async forceUnlock(): Promise<void> {
    await this.clickEnabledMenuItem(menuItemIds.forceUnlock);
  }
}
