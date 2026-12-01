// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { Theme } from '@mui/material/styles';
import type { SxProps } from '@mui/system';

import { Sizing } from '../shared-styles';

// Selection column shared by the package cards and the select-all checkbox
// in the packages panel action bar: both checkboxes are centered in a column
// of this width that starts at this left inset from the card's / action
// bar's left edge.
export const SELECTION_COLUMN_WIDTH = 40;
export const SELECTION_COLUMN_LEFT_INSET = Sizing.Tiny;

export const selectionControlCentering = {
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
} satisfies SxProps<Theme>;
