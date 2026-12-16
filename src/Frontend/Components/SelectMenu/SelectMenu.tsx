// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiListItemIcon from '@mui/material/ListItemIcon';
import MuiListItemText from '@mui/material/ListItemText';
import MuiTooltip from '@mui/material/Tooltip';

import { auditingOptionIconSize } from '../../shared-styles';
import { EmbeddedOptionActivationContext } from './embedded-option-activation';
import { MenuContainer } from './menu-container';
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

function moveMenuFocus(item: HTMLElement, direction: 1 | -1) {
  const menu = item.closest<HTMLElement>('[role="menu"]');
  if (!menu) {
    return;
  }
  const items = Array.from(
    menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([aria-disabled="true"])',
    ),
  );
  const index = items.indexOf(item);
  if (index === -1) {
    return;
  }
  items[(index + direction + items.length) % items.length]?.focus();
}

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
  const selectedOptionIds = hideSelected
    ? []
    : options.filter(({ selected }) => selected).map(({ id }) => id);
  const visibleOptions = hideSelected
    ? options.filter(({ selected }) => !selected)
    : options;
  return renderVisibleOptions();

  function renderVisibleOptions() {
    return visibleOptions.map((option, index) => {
      const { faded, label, icon, endIcon, id, selected, kind, tinted } =
        option;
      const embedded = kind === 'embedded';
      const submenu = kind === 'panel' ? option.submenu : undefined;
      let onClick: React.MouseEventHandler<HTMLLIElement> | undefined;
      let onKeyDown: React.KeyboardEventHandler<HTMLLIElement> | undefined;
      let onKeyDownCapture:
        React.KeyboardEventHandler<HTMLLIElement> | undefined;
      switch (option.kind) {
        case 'toggle':
          onClick = () => {
            if (multiple) {
              selectedOptionIds.includes(id)
                ? option.onDelete?.()
                : option.onAdd?.();
            } else {
              options.forEach((other) => {
                if (other.kind === 'toggle') {
                  other.id === id ? other.onAdd?.() : other.onDelete?.();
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
            if (event.target === event.currentTarget) {
              return;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.focus();
              return;
            }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
              return;
            }
            if (
              (event.target as HTMLElement).getAttribute('aria-expanded') ===
              'true'
            ) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            moveMenuFocus(
              event.currentTarget,
              event.key === 'ArrowDown' ? 1 : -1,
            );
          };
          onKeyDown = (event) => {
            if (event.target !== event.currentTarget) {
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
          key={id}
          data-option-id={id}
          selected={selected}
          aria-label={option.ariaLabel}
          aria-selected={selected}
          aria-haspopup={submenu ? 'dialog' : undefined}
          aria-expanded={submenu?.open}
          aria-controls={submenu?.open ? submenu.id : undefined}
          onClickCapture={() => onOptionActivate?.(id)}
          onClick={onClick}
          divider={index + 1 !== visibleOptions.length}
          disableRipple
          faded={faded}
          tinted={tinted}
          onKeyDown={onKeyDown}
          onKeyDownCapture={onKeyDownCapture}
        >
          {!embedded ? (
            <MenuItemContainer>
              <MuiListItemIcon
                sx={{
                  minWidth: `${auditingOptionIconSize} !important`,
                }}
              >
                {icon}
              </MuiListItemIcon>
              <MuiListItemText
                primary={label}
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
              {endIcon ?? (
                <StyledCheckIcon visible={selectedOptionIds.includes(id)} />
              )}
            </MenuItemContainer>
          ) : (
            <EmbeddedOptionActivationContext
              value={{
                onPopupOpenChange: (open) => {
                  if (open) {
                    onOptionActivate?.(id);
                  }
                },
              }}
            >
              {label}
            </EmbeddedOptionActivationContext>
          )}
        </StyledMenuItem>
      );

      // Always wrap in a Tooltip so the underlying DOM node survives a
      // tooltip appearing or disappearing (e.g. the quickfilters save hint);
      // otherwise the row remounts and anchors pointing at it are detached.
      return (
        <MuiTooltip
          key={id}
          title={option.tooltip ?? (typeof label === 'string' ? label : '')}
          disableInteractive
          placement={'bottom'}
        >
          {menuItem}
        </MuiTooltip>
      );
    });
  }
}
