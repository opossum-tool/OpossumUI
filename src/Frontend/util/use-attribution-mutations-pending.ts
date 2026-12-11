// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { useIsMutating } from '@tanstack/react-query';

import { MUTATION_KEY_PREFIX } from './backendClient';

// Backend mutations that do not touch attribution data. Keep in sync with
// src/ElectronBackend/api/mutations.ts when new non-attribution mutations
// are added.
const NON_ATTRIBUTION_MUTATIONS = new Set(['updateRootBaseURL']);

/**
 * Whether any backend attribution mutation is currently pending.
 *
 * Attribution mutations can remap attribution UUIDs and invalidate
 * selection-related queries with `awaitRefetch`, so UI acting on
 * attributions or bulk selections must be blocked while they run.
 *
 * Mutations unrelated to attribution data (see NON_ATTRIBUTION_MUTATIONS)
 * and frontend-local mutations without a backend key (e.g. package
 * enrichment) are ignored.
 */
export function useAreAttributionMutationsPending(): boolean {
  return (
    useIsMutating({
      predicate: (mutation) => {
        const [prefix, name] = mutation.options.mutationKey ?? [];
        return (
          prefix === MUTATION_KEY_PREFIX &&
          typeof name === 'string' &&
          !NON_ATTRIBUTION_MUTATIONS.has(name)
        );
      },
    }) > 0
  );
}
