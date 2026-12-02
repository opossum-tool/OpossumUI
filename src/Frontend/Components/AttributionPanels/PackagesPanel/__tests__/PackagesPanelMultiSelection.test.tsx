// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { faker } from '../../../../../testing/Faker';
import {
  clickSelectAllCheckbox,
  PACKAGES_PANEL,
  selectTab,
} from '../../../../../testing/ui';
import { setVariable } from '../../../../state/actions/variables-actions/variables-actions';
import { ATTRIBUTION_SELECTION_FOR_REPLACEMENT } from '../../../../state/variables/use-attribution-selection-for-replacement';
import type { PackagesPanelChildrenProps } from '../PackagesPanel';
import {
  renderPackagesPanel,
  rerenderPackagesPanel,
} from './packages-panel-test-helpers';

vi.mock('../../../../util/use-audit-attributions-list', () => ({
  useAuditAttributionsList: vi.fn(),
}));

vi.mock('../../../../util/use-selected-attribution', () => ({
  useSelectedAttributionIsExternal: vi.fn(),
}));

describe('PackagesPanel multi-selection', () => {
  it('enables select-all checkbox when there are attribution IDs', async () => {
    await renderPackagesPanel({ attributions: faker.opossum.attributions() });

    expect(screen.getByRole('checkbox')).toBeEnabled();
  });

  it('disables select-all checkbox when there are no attribution IDs', async () => {
    await renderPackagesPanel({ attributions: {} });

    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('disables select-all checkbox when there are attribution IDs but a picker mode is active', async () => {
    const packageInfo = faker.opossum.packageInfo();
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo.id]: packageInfo,
      }),
      actions: [
        setVariable(ATTRIBUTION_SELECTION_FOR_REPLACEMENT, {
          mode: 'explicit',
          attributionUuids: [packageInfo.id],
        }),
      ],
    });

    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('checkbox is indeterminate when some but not all attributions are selected', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
      }),
      children: (props) => (
        <button
          onClick={() =>
            props.toggleAttributionSelection(packageInfo1.id, true)
          }
        >
          {'click me'}
        </button>
      ),
    });

    await userEvent.click(screen.getByRole('button', { name: 'click me' }));

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'true');
  });

  it('checkbox is not indeterminate when no attributions are selected', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
      }),
    });

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'false');
  });

  it('checkbox is not indeterminate when all attributions of active relation are selected', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
      children: (props) => (
        <button
          onClick={() => {
            props.toggleAttributionSelection(packageInfo1.id, true);
            props.toggleAttributionSelection(packageInfo2.id, true);
          }}
        >
          {'click me'}
        </button>
      ),
    });

    await userEvent.click(screen.getByRole('button', { name: 'click me' }));

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'false');
  });

  it('selects all attributions', async () => {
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

    await clickSelectAllCheckbox(PACKAGES_PANEL);

    expect(screen.getByRole('checkbox', { name: 'select all' })).toBeChecked();
  });

  it('keeps select all symbolic across unloaded rows and tracks exclusions', async () => {
    const visibleAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const unloadedAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    let latestProps: PackagesPanelChildrenProps | undefined;

    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [visibleAttribution.id]: visibleAttribution,
        [unloadedAttribution.id]: unloadedAttribution,
      }),
      visibleAttributions: faker.opossum.attributions({
        [visibleAttribution.id]: visibleAttribution,
      }),
      children: (props) => {
        latestProps = props;
        return (
          <button
            onClick={() =>
              props.toggleAttributionSelection(visibleAttribution.id, false)
            }
          >
            {'deselect visible'}
          </button>
        );
      },
    });

    await clickSelectAllCheckbox(PACKAGES_PANEL);
    expect(latestProps?.selection).toMatchObject({
      mode: 'allMatching',
      excludedAttributionUuids: [],
    });

    await userEvent.click(
      screen.getByRole('button', { name: 'deselect visible' }),
    );
    expect(latestProps?.selection).toMatchObject({
      mode: 'allMatching',
      excludedAttributionUuids: [visibleAttribution.id],
    });
    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'true');

    await clickSelectAllCheckbox(PACKAGES_PANEL);
    expect(latestProps?.selection).toMatchObject({
      mode: 'allMatching',
      excludedAttributionUuids: [],
    });
  });

  it('selects only editable attributions when readonly cards are visible', async () => {
    const editableAttribution = faker.opossum.packageInfo({
      relation: 'resource',
    });
    const readonlyAttribution = faker.opossum.packageInfo({
      relation: 'resource',
      resourceAccess: 'readonly',
    });
    let selectedIds: Array<string> = [];

    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [editableAttribution.id]: editableAttribution,
        [readonlyAttribution.id]: readonlyAttribution,
      }),
      children: (props) => {
        selectedIds = props.selectedAttributionIds;
        return null;
      },
    });

    await clickSelectAllCheckbox(PACKAGES_PANEL);

    expect(selectedIds).toEqual([editableAttribution.id]);
  });

  it('disables select all when the active relation has no editable attributions', async () => {
    const readonlyAttribution = faker.opossum.packageInfo({
      relation: 'resource',
      resourceAccess: 'readonly',
    });
    const editableAttribution = faker.opossum.packageInfo({
      relation: 'unrelated',
    });

    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [readonlyAttribution.id]: readonlyAttribution,
        [editableAttribution.id]: editableAttribution,
      }),
    });

    expect(screen.getByRole('checkbox', { name: 'select all' })).toBeDisabled();
  });

  it('resets multi-selected IDs when active relation changes', async () => {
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

    await clickSelectAllCheckbox(PACKAGES_PANEL);
    await selectTab(PACKAGES_PANEL, 'unrelated');

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).not.toBeChecked();
  });

  it('does not reset multi-selected IDs when active relation changes and in replacement mode', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
      children: (props) => (
        <button
          onClick={() =>
            props.toggleAttributionSelection(packageInfo1.id, true)
          }
        >
          {'click me'}
        </button>
      ),
      actions: [
        setVariable(ATTRIBUTION_SELECTION_FOR_REPLACEMENT, {
          mode: 'explicit',
          attributionUuids: [packageInfo1.id],
        }),
      ],
    });

    await userEvent.click(screen.getByRole('button', { name: 'click me' }));
    await selectTab(PACKAGES_PANEL, 'unrelated');

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'true');
  });

  it('adjusts multi-selected IDs when previously visible attributions become invisible', async () => {
    const packageInfo1 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo2 = faker.opossum.packageInfo({ relation: 'resource' });
    const packageInfo3 = faker.opossum.packageInfo({ relation: 'unrelated' });
    const { rerender } = await renderPackagesPanel({
      attributions: faker.opossum.attributions({
        [packageInfo1.id]: packageInfo1,
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
      children: (props) => (
        <button
          onClick={() =>
            props.toggleAttributionSelection(packageInfo1.id, true)
          }
        >
          {'click me'}
        </button>
      ),
      actions: [
        setVariable(ATTRIBUTION_SELECTION_FOR_REPLACEMENT, {
          mode: 'explicit',
          attributionUuids: [packageInfo1.id],
        }),
      ],
    });

    await userEvent.click(screen.getByRole('button', { name: 'click me' }));

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'true');

    rerenderPackagesPanel(
      rerender,
      faker.opossum.attributions({
        [packageInfo2.id]: packageInfo2,
        [packageInfo3.id]: packageInfo3,
      }),
    );

    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'select all' }),
    ).toHaveAttribute('data-indeterminate', 'false');
  });
});
