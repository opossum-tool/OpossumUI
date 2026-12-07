// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import UndoIcon from '@mui/icons-material/Undo';
import MuiBox from '@mui/material/Box';
import MuiButton from '@mui/material/Button';

import type {
  AiFieldValue,
  AiReviewSupportedField,
} from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';

export function OriginalAiValue({
  field,
  value,
  onEdit,
  onUpdate,
}: Pick<AttributionFormBodyProps, 'onEdit' | 'onUpdate'> & {
  field: AiReviewSupportedField;
  value?: AiFieldValue;
}) {
  const originalValue = value ?? (field === 'firstParty' ? false : '');
  const displayValue =
    typeof originalValue === 'boolean'
      ? originalValue
        ? text.packageLists.firstParty
        : text.filters.thirdParty
      : originalValue || text.aiReviewView.emptyValue;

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
          originalValue === '' ? classes.emptyValue : {},
        ]}
      >
        {displayValue}
      </MuiBox>
      {onEdit && (
        <MuiButton
          size="small"
          startIcon={<UndoIcon />}
          sx={[classes.reviewAction, classes.originalAction]}
          onClick={() => {
            void onEdit(() => {
              onUpdate(
                field === 'firstParty'
                  ? { firstParty: Boolean(originalValue) }
                  : { [field]: originalValue },
              );
            });
          }}
        >
          <MuiBox component="span" sx={classes.reviewActionLabel}>
            {text.aiReviewView.restoreValue}
          </MuiBox>
        </MuiButton>
      )}
    </MuiBox>
  );
}
