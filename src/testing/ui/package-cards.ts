// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

import {
  getCardLabels,
  type PackageInfoForLabels,
} from '../../Frontend/util/get-card-labels';
import { expectAiStatusIcons } from './attribution-column';
import {
  expectNoReadonlyIndicator,
  expectReadonlyIndicatorShown,
  getPanel,
  type PanelTestId,
  SETTLED_TIMEOUT,
} from './common';

function cardLabel(packageInfo: PackageInfoForLabels): string {
  // Production PackageCard builds `package card ${labels[0]}` from
  // getCardLabels(); reusing it keeps the helper in sync for packageInfo
  // without a packageName (URL/license/copyright fallback).
  return getCardLabels(packageInfo)[0] ?? '';
}

function cardLabelText(packageInfo: PackageInfoForLabels): string {
  return `package card ${cardLabel(packageInfo)}`;
}

function getPackageCard(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): HTMLElement {
  return within(getPanel(panelTestId)).getByLabelText(
    cardLabelText(packageInfo),
  );
}

function queryPackageCard(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): HTMLElement | null {
  return within(getPanel(panelTestId)).queryByLabelText(
    cardLabelText(packageInfo),
  );
}

export async function getPackageCardCheckbox(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): Promise<HTMLElement> {
  const card = await getPackageCardAfterItAppears(panelTestId, packageInfo);
  return within(card).getByRole('checkbox');
}

export async function expectPackageCards(
  panelTestId: PanelTestId,
  visible: Array<PackageInfoForLabels>,
  hidden: Array<PackageInfoForLabels> = [],
): Promise<void> {
  for (const packageInfo of visible) {
    await waitFor(() => {
      expect(getPackageCard(panelTestId, packageInfo)).toBeVisible();
    }, SETTLED_TIMEOUT);
  }
  for (const packageInfo of hidden) {
    // Retried like Playwright's auto-waiting toBeHidden(): the card may still
    // be rendered while the panel refetches after a mutation or filter change,
    // so absence can only be observed on the card list itself. A card that
    // never disappears fails after SETTLED_TIMEOUT.
    await waitFor(() => {
      expectCardAbsentOrHidden(panelTestId, packageInfo);
    }, SETTLED_TIMEOUT);
  }
}

/** Asserts the order of rendered cards, not unloaded or virtualized-away rows. */
export async function expectPackageCardOrder(
  panelTestId: PanelTestId,
  expected: ReadonlyArray<PackageInfoForLabels>,
): Promise<void> {
  await waitFor(() => {
    const cards = within(getPanel(panelTestId)).queryAllByLabelText(
      /^package card /,
    );
    expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual(
      expected.map(cardLabelText),
    );
  }, SETTLED_TIMEOUT);
}

function expectCardAbsentOrHidden(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): void {
  const card = queryPackageCard(panelTestId, packageInfo);
  if (card) {
    expect(card).not.toBeVisible();
  }
}

export async function expectPackageCardPickerSource(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
  isPickerSource: boolean,
): Promise<void> {
  await waitFor(() => {
    const card = getPackageCard(panelTestId, packageInfo);
    if (isPickerSource) {
      expect(card).toHaveAttribute('data-picker-source', 'true');
    } else {
      expect(card.getAttribute('data-picker-source')).not.toBe('true');
    }
  }, SETTLED_TIMEOUT);
}

async function getPackageCardAfterItAppears(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): Promise<HTMLElement> {
  // Playwright auto-waits for the card to attach after mounting; mirror that
  // here since callers click cards right after renderApp.
  return waitFor(() => {
    const card = getPackageCard(panelTestId, packageInfo);
    expect(card).toBeVisible();
    return card;
  }, SETTLED_TIMEOUT);
}

export async function clickPackageCard(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): Promise<void> {
  const card = await getPackageCardAfterItAppears(panelTestId, packageInfo);
  await userEvent.click(
    within(card).getByText(cardLabel(packageInfo), { exact: true }),
  );
}

async function getPackageCardByLabelAfterItAppears(
  panelTestId: PanelTestId,
  label: string,
): Promise<HTMLElement> {
  return waitFor(() => {
    const card = within(getPanel(panelTestId)).getByLabelText(
      `package card ${label}`,
    );
    expect(card).toBeVisible();
    return card;
  }, SETTLED_TIMEOUT);
}

export async function clickPackageCardByLabel(
  panelTestId: PanelTestId,
  label: string,
): Promise<void> {
  const card = await getPackageCardByLabelAfterItAppears(panelTestId, label);
  await userEvent.click(within(card).getByText(label, { exact: true }));
}

export async function expectPackageCardAiIcons(
  panelTestId: PanelTestId,
  label: string,
  icons: Array<string>,
): Promise<void> {
  const card = await waitFor(
    () => within(getPanel(panelTestId)).getByLabelText(`package card ${label}`),
    SETTLED_TIMEOUT,
  );
  await expectAiStatusIcons(icons, card);
}

export async function expectPackageCardPreferredStatus(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
  status: 'previously preferred' | 'modified previously preferred',
): Promise<void> {
  const isModified = status === 'modified previously preferred';
  const visibleIcon = isModified
    ? 'Modified preferred icon'
    : 'Was Preferred icon';
  const hiddenIcon = isModified
    ? 'Was Preferred icon'
    : 'Modified preferred icon';

  await waitFor(() => {
    const card = within(getPackageCard(panelTestId, packageInfo));
    expect(card.getByLabelText(visibleIcon)).toBeVisible();
    expect(card.queryByLabelText(hiddenIcon)).not.toBeInTheDocument();
  }, SETTLED_TIMEOUT);
}

export async function clickPackageCardCheckbox(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
): Promise<void> {
  const card = await getPackageCardAfterItAppears(panelTestId, packageInfo);
  await userEvent.click(within(card).getByRole('checkbox'));
}

export async function expectPackageCardCheckbox(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
  checked: boolean,
): Promise<void> {
  await waitFor(() => {
    const checkbox = within(getPackageCard(panelTestId, packageInfo)).getByRole(
      'checkbox',
    );
    if (checked) {
      expect(checkbox).toBeChecked();
    } else {
      expect(checkbox).not.toBeChecked();
    }
  }, SETTLED_TIMEOUT);
}

export async function clickSelectAllCheckbox(
  panelTestId: PanelTestId,
): Promise<void> {
  await userEvent.click(getSelectAllCheckbox(panelTestId));
}

function getSelectAllCheckbox(panelTestId: PanelTestId): HTMLElement {
  return within(getPanel(panelTestId)).getByRole('checkbox', {
    name: /select all/i,
  });
}

export interface SelectAllCheckboxExpectations {
  enabled?: boolean;
  checked?: boolean;
  indeterminate?: boolean;
}

export async function expectSelectAllCheckbox(
  panelTestId: PanelTestId,
  { enabled, checked, indeterminate }: SelectAllCheckboxExpectations,
): Promise<void> {
  await waitFor(() => {
    const checkbox = getSelectAllCheckbox(panelTestId);
    if (enabled !== undefined) {
      if (enabled) {
        expect(checkbox).toBeEnabled();
      } else {
        expect(checkbox).toBeDisabled();
      }
    }
    if (checked !== undefined) {
      if (checked) {
        expect(checkbox).toBeChecked();
      } else {
        expect(checkbox).not.toBeChecked();
      }
    }
    if (indeterminate !== undefined) {
      if (indeterminate) {
        expect(checkbox).toBePartiallyChecked();
      } else {
        expect(checkbox).not.toBePartiallyChecked();
      }
    }
  }, SETTLED_TIMEOUT);
}

export async function expectPackageCardPartition(
  panelTestId: PanelTestId,
  packageInfo: PackageInfoForLabels,
  readonly: boolean,
): Promise<void> {
  await waitFor(() => {
    const card = getPackageCard(panelTestId, packageInfo);
    expect(card).toBeVisible();
    if (readonly) {
      expectReadonlyIndicatorShown(card);
    } else {
      expectNoReadonlyIndicator(card);
    }
  }, SETTLED_TIMEOUT);
}
