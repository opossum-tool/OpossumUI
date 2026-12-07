// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

import { getPanel, type PanelTestId, SETTLED_TIMEOUT } from './common';

export async function sortPanelBy(
  panelTestId: PanelTestId,
  sortingLabel: string,
): Promise<void> {
  await waitFor(() => {
    expect(
      within(getPanel(panelTestId)).getByRole('button', {
        name: 'sort button',
      }),
    ).toBeEnabled();
  }, SETTLED_TIMEOUT);
  await userEvent.click(
    within(getPanel(panelTestId)).getByRole('button', { name: 'sort button' }),
  );
  // No Escape after the menu item click: selecting a sorting can open the
  // unsaved-changes popup, which Escape would close again.
  await userEvent.click(screen.getByRole('menuitem', { name: sortingLabel }));
}
