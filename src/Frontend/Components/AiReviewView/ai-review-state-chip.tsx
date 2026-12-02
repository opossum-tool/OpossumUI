// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiChip, { type ChipProps } from '@mui/material/Chip';
import MuiTooltip from '@mui/material/Tooltip';

import { aiReviewDemo } from '../../../shared/ai-review-demo';
import { text } from '../../../shared/text';
import { OpossumColors } from '../../shared-styles';
import { AiGeneratedIcon, HumanModifiedIcon } from '../Icons/Icons';
import type { AiReviewState } from './ai-review-state';
import { useTerminology } from './use-terminology';

const statePresentation = {
  aiGenerated: {
    get label() {
      return text.aiReviewView.aiGenerated;
    },
    icon: <AiGeneratedIcon noTooltip />,
    sx: { backgroundColor: OpossumColors.lightBlue },
  },
  deferred: {
    get label() {
      return text.auditingOptions.deferred;
    },
    icon: <AiGeneratedIcon noTooltip />,
    sx: { backgroundColor: OpossumColors.mediumOrange },
  },
  modified: {
    get label() {
      return text.aiReviewView.modified;
    },
    icon: <HumanModifiedIcon noTooltip />,
    sx: { backgroundColor: aiReviewDemo.humanStateColor },
  },
  resolved: {
    get label() {
      return aiReviewDemo.completed;
    },
    icon: <AiGeneratedIcon noTooltip sx={{ color: 'white !important' }} />,
    sx: {
      backgroundColor: OpossumColors.darkBlue,
      color: 'white',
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
  useTerminology();
  const tooltip =
    state === 'resolved'
      ? modified
        ? aiReviewDemo.completedEditedExplanation
        : aiReviewDemo.completedUnchangedExplanation
      : state === 'deferred' && modified
        ? text.aiReviewView.stateTooltips.deferredModified
        : text.aiReviewView.stateTooltips[state];
  return (
    <MuiTooltip title={tooltip} describeChild disableInteractive>
      <MuiChip
        size="small"
        {...statePresentation[state]}
        icon={
          modified ? (
            <HumanModifiedIcon
              noTooltip
              sx={
                state === 'resolved' ? { color: 'white !important' } : undefined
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
