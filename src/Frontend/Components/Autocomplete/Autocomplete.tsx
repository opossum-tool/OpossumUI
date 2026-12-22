// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import ClearIcon from '@mui/icons-material/Clear';
import type {
  TextFieldProps as MuiTextFieldProps,
  SxProps,
} from '@mui/material';
import MuiChip from '@mui/material/Chip';
import MuiFade from '@mui/material/Fade';
import MuiIconButton, {
  type IconButtonProps as MuiIconButtonProps,
} from '@mui/material/IconButton';
import type { Theme } from '@mui/material/styles';
import type { TextFieldProps as MuiInputProps } from '@mui/material/TextField';
import MuiTooltip from '@mui/material/Tooltip';
import useMuiAutocomplete, {
  type AutocompleteHighlightChangeReason,
  type UseAutocompleteProps as MuiUseAutocompleteProps,
} from '@mui/material/useAutocomplete';
import { compact } from 'lodash-es';
import { type Ref, useCallback, useEffect, useRef, useState } from 'react';
import type { VirtuosoHandle } from 'react-virtuoso';

import { text } from '../../../shared/text';
import { ensureArray } from '../../util/ensure-array';
import {
  Container,
  EndAdornmentContainer,
  Input,
  StyledPopper,
} from './Autocomplete.style';
import { Listbox, type ListboxProps } from './Listbox/Listbox';

// Vertical gap between the anchor and the force-top listbox when capping its height
const FORCE_TOP_PADDING = 16;

type AutocompleteProps<
  Value,
  Multiple extends boolean | undefined,
  DisableClearable extends boolean | undefined,
  FreeSolo extends boolean | undefined,
> = Omit<
  MuiUseAutocompleteProps<Value, Multiple, DisableClearable, FreeSolo>,
  'onClose' | 'onOpen' | 'open' | 'onHighlightChange'
> &
  Pick<
    ListboxProps<Value, FreeSolo>,
    | 'getOptionKey'
    | 'groupProps'
    | 'optionText'
    | 'renderOptionEndIcon'
    | 'renderOptionStartIcon'
  > & {
    ['aria-label']?: string;
    background?: string;
    endAdornment?: React.ReactNode | Array<React.ReactNode>;
    highlighting?: 'error' | 'warning';
    inputRef?: Ref<HTMLInputElement>;
    inputDataTestId?: string;
    inputProps?: MuiInputProps;
    inputReadOnly?: boolean;
    placeholder?: string;
    hidePopupIndicator?: boolean;
    startAdornment?: React.ReactNode;
    sx?: SxProps<Theme>;
    title?: string;
    variant?: MuiTextFieldProps['variant'];
    disableCloseOnSelect?: boolean;
    forceTop?: boolean;
    hideTags?: boolean;
    autoFocus?: boolean;
    /** Fires when the suggestions popup opens or closes. */
    onPopupOpenChange?: (open: boolean) => void;
    /** Embedded suggestions stay open for the lifetime of the host editor. */
    inlineSuggestions?: boolean;
  };

export function Autocomplete<
  Value,
  Multiple extends boolean | undefined,
  DisableClearable extends boolean | undefined,
  FreeSolo extends boolean | undefined,
>({
  background,
  disableClearable,
  disableListWrap = true,
  disabled,
  endAdornment,
  highlighting,
  freeSolo,
  getOptionKey,
  getOptionLabel,
  groupBy,
  groupProps,
  hidePopupIndicator,
  hideTags,
  autoFocus,
  inlineSuggestions = false,
  inputRef,
  inputDataTestId,
  inputProps: customInputProps,
  inputReadOnly,
  multiple,
  onPopupOpenChange,
  optionText,
  placeholder,
  readOnly,
  renderOptionEndIcon,
  renderOptionStartIcon,
  startAdornment,
  sx,
  title,
  variant = 'outlined',
  disableCloseOnSelect,
  ...props
}: AutocompleteProps<Value, Multiple, DisableClearable, FreeSolo>) {
  const [open, setOpen] = useState(false);
  const closePopper = () => {
    setOpen(false);
  };

  const groupedOptionsRef = useRef<Array<Value> | null>(null);
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  useEffect(() => {
    if (inlineSuggestions) {
      virtuosoRef.current?.scrollToIndex({ index: 0 });
    }
  }, [inlineSuggestions, props.inputValue]);
  const onHighlightChange = useCallback(
    (
      event: React.SyntheticEvent,
      option: Value | null,
      reason: AutocompleteHighlightChangeReason,
    ) => {
      if (reason !== 'keyboard' || event.type !== 'keydown' || !option) {
        return;
      }

      const index = groupedOptionsRef.current?.findIndex(
        (item) => item === option,
      );

      if (index !== undefined) {
        virtuosoRef.current?.scrollToIndex({
          index,
          behavior: 'auto',
          align: 'center',
        });
      }
    },
    [],
  );

  const {
    anchorEl,
    dirty: containsValue,
    getClearProps,
    getInputLabelProps,
    getInputProps,
    getListboxProps,
    getOptionProps,
    getPopupIndicatorProps,
    getRootProps,
    getItemProps,
    groupedOptions,
    popupOpen,
    setAnchorEl,
    value,
  } = useMuiAutocomplete<Value, Multiple, DisableClearable, FreeSolo>({
    disableCloseOnSelect,
    disableClearable,
    disableListWrap,
    disabled,
    freeSolo,
    getOptionLabel,
    multiple,
    onClose: closePopper,
    onHighlightChange,
    onOpen: () => {
      setOpen(true);
    },
    open: inlineSuggestions || open,
    readOnly,
    ...props,
  });

  useEffect(() => {
    groupedOptionsRef.current = groupedOptions;
  }, [groupedOptions]);

  const reportedPopupOpenRef = useRef(false);
  useEffect(() => {
    if (reportedPopupOpenRef.current === popupOpen) {
      return;
    }
    reportedPopupOpenRef.current = popupOpen;
    onPopupOpenChange?.(popupOpen);
  }, [onPopupOpenChange, popupOpen]);

  const hasPopupIndicator = !disabled && !freeSolo && !hidePopupIndicator;
  const hasClearButton =
    !disableClearable && !disabled && !readOnly && containsValue;
  const isPopupOpen = !!groupedOptions.length && popupOpen;

  const { ref, color, ...inputProps } = getInputProps();
  const mergedInputRef = useCallback(
    (element: HTMLInputElement | null) => {
      setRef(ref, element);
      setRef(inputRef, element);
    },
    [inputRef, ref],
  );

  const tooltipTitle = (() => {
    if (highlighting === 'error') {
      return text.generic.invalid;
    }
    if (highlighting === 'warning') {
      return text.generic.incomplete;
    }
    return '';
  })();

  return (
    <>
      <Container {...getRootProps()} ref={setAnchorEl}>
        <MuiTooltip title={tooltipTitle} placement="bottom" followCursor>
          <Input
            {...customInputProps}
            background={background}
            variant={variant}
            placeholder={placeholder}
            disabled={disabled}
            color={highlighting}
            label={title}
            numberOfEndAdornments={
              compact([
                hasClearButton,
                hasPopupIndicator,
                ...ensureArray(endAdornment),
              ]).length
            }
            size={'small'}
            inputRef={mergedInputRef}
            slotProps={{
              input: {
                startAdornment: startAdornment || renderStartAdornment(),
                endAdornment: renderEndAdornment(),
                readOnly: readOnly || inputReadOnly,
                sx,
                ...(variant === 'filled' && { disableUnderline: true }),
              },
              inputLabel: getInputLabelProps(),
              htmlInput: {
                ...inputProps,
                'aria-expanded': isPopupOpen,
                'aria-controls': isPopupOpen ? getListboxProps().id : undefined,
                'aria-label': props['aria-label'],
                ...(inputDataTestId && { 'data-testid': inputDataTestId }),
                sx: {
                  overflowX: 'hidden',
                  textOverflow: 'ellipsis',
                  '&::placeholder': {
                    opacity: 1,
                  },
                },
              },
            }}
            onKeyDown={(event) => {
              // https://github.com/mui/material-ui/issues/21129
              event.key === 'Backspace' && event.stopPropagation();
            }}
            fullWidth
            autoFocus={autoFocus}
          />
        </MuiTooltip>
      </Container>
      {renderPopper()}
    </>
  );

  function renderStartAdornment() {
    if (hideTags || !multiple || !Array.isArray(value) || !value.length) {
      return null;
    }

    return value.map((option, index) => {
      const { key, ...tagProps } = getItemProps({ index }) as ReturnType<
        typeof getItemProps
      > & { key?: React.Key };
      const label = getOptionLabel?.(option) ?? option;

      return (
        <MuiTooltip title={label} key={key ?? index}>
          <MuiChip
            size={'small'}
            label={label}
            {...tagProps}
            onMouseDown={(event: React.MouseEvent) => event.stopPropagation()}
            data-testid={`tag-${label}`}
            sx={{ cursor: 'default' }}
          />
        </MuiTooltip>
      );
    });
  }

  function renderEndAdornment() {
    if (!endAdornment && !hasPopupIndicator && !hasClearButton) {
      return null;
    }

    return (
      <EndAdornmentContainer
        onClick={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {hasClearButton && (
          <MuiIconButton
            aria-label={'clear button'}
            size={'small'}
            sx={{ p: 1 }}
            {...(getClearProps() as MuiIconButtonProps)}
          >
            <ClearIcon fontSize={'small'} />
          </MuiIconButton>
        )}
        {hasPopupIndicator && (
          <MuiIconButton
            sx={{
              p: 0.5,
              transform: popupOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'all 200ms cubic-bezier(0.4, 0, 0.2, 1) 0ms',
            }}
            aria-label={'popup indicator'}
            size={'small'}
            {...(getPopupIndicatorProps() as MuiIconButtonProps)}
            // Keep blur from closing the popup before the click toggles it.
            onMouseDown={(event) => event.preventDefault()}
          >
            <ArrowDropDownIcon />
          </MuiIconButton>
        )}
        {endAdornment}
      </EndAdornmentContainer>
    );
  }

  function renderPopper() {
    if (inlineSuggestions) {
      return isPopupOpen ? renderListbox() : null;
    }
    const availableTopHeight =
      isPopupOpen && props.forceTop && anchorEl
        ? anchorEl.getBoundingClientRect().top - FORCE_TOP_PADDING
        : undefined;
    return (
      <StyledPopper
        anchorEl={anchorEl}
        open={isPopupOpen}
        forcePlacement={props.forceTop ? 'top' : undefined}
        transition
      >
        {({ TransitionProps }) => (
          <MuiFade {...TransitionProps} timeout={300}>
            {renderListbox(props.forceTop ? availableTopHeight : undefined)}
          </MuiFade>
        )}
      </StyledPopper>
    );
  }

  function renderListbox(maxHeight?: number) {
    return (
      <Listbox
        {...getListboxProps()}
        elevation={inlineSuggestions ? 0 : undefined}
        virtuosoRef={virtuosoRef}
        closePopper={closePopper}
        maxHeight={maxHeight}
        optionText={optionText}
        options={groupedOptions}
        groupBy={groupBy}
        groupProps={groupProps}
        getOptionKey={getOptionKey}
        getOptionProps={getOptionProps}
        renderOptionStartIcon={renderOptionStartIcon}
        renderOptionEndIcon={renderOptionEndIcon}
      />
    );
  }
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}
