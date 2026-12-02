// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { skipToken } from '@tanstack/react-query';

import { useAppSelector } from '../../state/hooks';
import {
  getSelectedAttributionId,
  getSelectedResourceId,
} from '../../state/selectors/resource-selectors';
import { backend } from '../../util/backendClient';
import { AttributionDetails } from '../AttributionDetails/AttributionDetails';
import { AiReviewAttributionFormBody } from './ai-review-attribution-form-body';

export function AiReviewAttributionDetails() {
  const attributionId = useAppSelector(getSelectedAttributionId);
  const resourceId = useAppSelector(getSelectedResourceId);
  const aiReviewFieldsQuery = backend.getAiReviewFields.useQuery(
    attributionId ? { attributionUuid: attributionId } : skipToken,
  );

  if (aiReviewFieldsQuery.isError) {
    return null;
  }

  return (
    <AttributionDetails
      selection={{ attributionId, resourceId, isPending: false }}
      formDataQuery={aiReviewFieldsQuery}
      renderFormBody={(props, aiFields) => (
        <AiReviewAttributionFormBody {...props} aiReviewFields={aiFields} />
      )}
    />
  );
}
