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

export const PACKAGE_CARD_HEIGHT = 40;
const COMFORTABLE_PACKAGE_CARD_HEIGHT = 56;

// Shared selection-column layout: the column holding the selection checkboxes
// of the package cards and of the select-all checkbox in the packages panel
// action bar. Both checkbox containers use the same explicit width and start
// at the same left inset (in theme spacing units, from the card's / action
// bar's left edge), so their checkboxes share one axis regardless of the
// Checkbox's intrinsic size, the card height, or the panel padding.
export const SELECTION_COLUMN_WIDTH = 40;
export const SELECTION_COLUMN_LEFT_INSET = Sizing.Tiny;

// Left/right padding of the card content. The selection column's left inset
// matches the compact card's left padding (see densityStyles).
export const PACKAGE_CARD_PADDING_X = SELECTION_COLUMN_LEFT_INSET;

// Centering pattern shared by the card checkboxes and the select-all
// checkbox, so changes to the Checkbox's intrinsic size affect both equally.
export const selectionControlCentering = {
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
} satisfies SxProps<Theme>;

export const densityStyles = {
  compact: { height: PACKAGE_CARD_HEIGHT, px: Sizing.Tiny, py: 0 },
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
