// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { SxProps, Theme } from '@mui/material/styles';
import MuiToggleButton from '@mui/material/ToggleButton';
import MuiToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { text } from '../../../shared/text';
import { AttributionType } from '../../enums/enums';
import { OpossumColors } from '../../shared-styles';

const classes = {
  compactButton: {
    typography: 'caption',
    lineHeight: 'normal',
    py: 0,
    px: 2,
    textTransform: 'none',
    whiteSpace: 'nowrap',
  },
  aiReviewButton: {
    color: OpossumColors.darkBlue,
    borderColor: OpossumColors.lightBlue,
    backgroundColor: OpossumColors.white,
    '&:hover': { backgroundColor: OpossumColors.almostWhiteBlue },
    '&.Mui-selected, &.Mui-selected:hover': {
      color: OpossumColors.white,
      backgroundColor: OpossumColors.darkBlue,
    },
  },
} satisfies Record<string, SxProps<Theme>>;

interface AttributionTypeFieldProps {
  value: boolean | undefined;
  disabled?: boolean;
  compact?: boolean;
  appearance?: 'default' | 'ai-review';
  onChange: (value: boolean) => void;
}

export function AttributionTypeField({
  value,
  disabled = false,
  compact = false,
  appearance = 'default',
  onChange,
}: AttributionTypeFieldProps) {
  const buttonSx = [
    compact ? classes.compactButton : {},
    appearance === 'ai-review' ? classes.aiReviewButton : {},
  ];

  return (
    <MuiToggleButtonGroup
      value={value === true}
      exclusive
      onChange={(_, newValue: boolean | null) => {
        if (newValue !== null) {
          onChange(newValue);
        }
      }}
      size={'small'}
      fullWidth={!compact}
      disabled={disabled}
      aria-label={text.attributionForm.attributionType}
    >
      <MuiToggleButton value={false} disableRipple sx={buttonSx}>
        {AttributionType.ThirdParty}
      </MuiToggleButton>
      <MuiToggleButton value={true} disableRipple sx={buttonSx}>
        {AttributionType.FirstParty}
      </MuiToggleButton>
    </MuiToggleButtonGroup>
  );
}
