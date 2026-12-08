// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { useIsMutating } from '@tanstack/react-query';

const MUTATION_KEY_PREFIX = 'backend';
const NON_ATTRIBUTION_MUTATIONS = new Set(['updateRootBaseURL']);

/**
 * Whether any backend attribution mutation is currently pending.
 *
 * Attribution mutations can remap attribution UUIDs and invalidate
 * selection-related queries with `awaitRefetch`, so UI acting on
 * attributions or bulk selections must be blocked while they run.
 *
 * Mutations unrelated to attribution data (e.g. `updateRootBaseURL`)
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
