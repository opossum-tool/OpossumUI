// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';

import { text } from '../../shared/text';

const FINISHED_POPUP_TIMEOUT_MS = 2000;

function getFinishedPopup(window: Page) {
  return window.getByRole('dialog', {
    name: new RegExp(
      `^(${text.processPopup.finishedWithErrorsTitle}|${text.processPopup.finishedWithWarningsTitle})$`,
    ),
  });
}

function getProgressPopup(window: Page) {
  return window.getByRole('dialog', { name: text.processPopup.title });
}

/**
 * Waits for the finished popup that stays open after processing with
 * warnings or errors and dismisses it. Only call this when the loaded file
 * is known to produce warnings; a missing popup fails the test.
 */
export async function dismissFinishedProcessPopup(window: Page): Promise<void> {
  const popup = getFinishedPopup(window);
  await expect(popup).toBeVisible({
    timeout: FINISHED_POPUP_TIMEOUT_MS,
  });
  await window.getByTestId('close-progress-dialog-button').click();
  await expect(popup).toBeHidden();
}

/**
 * Asserts that processing finished without warnings or errors. Waits for
 * the progress popup to close first, otherwise an unexpected finished popup
 * could still be about to appear, and then fails when it is open.
 */
export async function assertNoFinishedProcessPopup(
  window: Page,
): Promise<void> {
  await expect(getProgressPopup(window)).toBeHidden({
    timeout: FINISHED_POPUP_TIMEOUT_MS,
  });
  await expect(getFinishedPopup(window)).toBeHidden({
    timeout: FINISHED_POPUP_TIMEOUT_MS,
  });
}
