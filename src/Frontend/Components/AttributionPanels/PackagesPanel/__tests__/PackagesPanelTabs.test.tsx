// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { act, screen, waitFor } from '@testing-library/react';

import type { Relation } from '../../../../../shared/shared-types';
import { text } from '../../../../../shared/text';
import { faker } from '../../../../../testing/Faker';
import {
  expectSelectedTabIs,
  expectTabsNotShown,
  expectTabsShown,
  PACKAGES_PANEL,
  selectTab,
} from '../../../../../testing/ui';
import {
  setSelectedAttributionId,
  setSelectedResourceId,
} from '../../../../state/actions/resource-actions/audit-view-simple-actions';
import { openResourceInResourceBrowser } from '../../../../state/actions/resource-actions/navigation-actions';
import { renderComponent } from '../../../../test-helpers/render';
import { useAuditAttributionsList } from '../../../../util/use-audit-attributions-list';
import { useSelectedAttributionIsExternal } from '../../../../util/use-selected-attribution';
import type { PackagesPanelChildrenProps } from '../PackagesPanel';
import {
  mockAttributions,
  packagesPanelElement,
  renderPackagesPanel,
  rerenderPackagesPanel,
} from './packages-panel-test-helpers';

vi.mock('../../../../util/use-audit-attributions-list', () => ({
  useAuditAttributionsList: vi.fn(),
}));

vi.mock('../../../../util/use-selected-attribution', () => ({
  useSelectedAttributionIsExternal: vi.fn(),
}));

describe('PackagesPanel tabs', () => {
  it('shows tabs corresponding to available attributions', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
    });

    await expectTabsShown(PACKAGES_PANEL, ['resource', 'unrelated']);
    await expectTabsNotShown(PACKAGES_PANEL, ['children']);
    await expectSelectedTabIs(PACKAGES_PANEL, 'resource');
  });

  it('switches tabs', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
    });

    await selectTab(PACKAGES_PANEL, 'unrelated');

    await expectSelectedTabIs(PACKAGES_PANEL, 'unrelated');
  });

  it('selects the first available tab after a resource change', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'unrelated' });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
      }),
    });

    await selectTab(PACKAGES_PANEL, 'unrelated');
    await act(() =>
      store.dispatch(setSelectedResourceId('/next-resource', 'auto')),
    );

    await expectSelectedTabIs(PACKAGES_PANEL, 'resource');
  });

  it('sets active tab to the one containing the selected attribution', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
      scopeByRelation: false,
      actions: [setSelectedAttributionId(packageInfo3.id)],
    });

    await expectSelectedTabIs(PACKAGES_PANEL, 'unrelated');
  });

  it('resets active tab when active relation no longer available', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    const { rerender } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
      scopeByRelation: false,
      actions: [setSelectedAttributionId(packageInfo3.id)],
    });

    expect(
      screen.getByRole('tab', { name: new RegExp(text.relations.resource) }),
    ).toHaveAttribute('aria-selected', 'false');

    rerenderPackagesPanel(
      rerender,
      faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
      }),
    );

    await expectSelectedTabIs(PACKAGES_PANEL, 'resource');
  });

  it('renders no tabs when there are no attributions', async () => {
    await renderPackagesPanel({ attributions: {} });

    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('uses a cached selected attribution relation during preserved navigation', async () => {
    const firstAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const selectedAttribution = faker.opossum.packageInfo({
      relation: 'children',
    });
    const attributions = faker.opossum.attributions({
      [firstAttribution.id]: firstAttribution,
      [selectedAttribution.id]: selectedAttribution,
    });
    let activeRelation: Relation = 'resource';
    const captureRelation = ({
      activeRelation: relation,
    }: PackagesPanelChildrenProps) => {
      activeRelation = relation;
      return null;
    };
    const { store } = await renderPackagesPanel({
      attributions,
      visibleAttributions: {},
      navigationRelation: 'children',
      children: captureRelation,
      actions: [
        setSelectedAttributionId(selectedAttribution.id),
        setSelectedResourceId('/origin', 'preserve'),
      ],
    });

    act(() =>
      store.dispatch(
        openResourceInResourceBrowser('/cached-destination', 'preserve'),
      ),
    );

    await waitFor(() => {
      expect(activeRelation).toBe('children');
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        selectedAttribution.id,
      );
    });
  });

  it('starts preserved navigation on resource and follows a later selected relation', async () => {
    const firstAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const selectedAttribution = faker.opossum.packageInfo({
      relation: 'children',
    });
    const attributions = faker.opossum.attributions({
      [firstAttribution.id]: firstAttribution,
      [selectedAttribution.id]: selectedAttribution,
    });
    let activeRelation: Relation = 'resource';
    const captureRelation = ({
      activeRelation: relation,
    }: PackagesPanelChildrenProps) => {
      activeRelation = relation;
      return null;
    };
    const makePanel = () =>
      packagesPanelElement(captureRelation, { external: false });
    mockAttributions(attributions);
    vi.mocked(useSelectedAttributionIsExternal).mockReturnValue(false);
    const { rerender, store } = await renderComponent(makePanel(), {
      actions: [
        setSelectedAttributionId(selectedAttribution.id),
        setSelectedResourceId('/origin', 'preserve'),
      ],
    });

    act(() =>
      store.dispatch(
        openResourceInResourceBrowser('/arriving-destination', 'preserve'),
      ),
    );
    await waitFor(() => expect(activeRelation).toBe('resource'));

    mockAttributions(attributions, {}, true, 'children');
    rerender(makePanel());

    await waitFor(() => expect(activeRelation).toBe('children'));
  });

  it('keeps a deliberate signal tab through data refreshes and resets on identity changes', async () => {
    const selectedSignal = faker.opossum.packageInfo({ relation: 'children' });
    const nextSignal = faker.opossum.packageInfo({ relation: 'parents' });
    const resourceSignal = faker.opossum.packageInfo({ relation: 'resource' });
    const initialAttributions = faker.opossum.attributions({
      [selectedSignal.id]: selectedSignal,
      [resourceSignal.id]: resourceSignal,
    });
    const { rerender, store } = await renderPackagesPanel({
      attributions: initialAttributions,
      visibleAttributions: {},
      navigationRelation: 'children',
      external: true,
      actions: [setSelectedAttributionId(selectedSignal.id)],
    });
    await expectSelectedTabIs(PACKAGES_PANEL, 'children');
    await selectTab(PACKAGES_PANEL, 'resource');

    const refreshedAttributions = faker.opossum.attributions({
      [selectedSignal.id]: selectedSignal,
      [nextSignal.id]: nextSignal,
      [resourceSignal.id]: resourceSignal,
    });
    rerenderPackagesPanel(rerender, refreshedAttributions, {
      external: true,
      visibleAttributions: {},
      navigationRelation: 'children',
    });
    await expectSelectedTabIs(PACKAGES_PANEL, 'resource');

    await act(() =>
      store.dispatch(setSelectedResourceId('/next-resource', 'auto')),
    );
    rerenderPackagesPanel(rerender, refreshedAttributions, {
      external: true,
      visibleAttributions: {},
      navigationRelation: 'children',
    });
    await expectSelectedTabIs(PACKAGES_PANEL, 'children');

    rerenderPackagesPanel(rerender, refreshedAttributions, {
      external: true,
      visibleAttributions: {},
      navigationRelation: 'parents',
    });
    await act(() => store.dispatch(setSelectedAttributionId(nextSignal.id)));
    await expectSelectedTabIs(PACKAGES_PANEL, 'parents');
  });

  it('reveals after delayed destination data and again after an unavailable destination', async () => {
    const selectedSignal = faker.opossum.packageInfo({ relation: 'children' });
    const resourceSignal = faker.opossum.packageInfo({ relation: 'resource' });
    let destinationDataAvailable = false;
    vi.mocked(useSelectedAttributionIsExternal).mockReturnValue(true);
    vi.mocked(useAuditAttributionsList).mockImplementation(
      ({ criteria, relation }) => {
        const isUnavailable =
          criteria.resourcePathForRelationships === '/unavailable';
        const hasSelectedSignal =
          criteria.resourcePathForRelationships === '/destination' &&
          destinationDataAvailable;
        const attributions = faker.opossum.attributions({
          ...(hasSelectedSignal ? { [selectedSignal.id]: selectedSignal } : {}),
          [resourceSignal.id]: resourceSignal,
        });
        const relationCounts = {
          resource: { visibleCount: 1, editableCount: 1 },
          ...(hasSelectedSignal
            ? { children: { visibleCount: 1, editableCount: 1 } }
            : {}),
        };
        const navigationAttributions = hasSelectedSignal
          ? { [selectedSignal.id]: selectedSignal }
          : {};

        return {
          attributions: Object.fromEntries(
            Object.entries(attributions).filter(
              ([, attribution]) => attribution.relation === relation,
            ),
          ),
          loading: false,
          relationCounts: isUnavailable
            ? { resource: relationCounts.resource }
            : relationCounts,
          isError: false,
          isSuccess: true,
          hasNextPage: false,
          isFetching: false,
          isFetchingNextPage: false,
          fetchNextPage: vi.fn(() => Promise.resolve()),
          nextPageError: null,
          resultSetKey: `${criteria.resourcePathForRelationships}:${relation}`,
          targetIndex: undefined,
          navigationLoading: false,
          navigationFetching: false,
          navigationIsError: false,
          navigationIsSuccess: true,
          navigationResult: hasSelectedSignal
            ? {
                found: true,
                targetRelation: 'children',
                prefix: {
                  attributions: navigationAttributions,
                  offset: 0,
                  limit: 200,
                  hasNextPage: false,
                },
              }
            : undefined,
          navigationAttributions,
          navigationRelation: hasSelectedSignal ? 'children' : null,
        };
      },
    );
    const renderExternalPanel = () =>
      packagesPanelElement(() => null, { external: true });
    const { rerender, store } = await renderComponent(renderExternalPanel(), {
      actions: [
        setSelectedAttributionId(selectedSignal.id),
        setSelectedResourceId('/', 'preserve'),
      ],
    });

    await act(() =>
      store.dispatch(setSelectedResourceId('/destination', 'preserve')),
    );
    await expectSelectedTabIs(PACKAGES_PANEL, 'resource');

    destinationDataAvailable = true;
    rerender(renderExternalPanel());
    await expectSelectedTabIs(PACKAGES_PANEL, 'children');

    await act(() =>
      store.dispatch(setSelectedResourceId('/unavailable', 'preserve')),
    );
    await expectSelectedTabIs(PACKAGES_PANEL, 'resource');

    await act(() =>
      store.dispatch(setSelectedResourceId('/destination', 'preserve')),
    );
    await expectSelectedTabIs(PACKAGES_PANEL, 'children');
  });
});
