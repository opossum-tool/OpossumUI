// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';

import { faker, test } from '../utils';

const metadata = faker.opossum.metadata();
const [resourceName1, resourceName2, resourceName3, resourceName4] =
  faker.opossum.resourceNames({ count: 4 });
const [attributionId1, packageInfo1] = faker.opossum.rawAttribution({
  packageName: 'a',
  classification: 0,
  criticality: 'medium',
});
const [attributionId2, packageInfo2] = faker.opossum.rawAttribution({
  packageName: 'b',
  classification: 1,
  criticality: 'high',
});
const [manualAttributionId, manualPackageInfo] = faker.opossum.rawAttribution();

test.use({
  data: {
    inputData: faker.opossum.inputData({
      metadata,
      resources: faker.opossum.resources({
        [resourceName1]: {
          [resourceName2]: {
            [resourceName3]: 1,
          },
        },
        [resourceName4]: 1,
      }),
      externalAttributions: faker.opossum.rawAttributions({
        [attributionId1]: packageInfo1,
        [attributionId2]: packageInfo2,
      }),
      resourcesToAttributions: faker.opossum.resourcesToAttributions({
        [faker.opossum.filePath(resourceName1, resourceName2, resourceName3)]: [
          attributionId1,
          attributionId2,
        ],
      }),
    }),
    outputData: faker.opossum.outputData({
      manualAttributions: faker.opossum.rawAttributions({
        [manualAttributionId]: manualPackageInfo,
      }),
      resourcesToAttributions: faker.opossum.resourcesToAttributions({
        [faker.opossum.filePath(resourceName4)]: [manualAttributionId],
      }),
    }),
  },
});

async function menuRowIndex(window: Page, optionId: string): Promise<number> {
  const items = window.getByRole('menuitem');
  const count = await items.count();
  for (let index = 0; index < count; index++) {
    if ((await items.nth(index).getAttribute('data-option-id')) === optionId) {
      return index;
    }
  }
  return -1;
}

async function focusedRowId(window: Page): Promise<string | null> {
  return window.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) {
      return null;
    }
    return (
      element.closest('[role="menuitem"]')?.getAttribute('data-option-id') ??
      null
    );
  });
}

async function navigateToRow(window: Page, optionId: string): Promise<void> {
  const currentId = await focusedRowId(window);
  const from = currentId ? await menuRowIndex(window, currentId) : -1;
  const to = await menuRowIndex(window, optionId);
  const steps = to - from;
  for (let step = 0; step < Math.abs(steps); step++) {
    await window.keyboard.press(steps > 0 ? 'ArrowDown' : 'ArrowUp');
  }
  await expect(
    window.locator(`[role="menuitem"][data-option-id="${optionId}"]`),
  ).toBeFocused();
}

test('opens value filter suggestions with Enter also after toggling another filter', async ({
  window,
}) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const classificationCombobox = window.getByRole('combobox', {
    name: 'classification',
  });

  await attributionsFilterButton.click();
  const menu = window.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(window.getByRole('menuitem').first()).toBeFocused();

  await navigateToRow(window, 'classification');
  await window.keyboard.press('Enter');
  await expect(classificationCombobox).toBeFocused();
  await expect(classificationCombobox).toHaveAttribute('aria-expanded', 'true');
  await expect(window.getByRole('listbox')).toBeVisible();

  await window.keyboard.press('Escape');
  await expect(classificationCombobox).toBeFocused();
  await expect(classificationCombobox).toHaveAttribute(
    'aria-expanded',
    'false',
  );

  await navigateToRow(window, 'aiDeferred');
  await window.keyboard.press('Enter');
  await expect(
    window.locator('[role="menuitem"][data-option-id="aiDeferred"]'),
  ).toBeFocused();

  await navigateToRow(window, 'classification');
  await window.keyboard.press('Enter');
  await expect(classificationCombobox).toBeFocused();
  await expect(classificationCombobox).toHaveAttribute('aria-expanded', 'true');
  await expect(window.getByRole('listbox')).toBeVisible();
});

test('opens value filter suggestions with Enter after toggling another filter with the mouse', async ({
  window,
}) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const classificationCombobox = window.getByRole('combobox', {
    name: 'classification',
  });

  await attributionsFilterButton.click();
  await expect(window.getByRole('menu')).toBeVisible();

  await window
    .locator('[role="menuitem"][data-option-id="aiDeferred"]')
    .click();

  await navigateToRow(window, 'classification');
  await window.keyboard.press('Enter');
  await expect(classificationCombobox).toBeFocused();
  await expect(classificationCombobox).toHaveAttribute('aria-expanded', 'true');
  await expect(window.getByRole('listbox')).toBeVisible();
});

test('opens suggestions for another filter after selecting a value first', async ({
  window,
}) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const classificationCombobox = window.getByRole('combobox', {
    name: 'classification',
  });
  const criticalityCombobox = window.getByRole('combobox', {
    name: 'criticality',
  });

  await attributionsFilterButton.click();
  await expect(window.getByRole('menu')).toBeVisible();

  await navigateToRow(window, 'criticality');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).toBeFocused();
  await expect(criticalityCombobox).toHaveAttribute('aria-expanded', 'true');
  await window.keyboard.press('ArrowDown');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).not.toHaveValue('');

  await navigateToRow(window, 'classification');
  await window.keyboard.press('Enter');
  await expect(classificationCombobox).toBeFocused();
  await expect(classificationCombobox).toHaveAttribute('aria-expanded', 'true');
  await expect(window.getByRole('listbox')).toBeVisible();
});

test('opens suggestions for another filter after selecting a value and toggling a filter', async ({
  window,
}) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const classificationCombobox = window.getByRole('combobox', {
    name: 'classification',
  });
  const criticalityCombobox = window.getByRole('combobox', {
    name: 'criticality',
  });

  await attributionsFilterButton.click();
  await expect(window.getByRole('menu')).toBeVisible();

  await navigateToRow(window, 'criticality');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).toBeFocused();
  await expect(criticalityCombobox).toHaveAttribute('aria-expanded', 'true');
  await window.keyboard.press('ArrowDown');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).not.toHaveValue('');

  await window
    .locator('[role="menuitem"][data-option-id="aiDeferred"]')
    .click();

  await navigateToRow(window, 'classification');
  await window.keyboard.press('Enter');
  await expect(classificationCombobox).toBeFocused();
  await expect(classificationCombobox).toHaveAttribute('aria-expanded', 'true');
  await expect(window.getByRole('listbox')).toBeVisible();
});

test('closes the menu with a single Escape after selecting a value', async ({
  window,
}) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const criticalityCombobox = window.getByRole('combobox', {
    name: 'criticality',
  });

  await attributionsFilterButton.click();
  await expect(window.getByRole('menu')).toBeVisible();

  await navigateToRow(window, 'criticality');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).toBeFocused();
  await expect(criticalityCombobox).toHaveAttribute('aria-expanded', 'true');
  await window.keyboard.press('ArrowDown');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).not.toHaveValue('');

  await window.keyboard.press('Escape');
  await expect(window.getByRole('menu')).toBeHidden();
});

test('clears a selected value with Backspace and keeps the menu open', async ({
  window,
}) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const criticalityCombobox = window.getByRole('combobox', {
    name: 'criticality',
  });

  await attributionsFilterButton.click();
  await expect(window.getByRole('menu')).toBeVisible();

  await navigateToRow(window, 'criticality');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).toHaveAttribute('aria-expanded', 'true');
  await window.keyboard.press('ArrowDown');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).not.toHaveValue('');

  await window.keyboard.press('Backspace');
  await expect(criticalityCombobox).toHaveValue('');
  await expect(window.getByRole('menu')).toBeVisible();
});

test('clears a selected value with the clear button', async ({ window }) => {
  const attributionsFilterButton = window
    .getByTestId('attributions-panel')
    .getByRole('button', { name: 'filter button' });
  const criticalityCombobox = window.getByRole('combobox', {
    name: 'criticality',
  });

  await attributionsFilterButton.click();
  await expect(window.getByRole('menu')).toBeVisible();

  await navigateToRow(window, 'criticality');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).toHaveAttribute('aria-expanded', 'true');
  await window.keyboard.press('ArrowDown');
  await window.keyboard.press('Enter');
  await expect(criticalityCombobox).not.toHaveValue('');

  await window.getByRole('button', { name: 'clear button' }).click();
  await expect(criticalityCombobox).toHaveValue('');
});
