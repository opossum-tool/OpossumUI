// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { SxProps, Theme } from '@mui/material/styles';

import { OpossumColors } from '../../shared-styles';

export const editorClasses = {
  trigger: {
    width: 'fit-content',
    minWidth: '6rem',
    maxWidth: '100%',
    justifyContent: 'flex-start',
    gap: 1,
    borderRadius: 1,
    font: 'inherit',
    textAlign: 'left',
    '&:hover, &.Mui-focusVisible': {
      backgroundColor: OpossumColors.lightBlue,
    },
    '&:hover > svg, &.Mui-focusVisible > svg': { opacity: 1 },
  },
  value: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'inherit',
    overflowWrap: 'inherit',
  },
  multiline: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  editIcon: { flexShrink: 0, color: OpossumColors.darkBlue, opacity: 0 },
  panel: { width: 'min(60ch, 90vw)', p: 2 },
} satisfies Record<string, SxProps<Theme>>;
