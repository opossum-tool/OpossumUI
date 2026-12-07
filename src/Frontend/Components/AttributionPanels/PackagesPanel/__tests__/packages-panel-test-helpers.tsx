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
// useAttributionPages result. Behavior that needs no such control (sorting,
// select-all basics, selection through real navigation, tab switching) is
// covered by integration tests in src/integration-tests instead.
export function mockAttributions(
  attributions: Attributions,
  visibleAttributions: Attributions = attributions,
  scopeByRelation = true,
  navigationRelation: Relation = 'resource',
  loading = false,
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
    navigationIsSuccess: visibleAttributions !== attributions,
    navigationResult:
      visibleAttributions !== attributions
        ? {
            found: true,
            targetRelation: navigationRelation,
            prefix: {
              attributions,
              offset: 0,
              limit: 200,
              hasNextPage: false,
            },
          }
        : undefined,
    navigationAttributions:
      visibleAttributions !== attributions ? attributions : {},
    navigationRelation:
      visibleAttributions !== attributions ? navigationRelation : null,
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
  navigationRelation,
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
  navigationRelation?: Relation;
  external?: boolean;
  selectedAttributionIsExternal?: boolean;
  useAttributionFilters?: UseAttributionFilters;
}) {
  mockAttributions(
    attributions,
    visibleAttributions,
    scopeByRelation,
    navigationRelation,
  );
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
    navigationRelation,
  }: {
    external?: boolean;
    visibleAttributions?: Attributions;
    navigationRelation?: Relation;
  } = {},
) {
  mockAttributions(attributions, visibleAttributions, true, navigationRelation);
  vi.mocked(useSelectedAttributionIsExternal).mockReturnValue(external);
  rerender(packagesPanelElement(() => null, { external }));
}
