// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import CheckIcon from '@mui/icons-material/Check';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import UndoIcon from '@mui/icons-material/Undo';
import MuiBox from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import MuiIconButton from '@mui/material/IconButton';
import MuiLink from '@mui/material/Link';
import MuiTableCell from '@mui/material/TableCell';
import MuiTableRow from '@mui/material/TableRow';
import MuiTypography from '@mui/material/Typography';
import { useState } from 'react';
import Markdown, { type Components } from 'react-markdown';

import type {
  AiReviewField,
  AiReviewSupportedField,
} from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import type {
  AttributionFormBodyProps,
  PackagePatch,
} from '../AttributionForm/attribution-form.types';
import { AttributionTypeField } from '../AttributionForm/attribution-type-field';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';
import { getAiReviewState } from './ai-review-state';
import { AiReviewStateChip } from './ai-review-state-chip';
import { AttributionFieldValueEditor } from './attribution-field-value-editor';
import { OriginalAiValue } from './original-ai-value';

export interface ReviewField {
  key: AiReviewSupportedField;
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
  const detailsId = `${sectionId}-${field.key}-details`;
  const currentValue = formProps.packageInfo[field.key];
  const reviews = formProps.packageInfo.aiFieldReviews;
  const isReviewed =
    reviews === undefined ? aiField?.reviewed : reviews[field.key];
  const { state, modified } = getAiReviewState(
    { ...aiField, reviewed: isReviewed },
    currentValue,
    formProps.packageInfo.aiStatus?.isLegacy,
  );
  const isEmpty =
    field.key !== 'firstParty' && !formProps.packageInfo[field.key];
  const summaryReason = modified ? undefined : aiField?.reason;
  const summaryDivider = expanded ? classes.expandedSummaryCell : {};
  const rowTint =
    state === 'deferred'
      ? {
          collapsed: classes.deferredRow,
          expanded: classes.expandedDeferredRow,
        }
      : modified
        ? {
            collapsed: classes.modifiedRow,
            expanded: classes.expandedModifiedRow,
          }
        : undefined;
  const toggleExpanded = () => setExpanded((current) => !current);

  function getFieldReviewPatch(reviewed: boolean): PackagePatch {
    const aiFieldReviews = { ...reviews };
    if (reviewed) {
      aiFieldReviews[field.key] = true;
    } else {
      delete aiFieldReviews[field.key];
    }
    return { aiFieldReviews };
  }

  function toggleReview() {
    void formProps.onEdit?.(() => {
      formProps.onUpdate(getFieldReviewPatch(!isReviewed));
    });
  }

  function restoreOriginalValue(valuePatch: PackagePatch) {
    if (!isReviewed) {
      formProps.onUpdate(valuePatch);
      return;
    }
    formProps.onUpdate({ ...valuePatch, ...getFieldReviewPatch(false) });
  }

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
        onClick={toggleExpanded}
        sx={[
          classes.summaryRow,
          expanded
            ? (rowTint?.expanded ?? classes.expandedRow)
            : (rowTint?.collapsed ?? {}),
        ]}
      >
        <MuiTableCell sx={[classes.chevronCell, summaryDivider]}>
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
              toggleExpanded();
            }}
          >
            {expanded ? (
              <KeyboardArrowDownIcon fontSize="small" />
            ) : (
              <KeyboardArrowRightIcon fontSize="small" />
            )}
          </MuiIconButton>
        </MuiTableCell>
        <MuiTableCell sx={[classes.cell, summaryDivider]}>
          <AiReviewStateChip state={state} modified={modified} />
        </MuiTableCell>
        <MuiTableCell sx={[classes.fieldCell, summaryDivider]}>
          {field.label}
        </MuiTableCell>
        <MuiTableCell sx={[classes.cell, summaryDivider]}>
          {renderValue()}
        </MuiTableCell>
        <MuiTableCell sx={[classes.cell, summaryDivider]}>
          <MuiBox
            component="span"
            sx={[
              classes.summaryValue,
              !summaryReason ? classes.emptyValue : {},
            ]}
          >
            {summaryReason || text.aiReviewView.emptyValue}
          </MuiBox>
        </MuiTableCell>
      </MuiTableRow>
      {expanded && (
        <MuiTableRow id={detailsId} sx={rowTint?.collapsed}>
          <MuiTableCell colSpan={5} sx={classes.detailCell}>
            <MuiBox sx={classes.detailGrid}>
              <MuiBox sx={[classes.detailSection, modified ? { pb: 1 } : {}]}>
                <MuiTypography sx={classes.detailLabel}>
                  {text.aiReviewView.value}
                </MuiTypography>
                <MuiBox sx={[classes.detailValueCell, classes.valueRow]}>
                  <MuiBox
                    sx={[
                      classes.detailValue,
                      { flex: 1 },
                      isEmpty ? classes.emptyValue : {},
                    ]}
                  >
                    {renderValue(true)}
                  </MuiBox>
                  {aiField?.deferred && formProps.onEdit && (
                    <MuiButton
                      size="small"
                      variant={isReviewed ? 'text' : 'contained'}
                      disableElevation
                      startIcon={isReviewed ? <UndoIcon /> : <CheckIcon />}
                      sx={[
                        classes.reviewAction,
                        isReviewed
                          ? classes.undoReviewAction
                          : classes.markReviewedAction,
                      ]}
                      onClick={toggleReview}
                    >
                      <MuiBox component="span" sx={classes.reviewActionLabel}>
                        {isReviewed
                          ? text.aiReviewView.undoReview
                          : text.aiReviewView.markReviewed}
                      </MuiBox>
                    </MuiButton>
                  )}
                </MuiBox>
              </MuiBox>
              <MuiBox
                component="section"
                aria-labelledby={
                  modified ? `${detailsId}-suggestion` : undefined
                }
                aria-label={
                  !modified ? text.aiReviewView.originalAiSuggestion : undefined
                }
                sx={classes.suggestionSection}
              >
                {modified && (
                  <MuiBox sx={classes.suggestionHeader}>
                    <MuiTypography
                      component="h3"
                      id={`${detailsId}-suggestion`}
                      sx={classes.suggestionHeading}
                    >
                      <MuiBox
                        component="span"
                        sx={classes.suggestionHeadingText}
                      >
                        {text.aiReviewView.originalAiSuggestion}
                      </MuiBox>
                    </MuiTypography>
                  </MuiBox>
                )}
                <MuiBox
                  sx={[
                    classes.detailSection,
                    modified ? classes.originalSuggestionBody : { pt: 0 },
                  ]}
                >
                  {modified && (
                    <>
                      <MuiTypography sx={classes.detailLabel}>
                        {text.aiReviewView.value}
                      </MuiTypography>
                      <MuiBox sx={classes.detailValueCell}>
                        <OriginalAiValue
                          field={field.key}
                          value={aiField?.value}
                          onEdit={formProps.onEdit}
                          onUpdate={restoreOriginalValue}
                        />
                      </MuiBox>
                    </>
                  )}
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
                    {aiField?.reason || text.aiReviewView.emptyValue}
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
                      text.aiReviewView.emptyValue
                    )}
                  </MuiBox>
                </MuiBox>
              </MuiBox>
            </MuiBox>
          </MuiTableCell>
        </MuiTableRow>
      )}
    </>
  );
}
