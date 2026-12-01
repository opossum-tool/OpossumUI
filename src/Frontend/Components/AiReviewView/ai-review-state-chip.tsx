// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiChip, { type ChipProps } from '@mui/material/Chip';

import { text } from '../../../shared/text';
import { OpossumColors } from '../../shared-styles';
import { AiGeneratedIcon, DeferredIcon } from '../Icons/Icons';
import type { AiReviewState } from './ai-review-state';

const statePresentation = {
  aiGenerated: {
    label: text.aiReviewView.aiGenerated,
    icon: <AiGeneratedIcon noTooltip />,
    sx: { backgroundColor: OpossumColors.lightBlue },
  },
  deferred: {
    label: text.auditingOptions.deferred,
    icon: (
      <DeferredIcon
        noTooltip
        sx={{ color: `${OpossumColors.black} !important` }}
      />
    ),
    sx: { backgroundColor: OpossumColors.mediumOrange },
  },
} satisfies Record<AiReviewState, Pick<ChipProps, 'label' | 'icon' | 'sx'>>;

export function AiReviewStateChip({ state }: { state: AiReviewState }) {
  return <MuiChip size="small" {...statePresentation[state]} />;
}
