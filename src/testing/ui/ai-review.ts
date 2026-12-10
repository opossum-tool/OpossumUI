// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { AiReviewFilter } from '../../shared/ai-review';
import { text } from '../../shared/text';
import { getAttributionColumn } from './attribution-column';
import { SETTLED_TIMEOUT } from './common';

const REVIEW_ACTION_LABELS = {
  review: text.aiReviewView.markReviewed,
  undo: text.aiReviewView.undoReview,
};

export async function expandAiReviewField(label: string): Promise<void> {
  await userEvent.click(
    within(getAttributionColumn()).getByRole('button', {
      name: text.aiReviewView.expandField(label),
    }),
  );
}

export async function clickAiReviewAction(
  action: keyof typeof REVIEW_ACTION_LABELS,
): Promise<void> {
  await userEvent.click(
    within(getAttributionColumn()).getByRole('button', {
      name: REVIEW_ACTION_LABELS[action],
    }),
  );
}

export async function expectAiReviewActionShown(
  action: keyof typeof REVIEW_ACTION_LABELS,
): Promise<void> {
  await waitFor(() => {
    expect(
      within(getAttributionColumn()).getByRole('button', {
        name: REVIEW_ACTION_LABELS[action],
      }),
    ).toBeVisible();
  }, SETTLED_TIMEOUT);
}

export async function editAiReviewComment(comment: string): Promise<void> {
  await userEvent.click(
    await screen.findByRole('button', {
      name: text.attributionForm.editField(text.attributionForm.comment),
    }),
  );
  const input = await screen.findByRole('textbox', {
    name: text.attributionForm.comment,
  });
  await userEvent.clear(input);
  await userEvent.type(input, comment);
  await userEvent.keyboard('{Escape}');
  await waitFor(() =>
    expect(
      screen.queryByRole('textbox', { name: 'Comment' }),
    ).not.toBeInTheDocument(),
  );
}

export async function editAiReviewUrl(url: string): Promise<void> {
  await userEvent.click(
    within(getAttributionColumn()).getByRole('button', {
      name: text.attributionForm.editField(
        text.attributionColumn.upstreamAddress,
      ),
    }),
  );
  const input = within(screen.getByRole('dialog')).getByRole('combobox');
  await userEvent.clear(input);
  await userEvent.type(input, url);
  await userEvent.keyboard('{Escape}');
}

export async function editAiReviewPackageName(name: string): Promise<void> {
  await userEvent.click(
    within(screen.getByLabelText('attribution column')).getByRole('button', {
      name: text.attributionForm.editField(text.attributionColumn.packageName),
    }),
  );
  const input = within(screen.getByRole('dialog')).getByRole('combobox');
  await userEvent.clear(input);
  await userEvent.type(input, name);
  await userEvent.keyboard('{Escape}');
}

export async function expectAiReviewStateNotShown(
  label: string,
): Promise<void> {
  await waitFor(() => {
    expect(
      within(getAttributionColumn()).queryByText(label),
    ).not.toBeInTheDocument();
  }, SETTLED_TIMEOUT);
}

export async function expectAiReviewStateCount(
  label: string,
  count: number,
): Promise<void> {
  await waitFor(() => {
    expect(within(getAttributionColumn()).queryAllByText(label)).toHaveLength(
      count,
    );
  }, SETTLED_TIMEOUT);
}

function aiReviewFilterButton(filter: AiReviewFilter) {
  return within(
    screen.getByRole('group', { name: text.aiReviewView.statusFilters }),
  ).getByRole('button', {
    name: (name) => name.startsWith(`${text.aiReviewView.filters[filter]} `),
  });
}

export async function clickAiReviewFilter(
  filter: AiReviewFilter,
): Promise<void> {
  await waitFor(() => expect(aiReviewFilterButton(filter)).toBeVisible());
  await userEvent.click(aiReviewFilterButton(filter));
}

export async function expectAiReviewFilterSelected(
  filter: AiReviewFilter,
  selected = true,
): Promise<void> {
  await waitFor(() => {
    expect(aiReviewFilterButton(filter)).toHaveAttribute(
      'aria-pressed',
      String(selected),
    );
  }, SETTLED_TIMEOUT);
}

export async function expectAiReviewFilterCount(
  filter: AiReviewFilter,
  count: number,
): Promise<void> {
  await waitFor(() => {
    const button = aiReviewFilterButton(filter);
    expect(button).toBeVisible();
    expect(button).toHaveAccessibleName(
      `${text.aiReviewView.filters[filter]} ${count}`,
    );
  }, SETTLED_TIMEOUT);
}

export async function expectAiReviewPackageName(
  packageName: string,
): Promise<void> {
  await waitFor(() => {
    expect(
      within(
        screen.getByRole('table', {
          name: text.attributionColumn.packageCoordinates,
        }),
      ).getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      }),
    ).toHaveTextContent(packageName);
  });
}

export async function expectAiReviewComment(comment: string): Promise<void> {
  await waitFor(() => {
    expect(
      within(
        screen.getByRole('region', { name: text.attributionForm.comment }),
      ).getByRole('button', {
        name: text.attributionForm.editField(text.attributionForm.comment),
      }),
    ).toHaveTextContent(comment);
  });
}

export async function selectAiReviewSort(label: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'sort button' }));
  await userEvent.click(screen.getByRole('menuitem', { name: label }));
  await userEvent.keyboard('{Escape}');
}

export function expectAiReviewSortButtonVisible(): void {
  expect(screen.getByRole('button', { name: 'sort button' })).toBeVisible();
}
