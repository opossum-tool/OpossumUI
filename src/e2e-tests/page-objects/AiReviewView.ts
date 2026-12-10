// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { expect, type Locator, type Page } from '@playwright/test';

import { text } from '../../shared/text';

export class AiReviewView {
  private readonly window: Page;
  private readonly node: Locator;
  private readonly originalSuggestion: Locator;

  constructor(window: Page) {
    this.window = window;
    this.node = window.getByLabel('attribution column');
    this.originalSuggestion = this.node.getByRole('region', {
      name: text.aiReviewView.originalAiSuggestion,
    });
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

  private fieldRow(label: string): Locator {
    return this.node.getByRole('row').filter({
      has: this.window.getByRole('cell', { name: label, exact: true }),
    });
  }

  async editUrl(url: string): Promise<void> {
    await this.fieldRow(text.attributionColumn.upstreamAddress)
      .getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.upstreamAddress,
        ),
      })
      .click();
    const editor = this.window.getByRole('dialog', {
      name: text.attributionColumn.upstreamAddress,
    });
    const input = editor.getByRole('combobox');
    await input.fill(url);
    await input.press('Escape');
    await expect(editor).toBeHidden();
  }

  async expandField(label: string): Promise<void> {
    await this.fieldRow(label)
      .getByRole('button', { name: text.aiReviewView.expandField(label) })
      .click();
  }

  async markReviewed(): Promise<void> {
    await this.node
      .getByRole('button', {
        name: text.aiReviewView.markReviewed,
        exact: true,
      })
      .click();
  }

  public assert = {
    fieldValueIs: async (label: string, value: string): Promise<void> => {
      await expect(
        this.fieldRow(label).getByRole('button', {
          name: text.attributionForm.editField(label),
          exact: true,
        }),
      ).toHaveText(value);
    },
    fieldIsReviewed: async (label: string): Promise<void> => {
      await expect(
        this.fieldRow(label).getByText(text.aiReviewView.reviewed, {
          exact: true,
        }),
      ).toBeVisible();
    },
    fieldIsModified: async (label: string): Promise<void> => {
      await expect(
        this.fieldRow(label).getByLabel('Human-modified AI icon'),
      ).toBeVisible();
    },
    originalSuggestionIs: async ({
      value,
      reason,
      detailsText,
    }: {
      value: string;
      reason: string;
      detailsText: string;
    }): Promise<void> => {
      await expect(
        this.originalSuggestion
          .getByRole('region', { name: text.aiReviewView.originalAiValue })
          .getByText(value, { exact: true }),
      ).toBeVisible();
      await expect(
        this.originalSuggestion.getByText(reason, { exact: true }),
      ).toBeVisible();
      await expect(this.originalSuggestion).toContainText(detailsText);
    },
  };

  async assertPackageNameIsDisplayed(packageName: string): Promise<void> {
    await expect(
      this.node.getByText(packageName, { exact: true }),
    ).toBeVisible();
  }
}
