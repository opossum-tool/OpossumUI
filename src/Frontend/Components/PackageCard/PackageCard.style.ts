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

// The selection control box of a card is square: it spans the full card
// height (alignSelf: 'stretch') and centers the checkbox. The select-all
// checkbox in the packages panel action bar is centered in a box of the same
// width so both share one axis (see PackagesPanel.style.ts).

// Horizontal padding of the compact card. The packages panel action bar
// anchors its select-all checkbox at this same left padding.
export const PACKAGE_CARD_PADDING_X = Sizing.Tiny;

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
    aspectRatio: '1',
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
