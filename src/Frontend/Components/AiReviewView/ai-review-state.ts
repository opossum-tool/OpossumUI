// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { AiReviewField } from '../../../shared/shared-types';

export type AiReviewState = 'aiGenerated' | 'deferred';

export function getAiReviewState(field?: AiReviewField): AiReviewState {
  return field?.deferred ? 'deferred' : 'aiGenerated';
}
