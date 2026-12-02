// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { text } from '../../../../../shared/text';
import { faker } from '../../../../../testing/Faker';
import {
  clickSelectAllCheckbox,
  PACKAGES_PANEL,
} from '../../../../../testing/ui';
import { PopupType } from '../../../../enums/enums';
import { proceedFromUnsavedPopup } from '../../../../state/actions/popup-actions/popup-actions';
import {
  initializePackageInfoEditing,
  setTemporaryDisplayPackageInfo,
} from '../../../../state/actions/resource-actions/all-views-simple-actions';
import { setSelectedAttributionId } from '../../../../state/actions/resource-actions/audit-view-simple-actions';
import { setVariable } from '../../../../state/actions/variables-actions/variables-actions';
import { getTemporaryDisplayPackageInfo } from '../../../../state/selectors/resource-selectors';
import {
  getOpenPopup,
  getOpenPopups,
} from '../../../../state/selectors/view-selector';
import {
  initialAttributionFilters,
  MANUAL_ATTRIBUTION_FILTERS_AUDIT,
  useManualAttributionFilters,
} from '../../../../state/variables/use-filters';
import { useAuditAttributionsList } from '../../../../util/use-audit-attributions-list';
import { renderPackagesPanel } from './packages-panel-test-helpers';

vi.mock('../../../../util/use-audit-attributions-list', () => ({
  useAuditAttributionsList: vi.fn(),
}));

vi.mock('../../../../util/use-selected-attribution', () => ({
  useSelectedAttributionIsExternal: vi.fn(),
}));

describe('PackagesPanel sorting', () => {
  it('clears the selected attribution when sorting changes', async () => {
    const firstAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const selectedAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [firstAttribution.id]: firstAttribution,
        [selectedAttribution.id]: selectedAttribution,
      }),
      actions: [setSelectedAttributionId(selectedAttribution.id)],
      useAttributionFilters: useManualAttributionFilters,
    });

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        selectedAttribution.id,
      );
    });

    await act(() =>
      store.dispatch(
        setVariable(MANUAL_ATTRIBUTION_FILTERS_AUDIT, {
          ...initialAttributionFilters,
          sorting: 'criticality',
        }),
      ),
    );

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe('');
    });
    const lastCall = vi.mocked(useAuditAttributionsList).mock.lastCall;
    expect(lastCall?.[0].sort).toBe('criticality');
    expect(lastCall?.[0].targetAttributionUuid).toBeUndefined();
  });

  it('clears the multi-selection when sorting changes', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
      }),
      useAttributionFilters: useManualAttributionFilters,
    });

    await clickSelectAllCheckbox(PACKAGES_PANEL);
    expect(screen.getByRole('checkbox', { name: 'select all' })).toBeChecked();

    await act(() =>
      store.dispatch(
        setVariable(MANUAL_ATTRIBUTION_FILTERS_AUDIT, {
          ...initialAttributionFilters,
          sorting: 'criticality',
        }),
      ),
    );

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).not.toBeChecked();
  });

  it('defers sorting behind the unsaved-changes prompt', async () => {
    const firstAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const selectedAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [firstAttribution.id]: firstAttribution,
        [selectedAttribution.id]: selectedAttribution,
      }),
      actions: [
        setSelectedAttributionId(selectedAttribution.id),
        initializePackageInfoEditing(selectedAttribution),
        setTemporaryDisplayPackageInfo({
          ...selectedAttribution,
          packageName: 'changed',
        }),
      ],
      useAttributionFilters: useManualAttributionFilters,
    });

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        selectedAttribution.id,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: 'sort button' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: text.sortings.criticality }),
    );

    expect(getOpenPopup(store.getState())?.popup).toBe(PopupType.NotSavedPopup);
    expect(store.getState().resourceState.selectedAttributionId).toBe(
      selectedAttribution.id,
    );
    expect(vi.mocked(useAuditAttributionsList).mock.lastCall?.[0].sort).toBe(
      'alphabetically',
    );

    await act(async () => {
      await store.dispatch(
        proceedFromUnsavedPopup(getOpenPopups(store.getState()).at(-1)!.id),
      );
    });

    expect(getOpenPopup(store.getState())).toBeNull();
    expect(getTemporaryDisplayPackageInfo(store.getState())).toEqual(
      selectedAttribution,
    );
    expect(
      store.getState().variablesState[MANUAL_ATTRIBUTION_FILTERS_AUDIT],
    ).toEqual({
      ...initialAttributionFilters,
      sorting: 'criticality',
    });
    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe('');
    });
  });

  it('defers sorting behind the unsaved-changes prompt after switching tabs', async () => {
    const resourceAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const parentsAttribution = faker.opossum.packageInfo({
      relation: 'parents',
    });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [resourceAttribution.id]: resourceAttribution,
        [parentsAttribution.id]: parentsAttribution,
      }),
      actions: [
        setSelectedAttributionId(resourceAttribution.id),
        initializePackageInfoEditing(resourceAttribution),
        setTemporaryDisplayPackageInfo({
          ...resourceAttribution,
          packageName: 'changed',
        }),
      ],
      useAttributionFilters: useManualAttributionFilters,
    });

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        resourceAttribution.id,
      );
    });

    await userEvent.click(
      screen.getByRole('tab', { name: `${text.relations.parents} (1)` }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'sort button' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: text.sortings.criticality }),
    );

    expect(getOpenPopup(store.getState())?.popup).toBe(PopupType.NotSavedPopup);
    expect(store.getState().resourceState.selectedAttributionId).toBe(
      resourceAttribution.id,
    );
    expect(vi.mocked(useAuditAttributionsList).mock.lastCall?.[0].sort).toBe(
      'alphabetically',
    );

    await act(async () => {
      await store.dispatch(
        proceedFromUnsavedPopup(getOpenPopups(store.getState()).at(-1)!.id),
      );
    });

    expect(getOpenPopup(store.getState())).toBeNull();
    expect(getTemporaryDisplayPackageInfo(store.getState())).toEqual(
      resourceAttribution,
    );
    expect(
      store.getState().variablesState[MANUAL_ATTRIBUTION_FILTERS_AUDIT],
    ).toEqual({
      ...initialAttributionFilters,
      sorting: 'criticality',
    });
  });

  it('keeps the selection when sorting the other panel', async () => {
    const selectedSignal = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [selectedSignal.id]: selectedSignal,
      }),
      actions: [setSelectedAttributionId(selectedSignal.id)],
      selectedAttributionIsExternal: true,
      useAttributionFilters: useManualAttributionFilters,
    });

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        selectedSignal.id,
      );
    });

    await act(() =>
      store.dispatch(
        setVariable(MANUAL_ATTRIBUTION_FILTERS_AUDIT, {
          ...initialAttributionFilters,
          sorting: 'criticality',
        }),
      ),
    );

    expect(store.getState().resourceState.selectedAttributionId).toBe(
      selectedSignal.id,
    );
  });

  it('does not open the unsaved-changes prompt when selecting the current sorting', async () => {
    const selectedAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [selectedAttribution.id]: selectedAttribution,
      }),
      actions: [
        setSelectedAttributionId(selectedAttribution.id),
        initializePackageInfoEditing(selectedAttribution),
        setTemporaryDisplayPackageInfo({
          ...selectedAttribution,
          packageName: 'changed',
        }),
      ],
      useAttributionFilters: useManualAttributionFilters,
    });

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        selectedAttribution.id,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: 'sort button' }));
    await userEvent.click(
      screen.getByRole('menuitem', { name: text.sortings.name }),
    );

    expect(getOpenPopup(store.getState())).toBeNull();
    expect(getTemporaryDisplayPackageInfo(store.getState())).toEqual({
      ...selectedAttribution,
      packageName: 'changed',
    });
  });

  it('clears the multi-selection when sorting the other panel', async () => {
    const selectedSignal = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const { store } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [selectedSignal.id]: selectedSignal,
      }),
      actions: [setSelectedAttributionId(selectedSignal.id)],
      selectedAttributionIsExternal: true,
      useAttributionFilters: useManualAttributionFilters,
    });

    await waitFor(() => {
      expect(store.getState().resourceState.selectedAttributionId).toBe(
        selectedSignal.id,
      );
    });

    await clickSelectAllCheckbox(PACKAGES_PANEL);
    expect(screen.getByRole('checkbox', { name: 'select all' })).toBeChecked();

    await act(() =>
      store.dispatch(
        setVariable(MANUAL_ATTRIBUTION_FILTERS_AUDIT, {
          ...initialAttributionFilters,
          sorting: 'criticality',
        }),
      ),
    );

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).not.toBeChecked();
    expect(store.getState().resourceState.selectedAttributionId).toBe(
      selectedSignal.id,
    );
  });
});
