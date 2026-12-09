// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { ReactElement, ReactNode } from 'react';

import type {
  Attributions,
  ParsedFileContent,
  Relation,
} from '../../../../../shared/shared-types';
import type { Action } from '../../../../state/configure-store';
import {
  initialAttributionFilters,
  type UseAttributionFilters,
} from '../../../../state/variables/use-filters';
import { renderComponent } from '../../../../test-helpers/render';
import { useAuditAttributionsList } from '../../../../util/use-audit-attributions-list';
import { useSelectedAttributionIsExternal } from '../../../../util/use-selected-attribution';
import {
  PackagesPanel,
  type PackagesPanelChildrenProps,
} from '../PackagesPanel';

// Shared setup for the PackagesPanel unit tests. The vi.mock declarations
// themselves must stay in each test file (Vitest hoists them), everything
// else that is identical across the suites lives here.
//
// mockAttributions hand-crafts the return shape of useAuditAttributionsList,
// mirroring backend.listAttributionRelationCounts.useQuery plus the
// useAttributionPages result. Passing `navigation` makes the mock report the
// result of a completed navigation targeting the given relation, with the
// full `attributions` set as its result and `visibleAttributions` as the
// currently rendered page.
export function mockAttributions(
  attributions: Attributions,
  {
    visibleAttributions = attributions,
    scopeByRelation = true,
    loading = false,
    navigation = null,
  }: {
    visibleAttributions?: Attributions;
    scopeByRelation?: boolean;
    loading?: boolean;
    navigation?: { relation: Relation } | null;
  } = {},
) {
  const relationCounts = Object.values(attributions).reduce<
    Partial<Record<Relation, { visibleCount: number; editableCount: number }>>
  >((counts, attribution) => {
    const relation = attribution.relation ?? 'unrelated';
    const current = counts[relation] ?? { visibleCount: 0, editableCount: 0 };
    current.visibleCount += 1;
    if (attribution.resourceAccess !== 'readonly') {
      current.editableCount += 1;
    }
    counts[relation] = current;
    return counts;
  }, {});
  const navigationResult = navigation
    ? {
        found: true,
        targetRelation: navigation.relation,
        prefix: {
          attributions,
          offset: 0,
          limit: 200,
          hasNextPage: false,
        },
      }
    : undefined;
  vi.mocked(useAuditAttributionsList).mockImplementation(({ relation }) => ({
    attributions: scopeByRelation
      ? Object.fromEntries(
          Object.entries(visibleAttributions).filter(
            ([, attribution]) =>
              (attribution.relation ?? 'unrelated') === relation,
          ),
        )
      : visibleAttributions,
    loading,
    relationCounts,
    isError: false,
    isSuccess: true,
    hasNextPage: false,
    isFetching: loading,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(() => Promise.resolve()),
    nextPageError: null,
    resultSetKey: 'result-set',
    targetIndex: undefined,
    navigationLoading: false,
    navigationFetching: false,
    navigationIsError: false,
    navigationIsSuccess: navigation !== null,
    navigationResult,
    navigationAttributions: navigation !== null ? attributions : {},
    navigationRelation: navigation !== null ? navigation.relation : null,
  }));
}

export function packagesPanelElement(
  children: (props: PackagesPanelChildrenProps) => ReactNode,
  {
    external = false,
    // eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- matches the component prop name
    useAttributionFilters = () => [initialAttributionFilters, vi.fn()],
  }: {
    external?: boolean;
    useAttributionFilters?: UseAttributionFilters;
  } = {},
) {
  return (
    <PackagesPanel
      external={external}
      filterOptions={[]}
      renderActions={() => null}
      testId={'packages-panel'}
      useAttributionFilters={useAttributionFilters}
    >
      {children}
    </PackagesPanel>
  );
}

export async function renderPackagesPanel({
  attributions,
  visibleAttributions,
  children,
  actions,
  data,
  scopeByRelation,
  navigation,
  external = false,
  selectedAttributionIsExternal = external,
  useAttributionFilters,
}: {
  attributions: Attributions;
  visibleAttributions?: Attributions;
  children?: (props: PackagesPanelChildrenProps) => ReactNode;
  actions?: Array<Action>;
  data?: ParsedFileContent;
  scopeByRelation?: boolean;
  navigation?: { relation: Relation } | null;
  external?: boolean;
  selectedAttributionIsExternal?: boolean;
  useAttributionFilters?: UseAttributionFilters;
}) {
  mockAttributions(attributions, {
    visibleAttributions,
    scopeByRelation,
    navigation,
  });
  vi.mocked(useSelectedAttributionIsExternal).mockReturnValue(
    selectedAttributionIsExternal,
  );
  return renderComponent(
    packagesPanelElement(children ?? (() => null), {
      external,
      useAttributionFilters,
    }),
    { actions, data },
  );
}

export function rerenderPackagesPanel(
  rerender: (ui: ReactElement) => void,
  attributions: Attributions,
  {
    external = false,
    visibleAttributions = attributions,
    navigation = null,
  }: {
    external?: boolean;
    visibleAttributions?: Attributions;
    navigation?: { relation: Relation } | null;
  } = {},
) {
  mockAttributions(attributions, { visibleAttributions, navigation });
  vi.mocked(useSelectedAttributionIsExternal).mockReturnValue(external);
  rerender(packagesPanelElement(() => null, { external }));
}
