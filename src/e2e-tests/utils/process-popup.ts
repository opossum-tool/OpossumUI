// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';

import { text } from '../../shared/text';

const FINISHED_POPUP_TIMEOUT_MS = 2000;
const EXIT_TRANSITION_SETTLE_MS = 400;

/**
 * When processing finishes with warnings or errors, the progress popup stays
 * open until the user dismisses it. Waits briefly for that popup and closes
 * it. Returns without waiting when it is already gone because there were no
 * warnings or errors.
 */
export async function dismissFinishedProcessPopupIfPresent(
  window: Page,
): Promise<void> {
  const popup = window.getByRole('dialog', {
    name: text.processPopup.finishedTitle,
  });
  try {
    await popup.waitFor({
      state: 'visible',
      timeout: FINISHED_POPUP_TIMEOUT_MS,
    });
  } catch {
    return;
  }
  // After a successful run the popup also flashes through its fade-out exit
  // transition; only dismiss it when it is still visible after that would
  // have finished.
  await window.waitForTimeout(EXIT_TRANSITION_SETTLE_MS);
  if (!(await popup.isVisible())) {
    return;
  }
  await window.getByTestId('close-progress-dialog-button').click();
  await expect(popup).toBeHidden();
}
