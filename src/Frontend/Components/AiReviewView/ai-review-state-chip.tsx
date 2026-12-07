// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiChip, { type ChipProps } from '@mui/material/Chip';
import MuiTooltip from '@mui/material/Tooltip';

import { text } from '../../../shared/text';
import { OpossumColors } from '../../shared-styles';
import { AiGeneratedIcon, HumanModifiedIcon } from '../Icons/Icons';
import type { AiReviewState } from './ai-review-state';

const statePresentation = {
  aiGenerated: {
    label: text.aiReviewView.aiGenerated,
    icon: <AiGeneratedIcon noTooltip />,
    sx: { backgroundColor: OpossumColors.lightBlue },
  },
  deferred: {
    label: text.auditingOptions.deferred,
    icon: <AiGeneratedIcon noTooltip />,
    sx: { backgroundColor: OpossumColors.mediumOrange },
  },
  modified: {
    label: text.aiReviewView.modified,
    icon: <HumanModifiedIcon noTooltip />,
    sx: { backgroundColor: OpossumColors.lavender },
  },
  reviewed: {
    label: text.aiReviewView.reviewed,
    icon: (
      <AiGeneratedIcon
        noTooltip
        sx={{ color: `${OpossumColors.white} !important` }}
      />
    ),
    sx: {
      backgroundColor: OpossumColors.darkBlue,
      color: OpossumColors.white,
    },
  },
} satisfies Record<AiReviewState, Pick<ChipProps, 'label' | 'icon' | 'sx'>>;

export function AiReviewStateChip({
  state,
  modified = state === 'modified',
}: {
  state: AiReviewState;
  modified?: boolean;
}) {
  const tooltip =
    state === 'reviewed' && modified
      ? text.aiReviewView.stateTooltips.reviewedModified
      : state === 'deferred' && modified
        ? text.aiReviewView.stateTooltips.deferredModified
        : text.aiReviewView.stateTooltips[state];
  return (
    <MuiTooltip title={tooltip} describeChild disableInteractive>
      <MuiChip
        size="small"
        {...statePresentation[state]}
        sx={[
          statePresentation[state].sx,
          {
            transition: 'none',
            '& .MuiChip-icon': { transition: 'none' },
          },
        ]}
        icon={
          modified ? (
            <HumanModifiedIcon
              noTooltip
              sx={
                state === 'reviewed'
                  ? { color: `${OpossumColors.white} !important` }
                  : undefined
              }
            />
          ) : (
            statePresentation[state].icon
          )
        }
      />
    </MuiTooltip>
  );
}
