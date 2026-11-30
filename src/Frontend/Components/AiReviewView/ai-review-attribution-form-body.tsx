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
import MuiTableHead from '@mui/material/TableHead';
import MuiTableRow from '@mui/material/TableRow';
import MuiTypography from '@mui/material/Typography';

import { text } from '../../../shared/text';
import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import {
  PACKAGE_FIELD_KEYS,
  PACKAGE_FIELD_METADATA,
} from '../AttributionForm/PackageAutocomplete/PackageAutocomplete';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';
import { AiReviewStateChip } from './ai-review-state-chip';
import { AttributionFieldValueEditor } from './attribution-field-value-editor';
import { type ReviewField, ReviewFieldRow } from './review-field-row';

function getPackageFields(): Array<ReviewField> {
  return PACKAGE_FIELD_KEYS.map((key) => ({
    key,
    label: PACKAGE_FIELD_METADATA[key].label,
  }));
}

function getLegalFields(firstParty: boolean | undefined): Array<ReviewField> {
  return firstParty
    ? [{ key: 'firstParty', label: text.attributionForm.attributionType }]
    : [
        { key: 'firstParty', label: text.attributionForm.attributionType },
        {
          key: 'copyright',
          label: text.attributionForm.copyright,
        },
        {
          key: 'licenseName',
          label: text.attributionColumn.licenseExpression,
        },
      ];
}

function ReviewSection({
  title,
  sectionId,
  fields,
  ...formProps
}: AttributionFormBodyProps & {
  title: string;
  sectionId: string;
  fields: Array<ReviewField>;
}) {
  const columnWidths = ['5%', '15%', '25%'];

  return (
    <MuiPaper component="section" variant="outlined" sx={classes.card}>
      <MuiTypography component="h2" variant="subtitle2" sx={classes.cardHeader}>
        {title}
      </MuiTypography>
      <MuiTable aria-label={title} size="small" sx={classes.table}>
        <colgroup>
          {columnWidths.map((width) => (
            <col key={width} style={{ width }} />
          ))}
          <col />
          <col />
        </colgroup>
        <MuiTableHead>
          <MuiTableRow>
            <MuiTableCell
              aria-label={text.aiReviewView.expandDetails}
              sx={classes.headCell}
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
        <MuiTableBody>
          {fields.map((field) => (
            <ReviewFieldRow
              key={field.key}
              field={field}
              sectionId={sectionId}
              {...formProps}
            />
          ))}
        </MuiTableBody>
      </MuiTable>
    </MuiPaper>
  );
}

export function AiReviewAttributionFormBody(props: AttributionFormBodyProps) {
  const { packageInfo } = props;
  return (
    <MuiStack key={packageInfo.id} spacing={3}>
      <ReviewSection
        title={text.attributionColumn.packageCoordinates}
        sectionId="package"
        fields={getPackageFields()}
        {...props}
      />
      <ReviewSection
        title={text.attributionColumn.legalInformation}
        sectionId="legal"
        fields={getLegalFields(packageInfo.firstParty)}
        {...props}
      />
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
          <AiReviewStateChip />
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
              multiline
              presentation="inline"
              {...props}
            />
          </MuiBox>
        </MuiBox>
      </MuiPaper>
    </MuiStack>
  );
}
