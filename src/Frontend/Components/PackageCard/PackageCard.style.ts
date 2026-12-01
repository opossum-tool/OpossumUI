// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { Theme } from '@mui/material/styles';
import type { SxProps } from '@mui/system';

import {
  baseIconSize,
  occurrenceChipMinWidth,
  OpossumColors,
  Sizing,
} from '../../shared-styles';
import {
  SELECTION_COLUMN_LEFT_INSET,
  SELECTION_COLUMN_WIDTH,
  selectionControlCentering,
} from '../selection-column.style';

const PACKAGE_CARD_HEIGHT = 40;
const COMFORTABLE_PACKAGE_CARD_HEIGHT = 56;

export const densityStyles = {
  compact: {
    height: PACKAGE_CARD_HEIGHT,
    px: SELECTION_COLUMN_LEFT_INSET,
    py: 0,
  },
  comfortable: {
    height: COMFORTABLE_PACKAGE_CARD_HEIGHT,
    px: Sizing.MediumPad,
    py: Sizing.SmallGap,
  },
};

const hoveredSelectedBackgroundColor = OpossumColors.middleBlue;
const hoveredBackgroundColor = OpossumColors.lightestBlueOnHover;
const pickerSourceBackgroundColor = OpossumColors.almostWhiteBlue;
const hoveredPickerSourceBackgroundColor = OpossumColors.lightestBlue;

export const classes = {
  root: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    boxSizing: 'border-box',
    gap: 1,
    '&:focus': {
      background: hoveredBackgroundColor,
      outline: 'none',
    },
  },
  innerRoot: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    height: PACKAGE_CARD_HEIGHT,
    overflow: 'hidden',
    gap: 2,
  },
  selectionControl: {
    ...selectionControlCentering,
    alignSelf: 'stretch',
    width: SELECTION_COLUMN_WIDTH,
  },
  hover: {
    '&:hover': {
      cursor: 'pointer',
      background: hoveredBackgroundColor,
    },
  },
  selected: {
    background: OpossumColors.middleBlue,
    '&:hover': {
      background: hoveredSelectedBackgroundColor,
    },
    '&:focus': {
      background: hoveredSelectedBackgroundColor,
      outline: 'none',
    },
  },
  pickerSource: {
    background: pickerSourceBackgroundColor,
    boxShadow: (theme: Theme) =>
      `inset ${theme.spacing(1)} 0 0 ${OpossumColors.green}`,
    '&:hover': {
      background: hoveredPickerSourceBackgroundColor,
    },
    '&:focus': {
      background: hoveredPickerSourceBackgroundColor,
      outline: 'none',
    },
  },
  resolved: {
    opacity: 0.5,
    backgroundColor: 'white',
  },
  iconColumn: {
    display: 'grid',
    gridTemplateRows: '1fr 1fr',
    gridAutoFlow: 'column',
    direction: 'rtl',
  },
  comfortableIconColumn: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyItems: 'center',
    gridAutoColumns: baseIconSize,
    columnGap: Sizing.Tiny,
    flexShrink: 0,
    '& > .MuiSvgIcon-root': {
      padding: 0,
      margin: 0,
    },
  },
  occurrenceChip: {
    minWidth: occurrenceChipMinWidth,
    userSelect: 'none',
  },
  textLines: {
    flex: 1,
    overflow: 'hidden',
  },
  textLine: {
    userSelect: 'none',
    textOverflow: 'ellipsis',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
  },
  title: {
    fontSize: (theme: Theme) => theme.typography.body2.fontSize,
  },
  caption: {
    fontSize: (theme: Theme) => theme.typography.body3.fontSize,
    color: OpossumColors.darkGrey,
  },
} satisfies SxProps<Theme>;
