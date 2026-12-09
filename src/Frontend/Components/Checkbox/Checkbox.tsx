// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import {
  FormControlLabel,
  type FormControlLabelProps,
  type SxProps,
} from '@mui/material';
import MuiCheckbox from '@mui/material/Checkbox';

interface CheckboxProps extends Pick<FormControlLabelProps, 'labelPlacement'> {
  checked: boolean;
  disableRipple?: boolean;
  disabled?: boolean;
  indeterminate?: boolean;
  label?: string;
  onChange(event: React.ChangeEvent<HTMLInputElement>): void;
  ref?: React.RefObject<HTMLButtonElement>;
  sx?: SxProps;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  disableRipple,
  disabled,
  indeterminate,
  label,
  labelPlacement,
  onChange,
  ref,
  sx,
  ...props
}) => {
  return (
    <FormControlLabel
      sx={{
        marginLeft: 'unset',
        marginRight: !label ? 'unset' : undefined,
        ...sx,
      }}
      label={label}
      disabled={disabled}
      labelPlacement={labelPlacement}
      control={
        <MuiCheckbox
          {...props}
          ref={ref}
          disabled={disabled}
          indeterminate={indeterminate}
          checked={checked}
          onChange={onChange}
          slotProps={{
            input: {
              style: { zIndex: 'unset' },
              // MUI only sets the visual indeterminate state; expose it to
              // assistive technologies as aria-checked="mixed".
              ...(indeterminate ? { 'aria-checked': 'mixed' as const } : {}),
            },
          }}
          disableRipple={disableRipple}
          size={'small'}
          sx={{ p: 1.75 }}
        />
      }
    />
  );
};
