// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiBox from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import MuiTooltip from '@mui/material/Tooltip';
import { useState } from 'react';

import { text } from '../../../shared/text';

const maxPreviewLength = 300;
const maxPreviewLines = 6;

export function OverflowTooltip({
  value,
  sx,
  disabled = false,
}: {
  value: string;
  sx: SxProps<Theme>;
  disabled?: boolean;
}) {
  const [clipped, setClipped] = useState(false);
  const preview = value
    .split('\n', maxPreviewLines)
    .join('\n')
    .slice(0, maxPreviewLength);
  const truncated = preview.length < value.length;
  const content = (
    <MuiBox
      component="span"
      sx={sx}
      onMouseEnter={({ currentTarget: element }) =>
        setClipped(element.scrollWidth > element.clientWidth)
      }
    >
      {value || text.aiReviewView.emptyValue}
    </MuiBox>
  );

  return disabled ? (
    content
  ) : (
    <MuiTooltip
      title={
        clipped && value ? (
          <span>
            {preview}
            {truncated && (
              <>
                {'…\n\n'}
                {text.aiReviewView.expandRowForFullText}
              </>
            )}
          </span>
        ) : undefined
      }
      describeChild
      slotProps={{
        tooltip: {
          sx: {
            whiteSpace: 'pre-wrap',
          },
        },
      }}
    >
      {content}
    </MuiTooltip>
  );
}
