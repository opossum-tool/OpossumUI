// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { PackageInfo } from '../../../../../shared/shared-types';
import { text } from '../../../../../shared/text';
import { faker } from '../../../../../testing/Faker';
import { renderComponent } from '../../../../test-helpers/render';
import { PackageSearchHooks } from '../../../../util/package-search-hooks';
import { PackageAutocomplete } from '../PackageAutocomplete';

describe('package suggestion enrichment', () => {
  it.each(['mounted', 'unmounted', 'different attribution'] as const)(
    'applies a delayed result only to the original mounted input (%s)',
    async (state) => {
      const enrichment = Promise.withResolvers<PackageInfo>();
      const enrichPackageInfo = vi.fn(() => enrichment.promise);
      vi.spyOn(PackageSearchHooks, 'useEnrichPackageInfo').mockReturnValue({
        enrichPackageInfo,
        enrichPackageInfoError: null,
        enrichPackageInfoLoading: false,
      });
      const packageInfo = faker.opossum.packageInfo({
        packageName: 'react',
        packageType: 'npm',
      });
      const suggestion = {
        ...packageInfo,
        id: 'suggestion',
        packageName: 'react-dom',
        synthetic: true,
      };
      const onUpdate = vi.fn();
      const props = {
        attribute: 'packageName' as const,
        title: text.attributionColumn.packageName,
        packageInfo,
        defaults: [suggestion],
        onUpdate,
        showHighlight: false,
        inlineSuggestions: true,
        autoFocus: true,
      };
      const { unmount, rerender } = await renderComponent(
        <PackageAutocomplete {...props} />,
      );
      const option = await screen.findByRole('option', { name: /react-dom/ });
      await userEvent.click(within(option).getByRole('button'));
      await waitFor(() => expect(enrichPackageInfo).toHaveBeenCalledOnce());
      expect(onUpdate).not.toHaveBeenCalled();

      if (state === 'unmounted') {
        unmount();
      } else if (state === 'different attribution') {
        rerender(
          <PackageAutocomplete
            {...props}
            packageInfo={{ ...packageInfo, id: faker.string.uuid() }}
          />,
        );
      }
      await act(async () => {
        enrichment.resolve({
          ...packageInfo,
          packageName: 'react-dom',
          licenseName: 'MIT',
          url: 'https://example.org/react-dom',
        });
        await enrichment.promise;
      });

      const expectedPatch = expect.objectContaining({
        packageName: 'react-dom',
        licenseName: 'MIT',
        url: 'https://example.org/react-dom',
      });
      expect(onUpdate.mock.calls).toEqual(
        state === 'mounted' ? [[expectedPatch]] : [],
      );
    },
  );
});
