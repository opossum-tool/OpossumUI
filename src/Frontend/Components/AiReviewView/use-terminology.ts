// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { useSyncExternalStore } from 'react';

import {
  getTerminologyOption,
  subscribeToTerminology,
} from '../../../shared/ai-review-demo';

export function useTerminology() {
  return useSyncExternalStore(subscribeToTerminology, getTerminologyOption);
}
