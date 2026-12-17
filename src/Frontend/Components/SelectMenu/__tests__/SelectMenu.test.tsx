// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useEffect, useRef } from 'react';

import { faker } from '../../../../testing/Faker';
import { renderComponent } from '../../../test-helpers/render';
import { useEmbeddedOptionActivation } from '../embedded-option-activation';
import { SelectMenu, type ToggleMenuOption } from '../SelectMenu';

function createOption(props: Partial<ToggleMenuOption> = {}): ToggleMenuOption {
  return {
    kind: 'toggle',
    id: faker.string.uuid(),
    label: faker.company.name(),
    selected: false,
    ...props,
  };
}

describe('SelectMenu', () => {
  it('displays selected option in single mode', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const option1 = createOption();
    const option2 = createOption({ selected: true });
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[option1, option2]}
      />,
    );

    expect(
      within(
        screen.getByRole('menuitem', { name: option1.label!.toString() }),
      ).getByTestId('CheckIcon'),
    ).not.toBeVisible();
    expect(
      within(
        screen.getByRole('menuitem', { name: option2.label!.toString() }),
      ).getByTestId('CheckIcon'),
    ).toBeVisible();
  });

  it('selects new option in single mode', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const onAdd = vi.fn();
    const onDelete = vi.fn();
    const option1 = createOption({ onAdd });
    const option2 = createOption({ selected: true, onDelete });
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[option1, option2]}
      />,
    );

    await userEvent.click(
      screen.getByRole('menuitem', { name: option1.label!.toString() }),
    );

    expect(setAnchorEl).toHaveBeenCalledTimes(1);
    expect(setAnchorEl).toHaveBeenCalledWith(undefined);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('displays selected options in multiple mode', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const option1 = createOption();
    const option2 = createOption({ selected: true });
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[option1, option2]}
        multiple
      />,
    );

    expect(
      within(
        screen.getByRole('menuitem', { name: option1.label!.toString() }),
      ).getByTestId('CheckIcon'),
    ).not.toBeVisible();
    expect(
      within(
        screen.getByRole('menuitem', { name: option2.label!.toString() }),
      ).getByTestId('CheckIcon'),
    ).toBeVisible();
  });

  it('selects new option in multiple mode', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const onAdd = vi.fn();
    const onDelete = vi.fn();
    const option1 = createOption({ onAdd });
    const option2 = createOption({ selected: true, onDelete });
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[option1, option2]}
        multiple
      />,
    );

    await userEvent.click(
      screen.getByRole('menuitem', { name: option1.label!.toString() }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', { name: option2.label!.toString() }),
    );

    expect(setAnchorEl).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');

    expect(setAnchorEl).toHaveBeenCalledWith(undefined);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('navigates out of embedded content with ArrowDown', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const firstOption = createOption();
    const lastOption = createOption();
    const contentOption = createEmbeddedOption();
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[firstOption, contentOption.option, lastOption]}
      />,
    );

    const [firstItem, contentItem, lastItem] = screen.getAllByRole('menuitem');
    firstItem.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(contentItem).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    expect(lastItem).toHaveFocus();
  });

  it('navigates out of the focused embedded input with ArrowDown', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const lastOption = createOption();
    const contentOption = createEmbeddedOption();
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[contentOption.option, lastOption]}
      />,
    );

    const [contentItem, lastItem] = screen.getAllByRole('menuitem');
    contentItem.focus();
    await userEvent.keyboard('{Enter}');
    expect(contentOption.inputRef.current).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    expect(lastItem).toHaveFocus();
  });

  it('closes the menu when Escape is pressed in embedded content', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const contentOption = createEmbeddedOption();
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[contentOption.option]}
      />,
    );

    const contentItem = screen.getByRole('menuitem');
    contentItem.focus();
    await userEvent.keyboard('{Enter}');
    expect(contentOption.inputRef.current).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(setAnchorEl).toHaveBeenCalledWith(undefined);
  });

  it('keeps the menu open when embedded content reports open suggestions', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const contentOption = createEmbeddedOption();
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[contentOption.option]}
      />,
    );
    contentOption.inputRef.current?.setAttribute('aria-expanded', 'true');

    const contentItem = screen.getByRole('menuitem');
    contentItem.focus();
    await userEvent.keyboard('{Enter}');
    expect(contentOption.inputRef.current).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(setAnchorEl).not.toHaveBeenCalledWith(undefined);
  });

  it('activates the option when embedded content reports an opened popup', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const onOptionActivate = vi.fn();
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        onOptionActivate={onOptionActivate}
        options={[
          {
            kind: 'embedded',
            id: 'content-option',
            selected: false,
            label: <PopupReporter />,
          },
        ]}
      />,
    );

    expect(onOptionActivate).toHaveBeenCalledTimes(1);
    expect(onOptionActivate).toHaveBeenCalledWith('content-option');
  });

  it('does not display selected options in multiple mode when selected are hidden', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const option1 = createOption();
    const option2 = createOption({ selected: true });
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[option1, option2]}
        multiple
        hideSelected
      />,
    );

    expect(
      within(
        screen.getByRole('menuitem', { name: option1.label!.toString() }),
      ).getByTestId('CheckIcon'),
    ).not.toBeVisible();
    expect(
      screen.queryByRole('menuitem', { name: option2.label!.toString() }),
    ).not.toBeInTheDocument();
  });

  it('selects new option in multiple mode when selected are hidden', async () => {
    const anchorEl = document.createElement('div');
    const setAnchorEl = vi.fn();
    const onAdd = vi.fn();
    const onDelete = vi.fn();
    const option1 = createOption({ onAdd });
    const option2 = createOption({ selected: true, onDelete });
    await renderComponent(
      <SelectMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        options={[option1, option2]}
        multiple
        hideSelected
      />,
    );

    await userEvent.click(
      screen.getByRole('menuitem', { name: option1.label!.toString() }),
    );

    expect(setAnchorEl).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');

    expect(setAnchorEl).toHaveBeenCalledWith(undefined);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });
});

function createEmbeddedOption() {
  const inputRef = createRef<HTMLInputElement>();
  return {
    inputRef,
    option: {
      kind: 'embedded' as const,
      id: faker.string.uuid(),
      selected: false,
      focusContent: () => inputRef.current?.focus(),
      label: <input ref={inputRef} aria-label={'content input'} />,
    },
  };
}

function PopupReporter() {
  const activation = useEmbeddedOptionActivation();
  const firedRef = useRef(false);
  useEffect(() => {
    if (firedRef.current) {
      return;
    }
    firedRef.current = true;
    activation?.onPopupOpenChange?.(true);
  }, [activation]);
  return null;
}
