// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { text } from '../../../../shared/text';
import {
  clickClearFiltersMenuItem,
  clickFilterMenuItem,
} from '../../../../testing/ui';
import { renderComponent } from '../../../test-helpers/render';
import { FilterButton } from '../FilterButton';
import { ValueFilterAutocomplete } from '../ValueFilterAutocomplete/ValueFilterAutocomplete';

describe('FilterButton', () => {
  it.each([false, true])(
    'dismisses on Tab (shift: %s) and restores focus',
    async (shift) => {
      const onOpenChange = vi.fn();
      await renderFilterButton({ onOpenChange });
      const trigger = screen.getByRole('button', { name: 'filter button' });
      await userEvent.click(trigger);

      await userEvent.tab({ shift });

      await waitFor(() =>
        expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
      );
      expect(trigger).toHaveFocus();
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
    },
  );

  it('adds a filter', async () => {
    const onAdd = vi.fn();
    await renderFilterButton({ onAdd });

    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );
    await clickFilterMenuItem('test filter');

    expect(onAdd).toHaveBeenCalledOnce();
  });

  it('removes a selected filter', async () => {
    const onDelete = vi.fn();
    await renderFilterButton({
      selected: true,
      onDelete,
    });

    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );
    await clickFilterMenuItem('test filter');

    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('clears filters when active', async () => {
    const onClear = vi.fn();
    await renderFilterButton({ isActive: true, onClear });

    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );
    await clickClearFiltersMenuItem();

    expect(onClear).toHaveBeenCalledOnce();
  });

  it('does not show a clear action without a callback', async () => {
    await renderFilterButton({ isActive: true });

    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    expect(
      screen.queryByRole('menuitem', { name: text.packageLists.clearFilters }),
    ).not.toBeInTheDocument();
  });

  it('reports when the filter menu opens and closes', async () => {
    const onOpenChange = vi.fn();
    await renderFilterButton({ onOpenChange });

    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(true);

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('does not leave the filter button focused when closing with Escape', async () => {
    await renderFilterButton({});
    const trigger = screen.getByRole('button', { name: 'filter button' });
    await userEvent.click(trigger);

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );

    expect(trigger).not.toHaveFocus();
  });

  it('closes the embedded suggestions with Escape while the input keeps focus', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
  });

  it('closes the open suggestions when another embedded filter is activated', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const classification = screen.getByRole('combobox', {
      name: 'classification',
    });
    const criticality = screen.getByRole('combobox', { name: 'criticality' });
    await userEvent.click(classification);
    expect(classification).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(criticality);

    expect(classification).toHaveAttribute('aria-expanded', 'false');
    expect(criticality).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens the embedded suggestions when the row is activated with Enter', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    expect(menuItemByOptionId('needs-review')).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    expect(menuItemByOptionId('classification')).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('opens the embedded suggestions with Enter after another filter was toggled', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getAllByRole('menuitem')[1]).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    const input = screen.getByRole('combobox', { name: 'classification' });
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('navigates from the embedded input to the next menu item once the suggestions are closed', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const criticalityItem = menuItemByOptionId('criticality');
    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await userEvent.keyboard('{ArrowDown}');
    expect(criticalityItem).toHaveFocus();
  });

  it('closes the menu with a single Escape pressed in the embedded input', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.keyboard('{Escape}');

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
  });

  it('clears the selected embedded value with Backspace while the input keeps focus', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.click(screen.getByRole('option', { name: '1' }));
    expect(input).toHaveValue('1');

    await userEvent.keyboard('{Backspace}');
    expect(input).toHaveValue('');
    expect(input).not.toHaveAttribute('readonly');
  });

  it('navigates from the embedded input with a selected value', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.click(screen.getByRole('option', { name: '1' }));
    expect(input).toHaveValue('1');

    await userEvent.keyboard('{ArrowDown}');
    expect(menuItemByOptionId('criticality')).toHaveFocus();
  });

  it('clears the selected embedded value with the clear button', async () => {
    await renderFilterButtonWithEmbeddedAutocomplete();
    await userEvent.click(
      screen.getByRole('button', { name: 'filter button' }),
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.click(screen.getByRole('option', { name: '1' }));
    expect(input).toHaveValue('1');

    await userEvent.click(screen.getByLabelText('clear button'));
    expect(input).toHaveValue('');
  });
});

function menuItemByOptionId(optionId: string): HTMLElement {
  const item = screen
    .getAllByRole('menuitem')
    .find((entry) => entry.getAttribute('data-option-id') === optionId);
  if (!item) {
    throw new Error(`No menu item with option id ${optionId}`);
  }
  return item;
}

async function renderFilterButton({
  selected = false,
  isActive = false,
  onAdd = vi.fn(),
  onDelete = vi.fn(),
  onClear,
  onOpenChange,
}: {
  selected?: boolean;
  isActive?: boolean;
  onAdd?: () => void;
  onDelete?: () => void;
  onClear?: () => void;
  onOpenChange?: (open: boolean) => void;
}) {
  return renderComponent(
    <FilterButton
      options={[
        {
          kind: 'toggle',
          id: 'test-filter',
          label: 'test filter',
          selected,
          onAdd,
          onDelete,
        },
      ]}
      isActive={isActive}
      onClear={onClear}
      onOpenChange={onOpenChange}
    />,
  );
}

function EmbeddedAutocompleteFixture() {
  const [classification, setClassification] = useState('');
  const [criticality, setCriticality] = useState('');
  const [needsReview, setNeedsReview] = useState(false);
  return (
    <FilterButton
      options={[
        {
          kind: 'toggle',
          id: 'needs-review',
          label: 'Needs human review',
          selected: needsReview,
          onAdd: () => setNeedsReview(true),
          onDelete: () => setNeedsReview(false),
        },
        {
          kind: 'embedded',
          id: 'classification',
          selected: false,
          label: (
            <ValueFilterAutocomplete
              ariaLabel={'classification'}
              options={['1', '2']}
              placeholder={'Classification'}
              selectedValue={classification}
              setSelectedValue={(value) => setClassification(value ?? '')}
              startAdornment={null}
            />
          ),
        },
        {
          kind: 'embedded',
          id: 'criticality',
          selected: false,
          label: (
            <ValueFilterAutocomplete
              ariaLabel={'criticality'}
              options={['3', '4']}
              placeholder={'Criticality'}
              selectedValue={criticality}
              setSelectedValue={(value) => setCriticality(value ?? '')}
              startAdornment={null}
            />
          ),
        },
      ]}
      isActive={needsReview}
      onClear={() => setNeedsReview(false)}
    />
  );
}

async function renderFilterButtonWithEmbeddedAutocomplete() {
  return renderComponent(<EmbeddedAutocompleteFixture />);
}
