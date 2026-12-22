// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { createContext, use } from 'react';

interface EmbeddedOptionActivation {
  onPopupOpenChange?: (open: boolean) => void;
}

export const EmbeddedOptionActivationContext = createContext<
  EmbeddedOptionActivation | undefined
>(undefined);

export function useEmbeddedOptionActivation() {
  return use(EmbeddedOptionActivationContext);
}
