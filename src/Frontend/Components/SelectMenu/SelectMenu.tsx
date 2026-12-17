// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiListItemIcon from '@mui/material/ListItemIcon';
import MuiListItemText from '@mui/material/ListItemText';
import MuiTooltip from '@mui/material/Tooltip';
import { useLayoutEffect, useRef } from 'react';

import { auditingOptionIconSize } from '../../shared-styles';
import { EmbeddedOptionActivationContext } from './embedded-option-activation';
import { MenuContainer } from './menu-container';
import { MenuNavigationProvider, useMenuNavigation } from './menu-navigation';
import {
  MenuItemContainer,
  StyledCheckIcon,
  StyledMenuItem,
} from './SelectMenu.style';

export interface SelectMenuProps {
  anchorArrow?: boolean;
  anchorEl: HTMLElement | undefined;
  anchorPosition?: 'left' | 'right' | 'center';
  hideSelected?: boolean;
  multiple?: boolean;
  onOptionActivate?: (id: string) => void;
  options: Array<SelectMenuOption>;
  setAnchorEl: (anchorEl: HTMLElement | undefined) => void;
  width?: string | number;
}

interface MenuOptionBase {
  ariaLabel?: string;
  endIcon?: React.ReactNode;
  faded?: boolean;
  icon?: React.ReactElement<unknown>;
  id: string;
  label: React.ReactNode;
  selected: boolean;
  tinted?: boolean;
  tooltip?: string;
}

export interface ToggleMenuOption extends MenuOptionBase {
  kind: 'toggle';
  onAdd?(): void;
  onDelete?(): void;
}
interface EmbeddedMenuOption extends MenuOptionBase {
  kind: 'embedded';
  focusContent?(): void;
}
export interface PanelMenuOption extends MenuOptionBase {
  kind: 'panel';
  submenu: {
    id: string;
    open: boolean;
    onOpen: (anchor: HTMLElement) => void;
    onClose: () => void;
  };
}

export type SelectMenuOption =
  ToggleMenuOption | EmbeddedMenuOption | PanelMenuOption;

export const SelectMenu: React.FC<SelectMenuProps> = ({
  anchorArrow,
  anchorEl,
  anchorPosition = 'center',
  hideSelected,
  multiple,
  onOptionActivate,
  options,
  setAnchorEl,
  width,
}) => {
  return (
    <MenuContainer
      anchorArrow={anchorArrow}
      anchorEl={anchorEl}
      anchorPosition={anchorPosition}
      onClose={() => setAnchorEl(undefined)}
      width={width}
    >
      {renderSelectMenuItems({
        options,
        multiple,
        hideSelected,
        onOptionActivate,
        setAnchorEl,
      })}
    </MenuContainer>
  );
};

export function renderSelectMenuItems({
  options,
  multiple,
  hideSelected,
  setAnchorEl,
  onOptionActivate,
}: { onOptionActivate?: (id: string) => void } & Pick<
  SelectMenuProps,
  'options' | 'multiple' | 'hideSelected' | 'setAnchorEl'
>) {
  return (
    <MenuNavigationProvider>{renderVisibleOptions()}</MenuNavigationProvider>
  );

  function renderVisibleOptions() {
    const selectedOptionIds = hideSelected
      ? []
      : options.filter(({ selected }) => selected).map(({ id }) => id);
    const visibleOptions = hideSelected
      ? options.filter(({ selected }) => !selected)
      : options;
    return visibleOptions.map((option, index) => (
      <SelectMenuOptionRow
        key={option.id}
        option={option}
        index={index}
        visibleOptions={visibleOptions}
        selectedOptionIds={selectedOptionIds}
        options={options}
        multiple={multiple}
        onOptionActivate={onOptionActivate}
        setAnchorEl={setAnchorEl}
      />
    ));
  }
}

interface SelectMenuOptionRowProps {
  index: number;
  multiple?: boolean;
  onOptionActivate?: (id: string) => void;
  option: SelectMenuOption;
  options: Array<SelectMenuOption>;
  selectedOptionIds: Array<string>;
  setAnchorEl: SelectMenuProps['setAnchorEl'];
  visibleOptions: Array<SelectMenuOption>;
}

function SelectMenuOptionRow({
  index,
  multiple,
  onOptionActivate,
  option,
  options,
  selectedOptionIds,
  setAnchorEl,
  visibleOptions,
}: SelectMenuOptionRowProps) {
  const navigation = useMenuNavigation();
  const itemRef = useRef<HTMLLIElement | null>(null);

  // Runs on every commit so the registered position stays current when the
  // visible option list grows or shrinks.
  useLayoutEffect(() => {
    if (itemRef.current) {
      navigation?.registerItem(option.id, index, itemRef.current);
    }
    return () => navigation?.unregisterItem(option.id);
  });

  const embedded = option.kind === 'embedded';
  const submenu = option.kind === 'panel' ? option.submenu : undefined;
  let onClick: React.MouseEventHandler<HTMLLIElement> | undefined;
  let onKeyDown: React.KeyboardEventHandler<HTMLLIElement> | undefined;
  let onKeyDownCapture: React.KeyboardEventHandler<HTMLLIElement> | undefined;
  switch (option.kind) {
    case 'toggle':
      onClick = () => {
        if (multiple) {
          selectedOptionIds.includes(option.id)
            ? option.onDelete?.()
            : option.onAdd?.();
        } else {
          options.forEach((other) => {
            if (other.kind === 'toggle') {
              other.id === option.id ? other.onAdd?.() : other.onDelete?.();
            }
          });
          setAnchorEl(undefined);
        }
      };
      break;
    case 'embedded':
      onClick = (event) => {
        if (option.focusContent) {
          option.focusContent();
          return;
        }
        event.currentTarget.querySelector<HTMLElement>('input')?.focus();
      };
      onKeyDownCapture = (event) => {
        if (event.target === event.currentTarget || isSuggestionsOpen(event)) {
          return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
          return;
        }
        // Left alone, the autocomplete would treat the event as "open the
        // suggestions"; instead it moves the menu focus.
        event.preventDefault();
        event.stopPropagation();
        navigation?.moveFocus(option.id, event.key === 'ArrowDown' ? 1 : -1);
      };
      onKeyDown = (event) => {
        if (event.target === event.currentTarget) {
          return;
        }
        if (isSuggestionsOpen(event)) {
          // MUI's autocomplete handles the key (option navigation, closing
          // the suggestions with Escape); the menu must not react to it.
          event.stopPropagation();
          return;
        }
        // While no suggestions are open, Escape and Tab keep bubbling so the
        // menu container handles them and a single Escape closes the menu.
        if (event.key !== 'Escape' && event.key !== 'Tab') {
          event.stopPropagation();
        }
      };
      break;
    case 'panel':
      onClick = (event) =>
        option.submenu.open
          ? option.submenu.onClose()
          : option.submenu.onOpen(event.currentTarget);
      onKeyDown = (event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          event.stopPropagation();
          option.submenu.onOpen(event.currentTarget);
        }
      };
      break;
    default: {
      const exhaustive: never = option;
      return exhaustive;
    }
  }

  const menuItem = (
    <StyledMenuItem
      key={option.id}
      ref={itemRef}
      data-option-id={option.id}
      selected={option.selected}
      aria-label={option.ariaLabel}
      aria-selected={option.selected}
      aria-haspopup={submenu ? 'dialog' : undefined}
      aria-expanded={submenu?.open}
      aria-controls={submenu?.open ? submenu.id : undefined}
      onClickCapture={() => onOptionActivate?.(option.id)}
      onClick={onClick}
      divider={index + 1 !== visibleOptions.length}
      disableRipple
      faded={option.faded}
      tinted={option.tinted}
      onKeyDown={onKeyDown}
      onKeyDownCapture={onKeyDownCapture}
    >
      {embedded ? (
        <EmbeddedOptionActivationContext
          value={{
            onPopupOpenChange: (open) => {
              if (open) {
                onOptionActivate?.(option.id);
              }
            },
          }}
        >
          {option.label}
        </EmbeddedOptionActivationContext>
      ) : (
        <MenuItemContainer>
          <MuiListItemIcon
            sx={{
              minWidth: `${auditingOptionIconSize} !important`,
            }}
          >
            {option.icon}
          </MuiListItemIcon>
          <MuiListItemText
            primary={option.label}
            sx={{ m: 0 }}
            slotProps={{
              primary: {
                sx: {
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                },
              },
            }}
          />
          {option.endIcon ?? (
            <StyledCheckIcon visible={selectedOptionIds.includes(option.id)} />
          )}
        </MenuItemContainer>
      )}
    </StyledMenuItem>
  );

  // Always wrap in a Tooltip so the underlying DOM node survives a
  // tooltip appearing or disappearing (e.g. the quickfilters save hint);
  // otherwise the row remounts and anchors pointing at it are detached.
  return (
    <MuiTooltip
      key={option.id}
      title={
        option.tooltip ?? (typeof option.label === 'string' ? option.label : '')
      }
      disableInteractive
      placement={'bottom'}
    >
      {menuItem}
    </MuiTooltip>
  );

  function isSuggestionsOpen(
    event: React.KeyboardEvent<HTMLLIElement>,
  ): boolean {
    return (
      (event.target as HTMLElement).getAttribute('aria-expanded') === 'true'
    );
  }
}
