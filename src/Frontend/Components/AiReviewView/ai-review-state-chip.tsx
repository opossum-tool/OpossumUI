// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import CheckIcon from '@mui/icons-material/Check';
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
    sx: { backgroundColor: OpossumColors.lightBlue },
  },
  reviewed: {
    label: text.aiReviewView.reviewed,
    icon: <CheckIcon />,
    sx: { backgroundColor: OpossumColors.pastelLightGreen },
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
        icon={
          modified && state !== 'reviewed' ? (
            <HumanModifiedIcon noTooltip />
          ) : (
            statePresentation[state].icon
          )
        }
      />
    </MuiTooltip>
  );
}
