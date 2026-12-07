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
    borderRadius: ({ shape }) => `${shape.borderRadiusMedium}px`,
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
      '[expand] max-content', // Expand button: fit the control.
      '[state] 11rem', // Keep states aligned with room for "Needs human review".
      '[field] min(25%, 14rem)', // Field: proportional, capped for the static labels.
      '[value] minmax(0, 1fr)', // Value: half the remaining space, allowing truncation.
      '[reason] minmax(0, 1fr)', // Reason: the other half.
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
  markdown: {
    display: 'flow-root',
    whiteSpace: 'normal',
    '& h1, & h2, & h3, & h4, & h5, & h6': { lineHeight: 'normal' },
    '& pre': { whiteSpace: 'pre-wrap' },
  },
  detailCell: {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: '1 / -1',
    px: 0,
  },
  detailGrid: {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: 'state / -1',
    rowGap: 2,
    alignItems: 'first baseline',
  },
  detailLabel: {
    gridColumn: 'state',
    px: reviewCellPadding,
    typography: 'overline',
    color: 'text.secondary',
  },
  detailValueCell: {
    gridColumn: 'field / -1',
    px: reviewCellPadding,
    minWidth: 0,
  },
  detailValue: {
    typography: 'body2',
    minWidth: 0,
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  },
  valueRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Sizing.SmallGap,
    minWidth: 0,
  },
  reviewAction: {
    flexShrink: 0,
    minWidth: 0,
    alignItems: 'center',
    gap: Sizing.Tiny,
    borderRadius: 4,
    px: Sizing.SmallGap,
    py: Sizing.Tiny,
    textTransform: 'none',
    transition: 'none',
    '& .MuiButton-startIcon': {
      margin: 0,
      alignItems: 'center',
    },
  },
  markReviewedAction: {
    backgroundColor: OpossumColors.darkBlue,
    color: OpossumColors.white,
    '&:hover': {
      backgroundColor: OpossumColors.darkBlue,
      filter: 'brightness(0.9)',
    },
  },
  undoReviewAction: {
    color: 'text.secondary',
    '&:hover': {
      backgroundColor: OpossumColors.lightestBlue,
    },
  },
  reviewActionLabel: {
    textBoxTrim: 'trim-both',
    textBoxEdge: 'cap alphabetic',
  },
  suggestionSection: {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: '1 / -1',
    rowGap: 2,
    alignItems: 'first baseline',
  },
  modifiedSuggestion: {
    borderTop: 2,
    borderColor: OpossumColors.lavender,
    pt: 1,
    color: OpossumColors.darkLavender,
    '& .MuiTypography-root, & > .MuiBox-root, & a': { color: 'inherit' },
  },
  suggestionHeading: {
    gridColumn: '1 / -1',
    px: reviewCellPadding,
    typography: 'overline',
  },
  originalAction: {
    color: 'inherit',
    '&:hover': {
      backgroundColor: OpossumColors.lavender,
    },
  },
} satisfies Record<string, SxProps<Theme>>;
