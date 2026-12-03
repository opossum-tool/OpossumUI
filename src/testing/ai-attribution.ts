// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { AttributionContent } from '../shared/attribution-comparison';
import {
  AI_REVIEW_SUPPORTED_FIELDS,
  type AiAttributes,
} from '../shared/shared-types';

/** Capture generated fixture values as the original AI baseline. */
export function getAiOriginalFields(
  attribution: AttributionContent,
): NonNullable<AiAttributes['fields']> {
  return Object.fromEntries(
    AI_REVIEW_SUPPORTED_FIELDS.map((key) => [key, { value: attribution[key] }]),
  );
}
