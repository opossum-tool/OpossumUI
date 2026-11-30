// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { text } from '../../shared/text';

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
