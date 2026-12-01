// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { SxProps, Theme } from '@mui/material/styles';

import { OpossumColors, Sizing } from '../../shared-styles';

const reviewCellPadding = Sizing.Tiny;

export const aiReviewBodyClasses = {
  card: {
    flexShrink: 0,
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: '6px',
    borderColor: OpossumColors.lightBlue,
  },
  cardHeader: {
    p: 2,
    borderBottom: 1,
    borderColor: OpossumColors.lightBlue,
  },
  table: {
    display: 'grid',
    gridTemplateColumns: [
      'max-content', // Expand button: fit the control.
      '9rem', // State: fixed allocation for the status chip.
      'min(25%, 14rem)', // Field: proportional, capped for the static labels.
      'minmax(0, 1fr)', // Value: half the remaining space, allowing truncation.
      'minmax(0, 1fr)', // Reason: the other half.
    ].join(' '),
    minWidth: '48rem',
    '& thead, & tbody': { display: 'contents' },
    '& tr': {
      display: 'grid',
      gridTemplateColumns: 'subgrid',
      gridColumn: '1 / -1',
    },
    '& th, & td': { minWidth: 0, alignContent: 'center' },
    '& tbody tr:last-child > td': { borderBottom: 0 },
    '& tbody tr.MuiTableRow-hover:hover': {
      backgroundColor: OpossumColors.almostWhiteBlue,
    },
    '& tbody tr.Mui-selected, & tbody tr.Mui-selected:hover': {
      backgroundColor: OpossumColors.lightestBlue,
    },
    '& .MuiToggleButton-root': {
      color: OpossumColors.darkBlue,
      borderColor: OpossumColors.lightBlue,
      backgroundColor: OpossumColors.white,
      '&:hover': { backgroundColor: OpossumColors.almostWhiteBlue },
      '&.Mui-selected, &.Mui-selected:hover': {
        color: OpossumColors.white,
        backgroundColor: OpossumColors.darkBlue,
      },
    },
  },
  cell: { px: reviewCellPadding },
  headCell: {
    px: reviewCellPadding,
    typography: 'caption',
    color: 'text.secondary',
    whiteSpace: 'nowrap',
    backgroundColor: OpossumColors.almostWhiteBlue,
  },
  chevronCell: {
    p: 0,
    pl: Sizing.SmallGap,
    // Include State's left padding when balancing the space around the button.
    pr: Sizing.SmallGap - reviewCellPadding,
    textAlign: 'center',
    '& .MuiIconButton-root': { p: 0 },
  },
  fieldCell: {
    px: reviewCellPadding,
    fontWeight: 'bold',
    overflowWrap: 'anywhere',
  },
  summaryValue: {
    display: 'block',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  emptyValue: { color: 'text.disabled' },
  detailCell: {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: '1 / -1',
    px: 0,
  },
  detailGrid: {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: '2 / -1',
    rowGap: 2,
    alignItems: 'first baseline',
  },
  detailLabel: {
    gridColumn: 1,
    px: reviewCellPadding,
    typography: 'overline',
    color: 'text.secondary',
  },
  detailValueCell: {
    gridColumn: '2 / -1',
    px: reviewCellPadding,
    minWidth: 0,
  },
  detailValue: {
    typography: 'body2',
    minWidth: 0,
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  },
} satisfies Record<string, SxProps<Theme>>;
