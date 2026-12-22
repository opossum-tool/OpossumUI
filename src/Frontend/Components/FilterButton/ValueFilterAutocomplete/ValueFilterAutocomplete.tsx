// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mui/material';

import { OpossumColors } from '../../../shared-styles';
import { Autocomplete } from '../../Autocomplete/Autocomplete';
import { useEmbeddedOptionActivation } from '../../SelectMenu/embedded-option-activation';

const DISABLED_FILTER_OPACITY = 0.5;

interface Props {
  ariaLabel: string;
  disabled?: boolean;
  options: Array<string>;
  placeholder: string;
  getOptionLabel?: (value: string) => string;
  getSelectedValueLabel?: (value: string) => string;
  inputRef?: React.Ref<HTMLInputElement>;
  inputReadOnly?: boolean;
  onPopupOpenChange?: (open: boolean) => void;
  selectedValue: string;
  setSelectedValue: (value: string | null) => void;
  startAdornment: React.ReactNode;
}

export const ValueFilterAutocomplete: React.FC<Props> = ({
  ariaLabel,
  disabled,
  options,
  placeholder,
  getOptionLabel = String,
  getSelectedValueLabel,
  inputRef,
  inputReadOnly,
  onPopupOpenChange,
  selectedValue,
  setSelectedValue,
  startAdornment,
}) => {
  const embeddedActivation = useEmbeddedOptionActivation();
  return (
    <Box
      onKeyDownCapture={(event) => {
        // The read-only input cannot be edited, so Backspace/Delete would do
        // nothing; instead they clear the selection.
        if (
          selectedValue &&
          (event.key === 'Backspace' || event.key === 'Delete')
        ) {
          event.preventDefault();
          event.stopPropagation();
          setSelectedValue(null);
        }
      }}
    >
      {renderAutocomplete()}
    </Box>
  );

  function renderAutocomplete() {
    return (
      <Autocomplete<string, false, false, false>
        sx={{
          opacity: disabled ? DISABLED_FILTER_OPACITY : 1,
        }}
        background={selectedValue ? OpossumColors.lightestBlue : 'transparent'}
        disabled={disabled}
        variant={'filled'}
        placeholder={placeholder}
        options={selectedValue ? [selectedValue] : options}
        getOptionKey={(option) => option}
        getOptionLabel={getSelectedValueLabel ?? getOptionLabel}
        optionText={{
          sx: {
            background: OpossumColors.lightestBlue,
            '&:hover': {
              background: OpossumColors.lightestBlueOnHover,
            },
          },
          primary: getOptionLabel,
        }}
        startAdornment={startAdornment}
        hidePopupIndicator={!!selectedValue}
        inputRef={inputRef}
        inputReadOnly={inputReadOnly || !!selectedValue}
        openOnFocus
        onPopupOpenChange={
          onPopupOpenChange ?? embeddedActivation?.onPopupOpenChange
        }
        value={selectedValue || null}
        onChange={(_, value) => setSelectedValue(value)}
        filterSelectedOptions
        aria-label={ariaLabel}
      />
    );
  }
};
