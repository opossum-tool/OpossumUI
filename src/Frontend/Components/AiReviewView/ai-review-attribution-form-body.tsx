// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiBox from '@mui/material/Box';
import MuiPaper from '@mui/material/Paper';
import MuiStack from '@mui/material/Stack';
import MuiTable from '@mui/material/Table';
import MuiTableBody from '@mui/material/TableBody';
import MuiTableCell from '@mui/material/TableCell';
import MuiTableContainer from '@mui/material/TableContainer';
import MuiTableHead from '@mui/material/TableHead';
import MuiTableRow from '@mui/material/TableRow';
import MuiTypography from '@mui/material/Typography';
import type { ReactNode } from 'react';

import type { AiReviewFields } from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import {
  PACKAGE_FIELD_KEYS,
  PACKAGE_FIELD_METADATA,
} from '../AttributionForm/PackageAutocomplete/PackageAutocomplete';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';
import { AiReviewStateChip } from './ai-review-state-chip';
import { AttributionFieldValueEditor } from './attribution-field-value-editor';
import { AttributionTypeReviewRow } from './attribution-type-review-row';
import { TextReviewRow } from './review-field-row';

function getPackageFields() {
  return PACKAGE_FIELD_KEYS.map((key) => ({
    key,
    label: PACKAGE_FIELD_METADATA[key].label,
  }));
}

function ReviewSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <MuiPaper component="section" variant="outlined" sx={classes.card}>
      <MuiTypography component="h2" variant="subtitle2" sx={classes.cardHeader}>
        {title}
      </MuiTypography>
      <MuiTableContainer>
        <MuiTable aria-label={title} size="small" sx={classes.table}>
          <MuiTableHead>
            <MuiTableRow>
              <MuiTableCell
                aria-label={text.aiReviewView.expandDetails}
                sx={[classes.headCell, classes.chevronCell]}
              />
              {[
                text.aiReviewView.state,
                text.aiReviewView.field,
                text.aiReviewView.value,
                text.aiReviewView.reason,
              ].map((label) => (
                <MuiTableCell key={label} scope="col" sx={classes.headCell}>
                  {label}
                </MuiTableCell>
              ))}
            </MuiTableRow>
          </MuiTableHead>
          <MuiTableBody>{children}</MuiTableBody>
        </MuiTable>
      </MuiTableContainer>
    </MuiPaper>
  );
}

function LegalInformationSection({
  aiReviewFields: aiFields,
  ...formProps
}: AiReviewAttributionFormBodyProps) {
  return (
    <ReviewSection title={text.attributionColumn.legalInformation}>
      <AttributionTypeReviewRow aiFields={aiFields} {...formProps} />
      {!formProps.packageInfo.firstParty && (
        <>
          <TextReviewRow
            field={{ key: 'copyright', label: text.attributionForm.copyright }}
            sectionId="legal"
            aiField={aiFields?.copyright}
            {...formProps}
          />
          <TextReviewRow
            field={{
              key: 'licenseName',
              label: text.attributionColumn.licenseExpression,
            }}
            sectionId="legal"
            aiField={aiFields?.licenseName}
            {...formProps}
          />
        </>
      )}
    </ReviewSection>
  );
}

export interface AiReviewAttributionFormBodyProps extends AttributionFormBodyProps {
  aiReviewFields?: AiReviewFields;
}

export function AiReviewAttributionFormBody(
  props: AiReviewAttributionFormBodyProps,
) {
  const { packageInfo, aiReviewFields: aiFields } = props;
  return (
    <MuiStack key={packageInfo.id} spacing={3}>
      <ReviewSection title={text.attributionColumn.packageCoordinates}>
        {getPackageFields().map((field) => (
          <TextReviewRow
            key={field.key}
            field={field}
            sectionId="package"
            aiField={aiFields?.[field.key]}
            {...props}
          />
        ))}
      </ReviewSection>
      <LegalInformationSection {...props} />
      <MuiPaper
        aria-label={text.attributionForm.comment}
        component="section"
        variant="outlined"
        sx={classes.card}
      >
        <MuiStack
          direction="row"
          spacing={2}
          sx={[classes.cardHeader, { alignItems: 'center' }]}
        >
          <MuiTypography component="h2" variant="subtitle2">
            {text.attributionForm.comment}
          </MuiTypography>
          <AiReviewStateChip state="aiGenerated" />
        </MuiStack>
        <MuiBox sx={{ p: 2 }}>
          <MuiBox
            sx={[
              classes.detailValue,
              !packageInfo.comment ? classes.emptyValue : {},
            ]}
          >
            <AttributionFieldValueEditor
              attribute="comment"
              title={text.attributionForm.comment}
              presentation="inline"
              {...props}
            />
          </MuiBox>
        </MuiBox>
      </MuiPaper>
    </MuiStack>
  );
}
