// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { act, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';

import { DEFAULT_PANEL_SIZES } from '../../../../shared/shared-constants';
import { setUserSetting } from '../../../state/actions/user-settings-actions/user-settings-actions';
import { renderComponent } from '../../../test-helpers/render';
import { ResizableBox } from '../../ResizableBox/ResizableBox';
import { WorkspaceLayout } from '../workspace-layout';

vi.mock('../../ResizableBox/ResizableBox', () => ({
  ResizableBox: vi.fn(({ children }: ComponentProps<typeof ResizableBox>) => (
    <div>{children}</div>
  )),
}));

describe('WorkspaceLayout', () => {
  it.each(['audit', 'ai-review'] as const)(
    'keeps %s columns in workspace order with directly bounded resizing',
    async (mode) => {
      await renderComponent(
        <WorkspaceLayout
          mode={mode}
          resources={<div>Resources</div>}
          attributions={<div>Attributions</div>}
          details={<div>Details</div>}
        />,
      );
      // The direct-parent relationship is the layout contract under test.
      /* eslint-disable testing-library/no-node-access */
      const resources = screen.getByText('Resources').parentElement;
      const attributions = screen.getByText('Attributions').parentElement;
      const details = screen.getByText('Details').parentElement;
      const workspace = details?.parentElement;
      expect(resources?.parentElement).toBe(workspace);
      expect(attributions?.parentElement).toBe(workspace);
      expect(Array.from(workspace?.children ?? [])).toEqual(
        mode === 'audit'
          ? [resources, attributions, details]
          : [attributions, details, resources],
      );
      /* eslint-enable testing-library/no-node-access */
      const calls = vi.mocked(ResizableBox).mock.calls;
      const [first, second] = calls.slice(-2).map(([props]) => props);
      for (const props of [first, second]) {
        expect(props).toMatchObject({
          minWidth: '10%',
          maxWidth: '40%',
          bounds: 'parent',
          boundsByDirection: true,
        });
      }
      expect(first.enable).toEqual({ right: true });
      expect(second.enable).toEqual(
        mode === 'audit' ? { right: true } : { left: true },
      );
    },
  );

  it.each([
    ['audit', 'resourceBrowserWidth', 0, 'right'],
    ['audit', 'packageListsWidth', 1, 'right'],
    ['ai-review', 'aiReviewResourceBrowserWidth', 1, 'left'],
    ['ai-review', 'aiReviewPackageListsWidth', 0, 'right'],
  ] as const)(
    'saves the rendered %s %s without changing other panel sizes',
    async (mode, widthSetting, index, direction) => {
      const { store } = await renderComponent(
        <WorkspaceLayout
          mode={mode}
          resources="Resources"
          attributions="Attributions"
          details="Details"
        />,
      );
      const props = vi.mocked(ResizableBox).mock.calls.slice(-2)[index][0];
      const panel = document.createElement('div');
      vi.spyOn(panel, 'offsetWidth', 'get').mockReturnValue(420);

      act(() => {
        props.onResizeStop?.(new MouseEvent('mouseup'), direction, panel, {
          // Persist the rendered width, not the unconstrained drag delta.
          width: 1000,
          height: 0,
        });
      });

      const expectedPanelSizes = {
        ...DEFAULT_PANEL_SIZES,
        [widthSetting]: 420,
      };
      expect(store.getState().userSettingsState.panelSizes).toEqual(
        expectedPanelSizes,
      );
      expect(window.electronAPI.updateUserSettings).toHaveBeenCalledWith({
        panelSizes: expectedPanelSizes,
      });
    },
  );

  it('omits the resources column for an empty AI review', async () => {
    await renderComponent(
      <WorkspaceLayout
        mode="ai-review"
        attributions="Attributions"
        details="No attributions to review"
      />,
    );
    expect(ResizableBox).toHaveBeenCalledTimes(1);
    expect(screen.getByText('No attributions to review')).toBeVisible();
  });

  it('constrains an oversized saved preference without overwriting it', async () => {
    await renderComponent(
      <WorkspaceLayout
        mode="ai-review"
        resources="Resources"
        attributions="Attributions"
        details="Details"
      />,
      {
        actions: [
          setUserSetting({
            panelSizes: {
              ...DEFAULT_PANEL_SIZES,
              aiReviewResourceBrowserWidth: 5000,
            },
          }),
        ],
      },
    );
    expect(vi.mocked(ResizableBox).mock.lastCall?.[0]).toMatchObject({
      size: { width: 5000 },
      minWidth: '10%',
      maxWidth: '40%',
    });
    expect(window.electronAPI.updateUserSettings).not.toHaveBeenCalled();
  });
});
