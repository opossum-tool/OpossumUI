// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Locator } from '@playwright/test';
import { compact } from 'lodash-es';

import type { RawPackageInfo } from '../../shared/shared-types';
import { text } from '../../shared/text';

export class PackageCard {
  private readonly context: Locator;

  constructor(context: Locator) {
    this.context = context;
  }

  private getCardLabel({
    packageName,
    packageVersion,
    firstParty,
  }: RawPackageInfo): string {
    return firstParty
      ? text.packageLists.firstParty
      : compact([packageName, packageVersion]).join(', ');
  }

  public node(packageInfo: RawPackageInfo): Locator {
    return this.context.getByLabel(
      `package card ${this.getCardLabel(packageInfo)}`,
    );
  }

  private label(packageInfo: RawPackageInfo): Locator {
    return this.node(packageInfo).getByText(this.getCardLabel(packageInfo), {
      exact: true,
    });
  }

  public checkbox(packageInfo: RawPackageInfo): Locator {
    return this.node(packageInfo).getByRole('checkbox');
  }

  public preferredIcon(packageInfo: RawPackageInfo): Locator {
    return this.node(packageInfo).getByLabel('Preferred icon', { exact: true });
  }

  public wasPreferredIcon(packageInfo: RawPackageInfo): Locator {
    return this.node(packageInfo).getByLabel('Was Preferred icon', {
      exact: true,
    });
  }

  public modifiedPreferredIcon(packageInfo: RawPackageInfo): Locator {
    return this.node(packageInfo).getByLabel('Modified preferred icon', {
      exact: true,
    });
  }

  public assert = {
    isVisible: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).toBeVisible();
    },
    isInViewport: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).toBeInViewport();
    },
    isFullyInViewport: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).toBeInViewport({ ratio: 1 });
    },
    isNotInViewport: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).not.toBeInViewport();
    },
    isEditable: async (packageInfo: RawPackageInfo): Promise<void> => {
      const card = this.node(packageInfo);
      await expect(card).toBeVisible();
      await expect(card.getByTestId('readonly-indicator')).toBeHidden();
    },
    isHidden: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).toBeHidden();
    },
    isReadonly: async (packageInfo: RawPackageInfo): Promise<void> => {
      const card = this.node(packageInfo);
      await expect(card).toBeVisible();
      await expect(card.getByTestId('readonly-indicator')).toBeVisible();
    },
    preferredIconIsVisible: async (
      packageInfo: RawPackageInfo,
    ): Promise<void> => {
      await expect(this.preferredIcon(packageInfo)).toBeVisible();
    },
    preferredIconIsHidden: async (
      packageInfo: RawPackageInfo,
    ): Promise<void> => {
      await expect(this.preferredIcon(packageInfo)).toBeHidden();
    },
    wasPreferredIconIsVisible: async (
      packageInfo: RawPackageInfo,
    ): Promise<void> => {
      await expect(this.wasPreferredIcon(packageInfo)).toBeVisible();
    },
    wasPreferredIconIsHidden: async (
      packageInfo: RawPackageInfo,
    ): Promise<void> => {
      await expect(this.wasPreferredIcon(packageInfo)).toBeHidden();
    },
    modifiedPreferredIconIsVisible: async (
      packageInfo: RawPackageInfo,
    ): Promise<void> => {
      await expect(this.modifiedPreferredIcon(packageInfo)).toBeVisible();
    },
    modifiedPreferredIconIsHidden: async (
      packageInfo: RawPackageInfo,
    ): Promise<void> => {
      await expect(this.modifiedPreferredIcon(packageInfo)).toBeHidden();
    },
    checkboxIsChecked: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.checkbox(packageInfo)).toBeChecked();
    },
    checkboxIsUnchecked: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.checkbox(packageInfo)).not.toBeChecked();
    },
    isFirstVisible: async (packageInfo: RawPackageInfo): Promise<void> => {
      const firstCard = this.context
        .locator('[aria-label^="package card "]')
        .first();
      await expect(firstCard).toHaveAttribute(
        'aria-label',
        `package card ${this.getCardLabel(packageInfo)}`,
      );
    },
    isNotFirstVisible: async (packageInfo: RawPackageInfo): Promise<void> => {
      const firstCard = this.context
        .locator('[aria-label^="package card "]')
        .first();
      await expect(firstCard).not.toHaveAttribute(
        'aria-label',
        `package card ${this.getCardLabel(packageInfo)}`,
      );
    },
    isPickerSource: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).toHaveAttribute(
        'data-picker-source',
        'true',
      );
    },
    isNotPickerSource: async (packageInfo: RawPackageInfo): Promise<void> => {
      await expect(this.node(packageInfo)).not.toHaveAttribute(
        'data-picker-source',
        'true',
      );
    },
    signalAboveSecondSignal: async (
      signal1: RawPackageInfo,
      signal2: RawPackageInfo,
    ): Promise<void> => {
      await expect
        .poll(async () => {
          const boundingBox1 = await this.node(signal1).boundingBox();
          const boundingBox2 = await this.node(signal2).boundingBox();

          return (
            boundingBox1 !== null &&
            boundingBox2 !== null &&
            boundingBox1.y < boundingBox2.y
          );
        })
        .toBe(true);
    },
  };

  async click(packageInfo: RawPackageInfo): Promise<void> {
    await this.label(packageInfo).click();
  }
}
