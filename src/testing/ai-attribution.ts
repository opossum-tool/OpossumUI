// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import {
  AI_FIELD_KEYS,
  type AiAttributes,
  type AiFieldKey,
  type CommonPackageInfo,
} from '../shared/shared-types';

/** Capture generated fixture values as the original AI baseline. */
export function getAiOriginalFields(
  attribution: Pick<CommonPackageInfo, AiFieldKey>,
): NonNullable<AiAttributes['fields']> {
  return Object.fromEntries(
    AI_FIELD_KEYS.map((key) => [key, { value: attribution[key] }]),
  );
}
