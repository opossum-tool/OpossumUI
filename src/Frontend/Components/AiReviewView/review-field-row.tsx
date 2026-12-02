// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import MuiBox from '@mui/material/Box';
import MuiIconButton from '@mui/material/IconButton';
import MuiLink from '@mui/material/Link';
import MuiTableCell from '@mui/material/TableCell';
import MuiTableRow from '@mui/material/TableRow';
import MuiTypography from '@mui/material/Typography';
import { useState } from 'react';
import Markdown, { type Components } from 'react-markdown';

import {
  exampleAttributions,
  exampleResolvedFields,
} from '../../../shared/ai-review-demo';
import type { AiReviewField } from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import { AttributionTypeField } from '../AttributionForm/attribution-type-field';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';
import { getAiReviewState } from './ai-review-state';
import { AiReviewStateChip } from './ai-review-state-chip';
import { AttributionFieldValueEditor } from './attribution-field-value-editor';
import type { ReviewFieldAttribute } from './review-field-input';
import { useTerminology } from './use-terminology';

export interface ReviewField {
  key: Exclude<ReviewFieldAttribute, 'comment'> | 'firstParty';
  label: string;
}

const markdownComponents: Components = {
  a: ({ href, children }) => (
    <MuiLink
      href={href}
      onClick={(event) => {
        event.preventDefault();
        if (href) {
          void window.electronAPI.openLink(href);
        }
      }}
    >
      {children}
    </MuiLink>
  ),
};

export function ReviewFieldRow({
  field,
  sectionId,
  aiField,
  ...formProps
}: AttributionFormBodyProps & {
  field: ReviewField;
  sectionId: string;
  aiField?: AiReviewField;
}) {
  const [expanded, setExpanded] = useState(false);
  useTerminology();
  const detailsId = `${sectionId}-${field.key}-details`;
  const currentValue = formProps.packageInfo[field.key];
  const { state, modified } = getAiReviewState(aiField, currentValue);
  const resolvedExample =
    !!exampleAttributions[formProps.packageInfo.id] &&
    exampleResolvedFields.includes(field.key);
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
          <AiReviewStateChip
            state={resolvedExample ? 'resolved' : state}
            modified={modified}
          />
        </MuiTableCell>
        <MuiTableCell sx={classes.fieldCell}>{field.label}</MuiTableCell>
        <MuiTableCell sx={classes.cell}>{renderValue()}</MuiTableCell>
        <MuiTableCell sx={classes.cell}>
          <MuiBox
            component="span"
            sx={[
              classes.summaryValue,
              !aiField?.reason ? classes.emptyValue : {},
            ]}
          >
            {aiField?.reason || '—'}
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
              <MuiTypography sx={classes.detailLabel}>
                {text.aiReviewView.reason}
              </MuiTypography>
              <MuiTypography
                sx={[
                  classes.detailValueCell,
                  classes.detailValue,
                  !aiField?.reason ? classes.emptyValue : {},
                ]}
              >
                {aiField?.reason || '—'}
              </MuiTypography>
              <MuiTypography sx={classes.detailLabel}>
                {text.aiReviewView.details}
              </MuiTypography>
              <MuiBox
                sx={[
                  classes.detailValueCell,
                  classes.detailValue,
                  aiField?.details ? classes.markdown : classes.emptyValue,
                ]}
              >
                {aiField?.details ? (
                  <Markdown components={markdownComponents} skipHtml>
                    {aiField.details}
                  </Markdown>
                ) : (
                  '—'
                )}
              </MuiBox>
            </MuiBox>
          </MuiTableCell>
        </MuiTableRow>
      )}
    </>
  );
}
