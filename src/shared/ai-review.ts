// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { THIRD_PARTY_KEYS } from './attribution-comparison';
import type { AiFieldKey, CommonPackageInfo } from './shared-types';

export const AI_REVIEW_FILTERS = [
  'all',
  'deferred',
  'needsFollowUp',
  'humanModified',
  'fullyResolved',
] as const;

export type AiReviewFilter = (typeof AI_REVIEW_FILTERS)[number];

export type AiReviewCounts = Record<AiReviewFilter, number>;

/** Missing originals are unknown; a known empty original is comparable. */
export function isAiFieldModified(
  current: string | undefined,
  original: string | undefined,
): boolean {
  return original !== undefined && (current ?? '') !== original;
}

/** Legal fields are not applicable to first-party attributions. */
export function isAiAttributionFieldModified(
  content: Pick<CommonPackageInfo, AiFieldKey | 'firstParty'>,
  fieldName: AiFieldKey,
  original: string | undefined,
): boolean {
  return (
    !(content.firstParty && THIRD_PARTY_KEYS.includes(fieldName)) &&
    isAiFieldModified(content[fieldName], original)
  );
}
