// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { renderComponent } from '../../../../test-helpers/render';
import { ValueFilterAutocomplete } from '../ValueFilterAutocomplete';

function SelectableFixture({
  onSelectionChange,
  initialSelection = '',
}: {
  onSelectionChange: (value: string | null) => void;
  initialSelection?: string;
}) {
  const [selectedValue, setSelectedValue] = useState(initialSelection);
  return (
    <ValueFilterAutocomplete
      ariaLabel={'classification'}
      options={['1', '2']}
      placeholder={'Classification'}
      selectedValue={selectedValue}
      setSelectedValue={(value) => {
        setSelectedValue(value ?? '');
        onSelectionChange(value);
      }}
      startAdornment={null}
    />
  );
}

describe('ValueFilterAutocomplete', () => {
  it('makes the input read-only once a value is selected', async () => {
    const onSelectionChange = vi.fn();
    await renderComponent(
      <SelectableFixture onSelectionChange={onSelectionChange} />,
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.click(screen.getByRole('option', { name: '1' }));
    expect(onSelectionChange).toHaveBeenCalledWith('1');

    const selectedInput = screen.getByRole('combobox', {
      name: 'classification',
    });
    expect(selectedInput).toHaveValue('1');
    expect(selectedInput).toHaveAttribute('readonly');
    await userEvent.type(selectedInput, '2');
    expect(selectedInput).toHaveValue('1');
  });

  it('allows selecting a new value after clearing the selection', async () => {
    const onSelectionChange = vi.fn();
    await renderComponent(
      <SelectableFixture
        initialSelection={'1'}
        onSelectionChange={onSelectionChange}
      />,
    );

    await userEvent.click(screen.getByLabelText('clear button'));
    expect(onSelectionChange).toHaveBeenCalledWith(null);

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.click(screen.getByRole('option', { name: '2' }));
    expect(onSelectionChange).toHaveBeenCalledWith('2');
  });

  it.each(['{Backspace}', '{Delete}'])(
    'clears the selection with %s',
    async (key) => {
      const onSelectionChange = vi.fn();
      await renderComponent(
        <SelectableFixture
          initialSelection={'1'}
          onSelectionChange={onSelectionChange}
        />,
      );

      const input = screen.getByRole('combobox', { name: 'classification' });
      await userEvent.click(input);
      await userEvent.keyboard(key);

      expect(onSelectionChange).toHaveBeenCalledWith(null);
      expect(input).toHaveValue('');
    },
  );

  it('does not clear an empty selection with Backspace', async () => {
    const onSelectionChange = vi.fn();
    await renderComponent(
      <SelectableFixture onSelectionChange={onSelectionChange} />,
    );

    const input = screen.getByRole('combobox', { name: 'classification' });
    await userEvent.click(input);
    await userEvent.keyboard('{Backspace}');

    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('');
  });
});
