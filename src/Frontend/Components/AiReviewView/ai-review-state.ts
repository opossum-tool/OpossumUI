// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { isAiFieldModified } from '../../../shared/ai-review';
import type { AiFieldValue, AiReviewField } from '../../../shared/shared-types';

export type AiReviewState =
  'aiGenerated' | 'modified' | 'deferred' | 'reviewed';

export function getAiReviewState(
  field?: AiReviewField,
  currentValue?: AiFieldValue,
  isLegacy = false,
): { state: AiReviewState; modified: boolean } {
  const modified = !isLegacy && isAiFieldModified(currentValue, field?.value);
  const state = field?.reviewed
    ? 'reviewed'
    : field?.deferred
      ? 'deferred'
      : modified
        ? 'modified'
        : 'aiGenerated';
  return { state, modified };
}
