// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiBox from '@mui/material/Box';

import { THIRD_PARTY_KEYS } from '../../../shared/attribution-comparison';
import type { AiReviewFields } from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import type {
  AttributionFormBodyProps,
  PackagePatch,
} from '../AttributionForm/attribution-form.types';
import { AttributionTypeField } from '../AttributionForm/attribution-type-field';
import { ReviewFieldRow } from './review-field-row';

export function AttributionTypeReviewRow({
  aiFields,
  ...formProps
}: AttributionFormBodyProps & {
  aiFields?: AiReviewFields;
}) {
  const { packageInfo, onEdit, onUpdate } = formProps;
  const originalValue = aiFields?.firstParty?.value ?? false;

  function applyAiLegalValues(patch: PackagePatch): PackagePatch {
    const aiFieldReviews = {
      ...(patch.aiFieldReviews ?? packageInfo.aiFieldReviews),
    };
    delete aiFieldReviews.copyright;
    delete aiFieldReviews.licenseName;
    return {
      ...patch,
      copyright: aiFields?.copyright?.value ?? '',
      licenseName: aiFields?.licenseName?.value ?? '',
      licenseText: undefined,
      aiFieldReviews,
    };
  }

  function changeAttributionType(firstParty: boolean) {
    void onEdit?.(() => {
      const hasAnyLegalValue = THIRD_PARTY_KEYS.some(
        (key) => !!packageInfo[key],
      );
      let patch: PackagePatch = { firstParty };
      if (
        !firstParty &&
        packageInfo.firstParty &&
        !hasAnyLegalValue &&
        aiFields
      ) {
        patch = applyAiLegalValues(patch);
      }
      onUpdate(patch);
    });
  }

  function restoreAttributionType() {
    void onEdit?.(() => {
      const reviews = packageInfo.aiFieldReviews;
      const isReviewed =
        reviews === undefined
          ? aiFields?.firstParty?.reviewed
          : reviews.firstParty;
      let patch: PackagePatch = { firstParty: originalValue };
      if (isReviewed) {
        const aiFieldReviews = { ...reviews };
        delete aiFieldReviews.firstParty;
        patch.aiFieldReviews = aiFieldReviews;
      }
      if (!originalValue && packageInfo.firstParty && aiFields) {
        patch = applyAiLegalValues(patch);
      }
      onUpdate(patch);
    });
  }

  return (
    <ReviewFieldRow
      field={{ key: 'firstParty', label: text.attributionForm.attributionType }}
      sectionId="legal"
      aiField={aiFields?.firstParty}
      originalValue={originalValue}
      onRestore={onEdit ? restoreAttributionType : undefined}
      {...formProps}
    >
      {onEdit ? (
        <MuiBox
          sx={{ display: 'flex' }}
          onClick={(event) => event.stopPropagation()}
        >
          <AttributionTypeField
            compact
            appearance="ai-review"
            value={packageInfo.firstParty}
            onChange={changeAttributionType}
          />
        </MuiBox>
      ) : packageInfo.firstParty ? (
        text.packageLists.firstParty
      ) : (
        text.filters.thirdParty
      )}
    </ReviewFieldRow>
  );
}
