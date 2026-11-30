// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';

import { text } from '../../shared/text';

export class AiReviewView {
  private readonly window: Page;

  constructor(window: Page) {
    this.window = window;
  }

  async open(): Promise<void> {
    await this.window
      .getByRole('button', { name: text.topBar.aiReview })
      .click();
  }

  async selectDeferredFilter(count: number): Promise<void> {
    await this.window
      .getByRole('button', {
        name: `${text.aiReviewView.filters.deferred} ${count}`,
      })
      .click();
  }

  async assertPackageNameIsDisplayed(packageName: string): Promise<void> {
    await expect(
      this.window
        .getByLabel('attribution column')
        .getByText(packageName, { exact: true }),
    ).toBeVisible();
  }
}
