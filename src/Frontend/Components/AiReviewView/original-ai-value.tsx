// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import UndoIcon from '@mui/icons-material/Undo';
import MuiBox from '@mui/material/Box';
import MuiButton from '@mui/material/Button';

import type { AiFieldValue } from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';

export function OriginalAiValue({
  value,
  onRestore,
}: {
  value: AiFieldValue;
  onRestore?: () => void;
}) {
  const displayValue =
    typeof value === 'boolean'
      ? value
        ? text.packageLists.firstParty
        : text.filters.thirdParty
      : value || text.aiReviewView.emptyValue;

  return (
    <MuiBox
      component="section"
      aria-label={text.aiReviewView.originalAiValue}
      sx={classes.valueRow}
    >
      <MuiBox
        sx={[
          classes.detailValue,
          { flex: 1 },
          value === '' ? classes.emptyValue : {},
        ]}
      >
        {displayValue}
      </MuiBox>
      {onRestore && (
        <MuiButton
          size="small"
          startIcon={<UndoIcon />}
          sx={[classes.reviewAction, classes.originalAction]}
          onClick={onRestore}
        >
          <MuiBox component="span" sx={classes.reviewActionLabel}>
            {text.aiReviewView.restoreValue}
          </MuiBox>
        </MuiButton>
      )}
    </MuiBox>
  );
}
