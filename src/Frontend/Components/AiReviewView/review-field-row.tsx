// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import MuiBox from '@mui/material/Box';
import MuiIconButton from '@mui/material/IconButton';
import MuiTableCell from '@mui/material/TableCell';
import MuiTableRow from '@mui/material/TableRow';
import MuiTypography from '@mui/material/Typography';
import { Fragment, useState } from 'react';

import { text } from '../../../shared/text';
import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import { AttributionTypeField } from '../AttributionForm/attribution-type-field';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';
import { AiReviewStateChip } from './ai-review-state-chip';
import { AttributionFieldValueEditor } from './attribution-field-value-editor';
import type { ReviewFieldAttribute } from './review-field-input';

export interface ReviewField {
  key: Exclude<ReviewFieldAttribute, 'comment'> | 'firstParty';
  label: string;
}

export function ReviewFieldRow({
  field,
  sectionId,
  ...formProps
}: AttributionFormBodyProps & { field: ReviewField; sectionId: string }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = `${sectionId}-${field.key}-details`;
  const isEmpty =
    field.key !== 'firstParty' && !formProps.packageInfo[field.key];
  const toggle = () => setExpanded((current) => !current);

  function renderValue(multiline = false) {
    if (field.key === 'firstParty') {
      if (!formProps.onEdit) {
        return formProps.packageInfo.firstParty
          ? text.packageLists.firstParty
          : text.filters.thirdParty;
      }
      return (
        <MuiBox
          sx={{ display: 'flex' }}
          onClick={(event) => event.stopPropagation()}
        >
          <AttributionTypeField
            compact
            appearance="ai-review"
            value={formProps.packageInfo.firstParty}
            disabled={!formProps.onEdit}
            onChange={(firstParty) => {
              void formProps.onEdit?.(() => formProps.onUpdate({ firstParty }));
            }}
          />
        </MuiBox>
      );
    }
    return (
      <AttributionFieldValueEditor
        attribute={field.key}
        title={field.label}
        multiline={multiline}
        {...formProps}
      />
    );
  }

  return (
    <>
      <MuiTableRow
        hover
        selected={expanded}
        onClick={toggle}
        sx={{ cursor: 'pointer' }}
      >
        <MuiTableCell sx={classes.chevronCell}>
          <MuiIconButton
            aria-label={
              expanded
                ? text.aiReviewView.collapseField(field.label)
                : text.aiReviewView.expandField(field.label)
            }
            aria-expanded={expanded}
            aria-controls={detailsId}
            size="small"
            sx={{ p: 0 }}
            onClick={(event) => {
              event.stopPropagation();
              toggle();
            }}
          >
            {expanded ? (
              <KeyboardArrowDownIcon fontSize="small" />
            ) : (
              <KeyboardArrowRightIcon fontSize="small" />
            )}
          </MuiIconButton>
        </MuiTableCell>
        <MuiTableCell sx={classes.cell}>
          <AiReviewStateChip />
        </MuiTableCell>
        <MuiTableCell sx={classes.fieldCell}>{field.label}</MuiTableCell>
        <MuiTableCell sx={classes.cell}>{renderValue()}</MuiTableCell>
        <MuiTableCell sx={classes.cell}>
          <MuiBox component="span" sx={classes.emptyValue}>
            —
          </MuiBox>
        </MuiTableCell>
      </MuiTableRow>
      {expanded && (
        <MuiTableRow id={detailsId}>
          <MuiTableCell colSpan={5} sx={classes.detailCell}>
            <MuiBox sx={classes.detailGrid}>
              <MuiTypography sx={classes.detailLabel}>
                {text.aiReviewView.value}
              </MuiTypography>
              <MuiBox
                sx={[
                  classes.detailValueCell,
                  classes.detailValue,
                  isEmpty ? classes.emptyValue : {},
                ]}
              >
                {renderValue(true)}
              </MuiBox>
              {[text.aiReviewView.reason, text.aiReviewView.details].map(
                (label) => (
                  <Fragment key={label}>
                    <MuiTypography sx={classes.detailLabel}>
                      {label}
                    </MuiTypography>
                    <MuiTypography
                      sx={[
                        classes.detailValueCell,
                        classes.detailValue,
                        classes.emptyValue,
                      ]}
                    >
                      —
                    </MuiTypography>
                  </Fragment>
                ),
              )}
            </MuiBox>
          </MuiTableCell>
        </MuiTableRow>
      )}
    </>
  );
}
