// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import {
  type AttributionContent,
  THIRD_PARTY_KEYS,
} from './attribution-comparison';
import type { AiFieldValue, AiReviewSupportedField } from './shared-types';

export const AI_REVIEW_FILTERS = [
  'all',
  'deferred',
  'needsFollowUp',
  'humanModified',
  'fullyResolved',
] as const;

export type AiReviewFilter = (typeof AI_REVIEW_FILTERS)[number];

export type AiReviewCounts = Record<AiReviewFilter, number>;

/** Missing values mean empty text or third-party, including omitted AI metadata. */
export function isAiFieldModified(
  current: AiFieldValue | undefined,
  original: AiFieldValue | undefined,
): boolean {
  const empty =
    typeof current === 'boolean' || typeof original === 'boolean' ? false : '';
  return (current ?? empty) !== (original ?? empty);
}

/** Legal fields are not applicable to first-party attributions. */
export function isAiAttributionFieldModified(
  content: AttributionContent,
  fieldName: AiReviewSupportedField,
  original: AiFieldValue | undefined,
): boolean {
  return (
    !(content.firstParty && THIRD_PARTY_KEYS.includes(fieldName)) &&
    isAiFieldModified(content[fieldName], original)
  );
}
