// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';

import type {
  AiReviewField,
  PackageInfo,
  ParsedFileContent,
} from '../../../../shared/shared-types';
import { text } from '../../../../shared/text';
import { faker } from '../../../../testing/Faker';
import {
  clickPopupButton,
  CONFIRMATION_DIALOG_LABEL,
} from '../../../../testing/ui';
import { getParsedInputFileEnrichedWithTestData } from '../../../test-helpers/general-test-helpers';
import { renderComponent } from '../../../test-helpers/render';
import { useConfirmAttributionEdit } from '../../AttributionDetails/use-confirm-attribution-edit';
import {
  AiReviewAttributionFormBody,
  type AiReviewAttributionFormBodyProps,
} from '../ai-review-attribution-form-body';
import { OriginalAiValue } from '../original-ai-value';

function StatefulBody({
  packageInfo,
  aiReviewFields,
  onUpdate,
  onEdit,
  confirmEdits = false,
}: AiReviewAttributionFormBodyProps & { confirmEdits?: boolean }) {
  const [draft, setDraft] = useState(packageInfo);
  const confirmation = useConfirmAttributionEdit(draft);
  useEffect(() => setDraft(packageInfo), [packageInfo]);
  return (
    <>
      <AiReviewAttributionFormBody
        packageInfo={draft}
        aiReviewFields={aiReviewFields}
        onEdit={confirmEdits ? confirmation.confirm : onEdit}
        onUpdate={(patch) => {
          setDraft((current) => ({ ...current, ...patch }));
          onUpdate(patch);
        }}
      />
      {confirmEdits && confirmation.dialog}
    </>
  );
}

async function renderBody(
  packageInfo: PackageInfo,
  {
    editable = true,
    data,
    confirmEdits = false,
  }: {
    editable?: boolean;
    data?: ParsedFileContent;
    confirmEdits?: boolean;
  } = {},
) {
  const onUpdate = vi.fn();
  const onEdit = vi.fn((confirm: () => unknown) =>
    Promise.resolve(confirm()).then(() => true),
  );
  const props = {
    packageInfo,
    aiReviewFields:
      data?.manualAttributions.attributions[packageInfo.id]?.aiAttributes
        ?.fields,
    onUpdate,
    onEdit: editable ? onEdit : undefined,
    confirmEdits,
  };
  const view = await renderComponent(<StatefulBody {...props} />, { data });
  return {
    onUpdate,
    onEdit,
    rerenderPackage: (nextPackage: PackageInfo, nextEditable = editable) =>
      view.rerender(
        <StatefulBody
          {...props}
          packageInfo={nextPackage}
          aiReviewFields={
            data?.manualAttributions.attributions[nextPackage.id]?.aiAttributes
              ?.fields
          }
          onEdit={nextEditable ? onEdit : undefined}
        />,
      ),
  };
}

async function renderReviewedPreferredAttribution() {
  const original = faker.opossum.packageInfo({ packageName: 'Current name' });
  const packageInfo: PackageInfo = {
    ...original,
    id: faker.string.uuid(),
    originalAttributionId: original.id,
    originalAttributionWasPreferred: true,
    aiFieldReviews: { packageName: true },
  };
  return renderBody(packageInfo, {
    confirmEdits: true,
    data: getParsedInputFileEnrichedWithTestData({
      externalAttributions: { [original.id]: original },
      manualAttributions: {
        [packageInfo.id]: {
          ...packageInfo,
          aiAttributes: {
            fields: {
              packageName: { value: 'AI name', deferred: true, reviewed: true },
            },
          },
        },
      },
    }),
  });
}

describe('AI review form rendering', () => {
  it.each([true, false])(
    'shows full collapsed copyrights and reasons on hover, editable=%s',
    async (editable) => {
      const copyright = 'Copyright Alice\nCopyright Bob';
      const reason = 'Found in source files\nConfirmed in LICENSE';
      const packageInfo = faker.opossum.packageInfo({
        firstParty: false,
        copyright,
      });
      await renderBody(packageInfo, {
        editable,
        data: getParsedInputFileEnrichedWithTestData({
          manualAttributions: {
            [packageInfo.id]: {
              ...packageInfo,
              aiAttributes: {
                fields: { copyright: { value: copyright, reason } },
              },
            },
          },
        }),
      });

      const valueElement = screen.getByText('Copyright Alice Copyright Bob');
      const reasonElement = screen.getByText(
        'Found in source files Confirmed in LICENSE',
      );
      vi.spyOn(valueElement, 'scrollWidth', 'get').mockReturnValue(200);
      vi.spyOn(reasonElement, 'scrollWidth', 'get').mockReturnValue(200);
      await userEvent.hover(valueElement);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        'Copyright Alice Copyright Bob',
      );
      if (editable) {
        await userEvent.click(
          screen.getByRole('button', {
            name: text.attributionForm.editField(
              text.attributionForm.copyright,
            ),
          }),
        );
        await userEvent.click(
          screen.getByTestId('attribution-field-editor-backdrop'),
        );
      }
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await userEvent.unhover(valueElement);
      await waitFor(() =>
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument(),
      );
      await userEvent.hover(reasonElement);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        'Found in source files Confirmed in LICENSE',
      );
    },
  );

  it.each<{
    field: AiReviewField<'packageName'>;
    currentValue: string;
    label: string;
    tooltip: string;
    iconLabel: string;
  }>([
    {
      field: { value: 'AI value' },
      currentValue: 'AI value',
      label: text.aiReviewView.aiGenerated,
      tooltip: text.aiReviewView.stateTooltips.aiGenerated,
      iconLabel: 'AI generated icon',
    },
    {
      field: { value: 'AI value' },
      currentValue: 'Human value',
      label: text.aiReviewView.modified,
      tooltip: text.aiReviewView.stateTooltips.modified,
      iconLabel: 'Human-modified AI icon',
    },
    {
      field: { value: 'AI value', deferred: true },
      currentValue: 'AI value',
      label: text.auditingOptions.deferred,
      tooltip: text.aiReviewView.stateTooltips.deferred,
      iconLabel: 'AI generated icon',
    },
    {
      field: { value: 'AI value', deferred: true },
      currentValue: 'Human value',
      label: text.auditingOptions.deferred,
      tooltip: text.aiReviewView.stateTooltips.deferredModified,
      iconLabel: 'Human-modified AI icon',
    },
    {
      field: { value: 'AI value', deferred: true, reviewed: true },
      currentValue: 'AI value',
      label: text.aiReviewView.reviewed,
      tooltip: text.aiReviewView.stateTooltips.reviewed,
      iconLabel: 'AI generated icon',
    },
    {
      field: { value: 'AI value', deferred: true, reviewed: true },
      currentValue: 'Human value',
      label: text.aiReviewView.reviewed,
      tooltip: text.aiReviewView.stateTooltips.reviewedModified,
      iconLabel: 'Human-modified AI icon',
    },
  ])(
    'shows $label with the correct icon and tooltip for "$currentValue" and $field',
    async ({ field, currentValue, label, tooltip, iconLabel }) => {
      const packageInfo = faker.opossum.packageInfo({
        packageName: currentValue,
      });
      await renderBody(packageInfo, {
        data: getParsedInputFileEnrichedWithTestData({
          manualAttributions: {
            [packageInfo.id]: {
              ...packageInfo,
              aiAttributes: { fields: { packageName: { ...field } } },
            },
          },
        }),
      });
      const row = screen.getAllByRole('row').find((row) =>
        within(row).queryByRole('button', {
          name: text.aiReviewView.expandField(
            text.attributionColumn.packageName,
          ),
        }),
      );
      const chipLabel = within(row!).getByText(label);
      expect(chipLabel).toBeVisible();
      expect(within(row!).getByLabelText(iconLabel)).toBeVisible();
      await userEvent.hover(chipLabel);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(tooltip);
    },
  );

  it.each([true, false])(
    'shows per-field review states and updates them when changing attributions, editable=%s',
    async (editable) => {
      const packageInfo = faker.opossum.packageInfo({
        firstParty: false,
        packageName: '',
      });
      const nextPackage = faker.opossum.packageInfo({ firstParty: false });
      const data = getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              humanModified: true,
              fields: {
                packageName: { deferred: true },
                packageNamespace: {},
                packageVersion: { deferred: false },
                url: { deferred: true },
                copyright: { deferred: true, reviewed: true },
                licenseName: { deferred: true },
              },
            },
          },
          [nextPackage.id]: {
            ...nextPackage,
            aiAttributes: {
              fields: {
                packageName: { deferred: false },
                copyright: { deferred: true },
              },
            },
          },
        },
      });
      const { rerenderPackage } = await renderBody(packageInfo, {
        editable,
        data,
      });

      function expectFieldState(label: string, state: string) {
        const row = screen.getAllByRole('row').find((row) =>
          within(row).queryByRole('button', {
            name: text.aiReviewView.expandField(label),
          }),
        );
        expect(row).toBeDefined();
        expect(within(row!).getAllByRole('cell')[1]).toHaveTextContent(state);
      }

      const aiGenerated = text.aiReviewView.aiGenerated;
      const modified = text.aiReviewView.modified;
      const deferred = text.auditingOptions.deferred;
      await waitFor(() => {
        expectFieldState(text.attributionColumn.packageName, deferred);
        expectFieldState(text.attributionColumn.packageNamespace, aiGenerated);
        expectFieldState(text.attributionColumn.packageVersion, modified);
        expectFieldState(text.attributionColumn.packageType, modified);
        expectFieldState(text.attributionColumn.upstreamAddress, deferred);
        expectFieldState(
          text.attributionForm.copyright,
          text.aiReviewView.reviewed,
        );
        expectFieldState(text.attributionColumn.licenseExpression, deferred);
        expectFieldState(text.attributionForm.attributionType, aiGenerated);
      });
      expect(
        within(
          screen.getByRole('region', { name: text.attributionForm.comment }),
        ).getByText(aiGenerated),
      ).toBeVisible();

      rerenderPackage(nextPackage);
      await waitFor(() => {
        expectFieldState(text.attributionColumn.packageName, modified);
        expectFieldState(text.attributionColumn.upstreamAddress, modified);
        expectFieldState(text.attributionForm.copyright, deferred);
        expectFieldState(text.attributionColumn.licenseExpression, modified);
        expect(screen.getAllByText(deferred)).toHaveLength(1);
      });
    },
  );

  it.each([true, false])(
    'renders plain reasons and markdown details from metadata, editable=%s',
    async (editable) => {
      const packageInfo = faker.opossum.packageInfo({
        firstParty: false,
        copyright: '',
      });
      const nextPackage = faker.opossum.packageInfo({
        packageName: 'Next package',
      });
      const reason = '**Plain text**\nNo confirmed holder.';
      const details =
        '## Evidence\n\nChecked the **manifest**.\n\n- [Upstream source](https://example.org/source)';
      const data = getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              fields: { copyright: { reason, details, deferred: true } },
            },
          },
          [nextPackage.id]: nextPackage,
        },
      });
      const { rerenderPackage } = await renderBody(packageInfo, {
        editable,
        data,
      });
      const summary = await screen.findByText(/\*\*Plain text\*\*/);
      expect(summary.textContent).toBe(reason);
      expect(
        screen.queryByRole('heading', { name: 'Evidence' }),
      ).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole('button', {
          name: text.aiReviewView.expandField(text.attributionForm.copyright),
        }),
      );
      expect(screen.getAllByText(/\*\*Plain text\*\*/)).toHaveLength(2);
      expect(
        Boolean(
          screen.queryByRole('button', {
            name: text.aiReviewView.markReviewed,
          }),
        ),
      ).toBe(editable);
      expect(screen.getByRole('heading', { name: 'Evidence' })).toBeVisible();
      expect(
        screen.getByText('manifest', { selector: 'strong' }),
      ).toBeVisible();
      const link = screen.getByRole('link', { name: 'Upstream source' });
      expect(link).toHaveAttribute('href', 'https://example.org/source');
      await userEvent.click(link);
      expect(window.electronAPI.openLink).toHaveBeenCalledWith(
        'https://example.org/source',
      );
      rerenderPackage(nextPackage);
      await waitFor(() =>
        expect(
          screen.queryByText(/\*\*Plain text\*\*/),
        ).not.toBeInTheDocument(),
      );
      expect(
        screen.queryByRole('heading', { name: 'Evidence' }),
      ).not.toBeInTheDocument();
    },
  );

  it('renders populated fields without originals as modified and has no read-only editors', async () => {
    await renderBody(
      faker.opossum.packageInfo({
        packageName: 'A package',
        packageNamespace: 'a namespace',
        packageVersion: '2.0',
        packageType: 'npm',
        url: 'https://example.org/repository',
        comment: 'Reviewed from the manifest.',
      }),
      { editable: false },
    );
    const rows = within(
      screen.getByRole('table', {
        name: text.attributionColumn.packageCoordinates,
      }),
    )
      .getAllByRole('row')
      .slice(1);
    expect(
      rows.map((row) => within(row).getAllByRole('cell')[2].textContent),
    ).toEqual([
      text.attributionColumn.packageName,
      text.attributionColumn.packageNamespace,
      text.attributionColumn.packageVersion,
      text.attributionColumn.packageType,
      text.attributionColumn.upstreamAddress,
    ]);
    expect(
      rows.map((row) => within(row).getAllByRole('cell')[3].textContent),
    ).toEqual([
      'A package',
      'a namespace',
      '2.0',
      'npm',
      'https://example.org/repository',
    ]);
    expect(
      rows.map((row) => within(row).getAllByRole('cell')[1].textContent),
    ).toEqual(Array.from({ length: 5 }, () => text.aiReviewView.modified));
    expect(screen.getByText('Reviewed from the manifest.')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /^Edit / }),
    ).not.toBeInTheDocument();
  });

  it('renders the AI generated state pill when a field has no value', async () => {
    await renderBody(faker.opossum.packageInfo({ packageName: '' }), {
      editable: false,
    });
    const packageNameRow = within(
      screen.getByRole('table', {
        name: text.attributionColumn.packageCoordinates,
      }),
    )
      .getAllByRole('row')
      .slice(1)
      .find(
        (row) =>
          within(row).getAllByRole('cell')[2].textContent ===
          text.attributionColumn.packageName,
      );
    expect(packageNameRow).toBeDefined();
    expect(within(packageNameRow!).getAllByRole('cell')[1]).toHaveTextContent(
      text.aiReviewView.aiGenerated,
    );
  });

  it('expands by keyboard and mouse and preserves multiline display values', async () => {
    const copyright = 'Copyright line one\nCopyright line two';
    await renderBody(
      faker.opossum.packageInfo({
        firstParty: false,
        copyright,
        licenseName: 'MIT',
      }),
      { editable: false },
    );
    const expand = screen.getByRole('button', {
      name: text.aiReviewView.expandField(text.attributionForm.copyright),
    });
    expand.focus();
    await userEvent.keyboard('{Enter}');
    expect(expand).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText(/Copyright line one/)[1].textContent).toBe(
      copyright,
    );
    await userEvent.click(expand);
    expect(expand).toHaveAttribute('aria-expanded', 'false');
  });

  it('preserves hidden legal values when switching attribution type and back', async () => {
    const { onUpdate } = await renderBody(
      faker.opossum.packageInfo({
        firstParty: false,
        copyright: 'Original copyright',
        licenseName: 'MIT',
        licenseText: 'Custom license text',
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: text.packageLists.firstParty }),
    );
    expect(
      screen.queryByText(text.attributionForm.copyright),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(text.attributionColumn.licenseExpression),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: text.filters.thirdParty }),
    );
    expect(
      screen.getByRole('button', {
        name: text.attributionForm.editField(text.attributionForm.copyright),
      }),
    ).toHaveTextContent('Original copyright');
    expect(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.licenseExpression,
        ),
      }),
    ).toHaveTextContent('MIT');
    expect(onUpdate.mock.calls).toEqual([
      [{ firstParty: true }],
      [{ firstParty: false }],
    ]);
  });
});

describe('restoring original AI values', () => {
  it('shows a multiline original in full and restores the complete value', async () => {
    const value =
      'First original line\nSecond original line\nThird original line';
    const onRestore = vi.fn();
    await renderComponent(
      <OriginalAiValue value={value} onRestore={onRestore} />,
    );
    expect(screen.getByText(value.replaceAll('\n', ' '))).toBeVisible();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(onRestore).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );
    expect(onRestore).toHaveBeenCalledOnce();
  });

  it.each([
    {
      name: 'missing',
      value: undefined,
      expectedValue: '',
      expectedDisplay: text.aiReviewView.emptyValue,
    },
    {
      name: 'empty',
      value: '',
      expectedValue: '',
      expectedDisplay: text.aiReviewView.emptyValue,
    },
    {
      name: 'multiline',
      value: 'Original holder\nAll rights reserved.',
      expectedValue: 'Original holder\nAll rights reserved.',
      expectedDisplay: 'Original holder All rights reserved.',
    },
  ])(
    'restores a $name copyright original and clears only its review flag',
    async ({ value, expectedValue, expectedDisplay }) => {
      const packageInfo = faker.opossum.packageInfo({
        firstParty: false,
        copyright: 'Human-edited copyright',
        aiFieldReviews: { copyright: true, packageName: true },
      });
      const { onUpdate, onEdit } = await renderBody(packageInfo, {
        data: getParsedInputFileEnrichedWithTestData({
          manualAttributions: {
            [packageInfo.id]: {
              ...packageInfo,
              aiAttributes: {
                fields: {
                  packageName: {
                    value: packageInfo.packageName,
                    deferred: true,
                    reviewed: true,
                  },
                  copyright: {
                    value,
                    deferred: true,
                    reviewed: true,
                    reason: 'Found in the source header',
                    details: 'Checked **upstream**.',
                  },
                },
              },
            },
          },
        }),
      });
      expect(
        screen.queryByText('Found in the source header'),
      ).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole('button', {
          name: text.aiReviewView.expandField(text.attributionForm.copyright),
        }),
      );
      const suggestion = within(
        screen.getByRole('region', {
          name: text.aiReviewView.originalAiSuggestion,
        }),
      );
      expect(
        suggestion.getByRole('heading', {
          name: text.aiReviewView.originalAiSuggestion,
          level: 3,
        }),
      ).toBeVisible();
      expect(suggestion.getByText('Found in the source header')).toBeVisible();
      expect(
        suggestion.getByText('upstream', { selector: 'strong' }),
      ).toBeVisible();
      expect(
        suggestion.queryByRole('button', {
          name: text.aiReviewView.undoReview,
        }),
      ).not.toBeInTheDocument();
      const original = within(
        suggestion.getByRole('region', {
          name: text.aiReviewView.originalAiValue,
        }),
      );
      expect(original.getByText(expectedDisplay)).toBeVisible();
      expect(onUpdate).not.toHaveBeenCalled();
      await userEvent.click(
        screen.getByRole('button', {
          name: text.aiReviewView.restoreValue,
        }),
      );
      expect(onEdit).toHaveBeenCalledOnce();
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
        copyright: expectedValue,
        aiFieldReviews: { packageName: true },
      });
      expect(
        screen.queryByRole('region', {
          name: text.aiReviewView.originalAiValue,
        }),
      ).not.toBeInTheDocument();
      const restoredSuggestion = within(
        screen.getByRole('region', {
          name: text.aiReviewView.originalAiSuggestion,
        }),
      );
      expect(restoredSuggestion.queryByRole('heading')).not.toBeInTheDocument();
      expect(
        restoredSuggestion.getByText('Found in the source header'),
      ).toBeVisible();
      expect(
        restoredSuggestion.getByText('upstream', { selector: 'strong' }),
      ).toBeVisible();
      expect(screen.getByText(text.aiReviewView.reviewed)).toBeVisible();
      const row = screen.getAllByRole('row').find((row) =>
        within(row).queryByRole('button', {
          name: text.aiReviewView.collapseField(text.attributionForm.copyright),
        }),
      );
      expect(within(row!).getByLabelText('AI generated icon')).toBeVisible();
      expect(
        within(row!).getByText(text.auditingOptions.deferred),
      ).toBeVisible();
      expect(
        within(row!).queryByText(text.aiReviewView.reviewed),
      ).not.toBeInTheDocument();
      expect(
        within(row!).getByText('Found in the source header'),
      ).toBeVisible();
    },
  );

  it.each([
    {
      name: 'missing',
      value: undefined,
      currentValue: true,
      expectedValue: false,
    },
    {
      name: 'third-party',
      value: false,
      currentValue: true,
      expectedValue: false,
    },
    {
      name: 'first-party',
      value: true,
      currentValue: false,
      expectedValue: true,
    },
  ])(
    'restores a $name attribution-type original and clears its review',
    async ({ value, currentValue, expectedValue }) => {
      const packageInfo = faker.opossum.packageInfo({
        firstParty: currentValue,
        aiFieldReviews: { firstParty: true },
      });
      const { onUpdate } = await renderBody(packageInfo, {
        data: getParsedInputFileEnrichedWithTestData({
          manualAttributions: {
            [packageInfo.id]: {
              ...packageInfo,
              aiAttributes: {
                fields: {
                  firstParty: { value, deferred: true, reviewed: true },
                },
              },
            },
          },
        }),
      });
      await userEvent.click(
        screen.getByRole('button', {
          name: text.aiReviewView.expandField(
            text.attributionForm.attributionType,
          ),
        }),
      );
      await userEvent.click(
        screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
      );
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
        firstParty: expectedValue,
        ...(!expectedValue
          ? { copyright: '', licenseName: '', licenseText: undefined }
          : {}),
        aiFieldReviews: {},
      });
      expect(
        screen.queryByRole('region', {
          name: text.aiReviewView.originalAiValue,
        }),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    { action: 'restore', hasDraft: true },
    { action: 'restore', hasDraft: false },
    { action: 'switch', hasDraft: false },
  ])(
    '$action restores AI legal values with retained draft=$hasDraft',
    async ({ action, hasDraft }) => {
      // Missing legal values represent a first-party attribution reopened from disk.
      const packageInfo = faker.opossum.packageInfo({
        firstParty: true,
        copyright: hasDraft ? 'Human copyright' : undefined,
        licenseName: hasDraft ? 'Human license' : undefined,
        licenseText: hasDraft ? 'Human license text' : undefined,
        aiFieldReviews: {
          firstParty: true,
          copyright: true,
          licenseName: true,
          packageName: true,
        },
      });
      const { onUpdate } = await renderBody(packageInfo, {
        data: getParsedInputFileEnrichedWithTestData({
          manualAttributions: {
            [packageInfo.id]: {
              ...packageInfo,
              aiAttributes: {
                fields: {
                  firstParty: { value: false },
                  copyright: { value: 'AI copyright', deferred: true },
                  licenseName: { value: 'MIT', deferred: true },
                },
              },
            },
          },
        }),
      });
      if (action === 'restore') {
        await userEvent.click(
          screen.getByRole('button', {
            name: text.aiReviewView.expandField(
              text.attributionForm.attributionType,
            ),
          }),
        );
        await userEvent.click(
          screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
        );
      } else {
        await userEvent.click(
          screen.getByRole('button', { name: text.filters.thirdParty }),
        );
      }
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
        firstParty: false,
        copyright: 'AI copyright',
        licenseName: 'MIT',
        licenseText: undefined,
        aiFieldReviews: {
          packageName: true,
          ...(action === 'switch' ? { firstParty: true } : {}),
        },
      });
      expect(screen.getByText('AI copyright')).toBeVisible();
      expect(screen.getByText('MIT')).toBeVisible();
      const legalTable = within(
        screen.getByRole('table', {
          name: text.attributionColumn.legalInformation,
        }),
      );
      expect(
        legalTable.queryByLabelText('Human-modified AI icon'),
      ).not.toBeInTheDocument();
      expect(
        legalTable.getAllByText(text.aiReviewView.filters.deferred),
      ).toHaveLength(2);
    },
  );

  it.each(['copyright', 'licenseName', 'licenseText'] as const)(
    'retains the entire legal draft when only %s has content',
    async (key) => {
      const packageInfo = faker.opossum.packageInfo({
        firstParty: true,
        copyright: '',
        licenseName: '',
        licenseText: '',
        [key]: 'Retained human value',
        aiFieldReviews: { copyright: true, licenseName: true },
      });
      const { onUpdate } = await renderBody(packageInfo, {
        data: getParsedInputFileEnrichedWithTestData({
          manualAttributions: {
            [packageInfo.id]: {
              ...packageInfo,
              aiAttributes: {
                fields: {
                  firstParty: { value: false },
                  copyright: { value: 'AI copyright' },
                  licenseName: { value: 'MIT' },
                },
              },
            },
          },
        }),
      });
      await userEvent.click(
        screen.getByRole('button', { name: text.filters.thirdParty }),
      );
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ firstParty: false });
      expect(screen.queryByText('AI copyright')).not.toBeInTheDocument();
      expect(screen.queryByText('MIT')).not.toBeInTheDocument();
    },
  );

  it('styles an omitted readonly attribution type like explicit third party', async () => {
    const packageInfo = faker.opossum.packageInfo({ firstParty: false });
    const { rerenderPackage } = await renderBody(packageInfo, {
      editable: false,
    });
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(
          text.attributionForm.attributionType,
        ),
      }),
    );
    const explicitThirdParty = screen.getAllByText(text.filters.thirdParty)[1];
    const explicitColor = window.getComputedStyle(explicitThirdParty).color;

    rerenderPackage({ ...packageInfo, firstParty: undefined });

    await waitFor(() => {
      const omittedThirdParty = screen.getAllByText(text.filters.thirdParty)[1];
      expect(omittedThirdParty).toBeVisible();
      expect(window.getComputedStyle(omittedThirdParty).color).toBe(
        explicitColor,
      );
    });
  });

  it('lets readonly users inspect the original without restoring it', async () => {
    const packageInfo = faker.opossum.packageInfo({
      packageName: 'Edited name',
    });
    await renderBody(packageInfo, {
      editable: false,
      data: getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: { fields: { packageName: { value: 'AI name' } } },
          },
        },
      }),
    });
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageName),
      }),
    );
    expect(screen.getByText('AI name')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: text.aiReviewView.restoreValue }),
    ).not.toBeInTheDocument();
  });

  it('restores an unreviewed value without changing another field’s review', async () => {
    const packageInfo = faker.opossum.packageInfo({
      firstParty: false,
      copyright: 'Edited holder',
      aiFieldReviews: { packageName: true },
    });
    const { onUpdate } = await renderBody(packageInfo, {
      data: getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              fields: {
                packageName: {
                  value: packageInfo.packageName,
                  deferred: true,
                  reviewed: true,
                },
                copyright: { value: 'Original holder', deferred: true },
              },
            },
          },
        },
      }),
    });
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionForm.copyright),
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
      copyright: 'Original holder',
    });
    expect(screen.getByText(text.aiReviewView.reviewed)).toBeVisible();
  });

  it('confirms a type restore before updating the type, legal values, and reviews together', async () => {
    const original = faker.opossum.packageInfo({ firstParty: true });
    const packageInfo: PackageInfo = {
      ...original,
      id: faker.string.uuid(),
      originalAttributionId: original.id,
      originalAttributionWasPreferred: true,
      aiFieldReviews: {
        firstParty: true,
        copyright: true,
        licenseName: true,
        packageName: true,
      },
    };
    const { onUpdate } = await renderBody(packageInfo, {
      confirmEdits: true,
      data: getParsedInputFileEnrichedWithTestData({
        externalAttributions: { [original.id]: original },
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              fields: {
                firstParty: { value: false, deferred: true },
                copyright: { value: 'AI copyright', deferred: true },
                licenseName: { value: 'MIT', deferred: true },
              },
            },
          },
        },
      }),
    });
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(
          text.attributionForm.attributionType,
        ),
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );
    expect(
      await screen.findByLabelText(CONFIRMATION_DIALOG_LABEL),
    ).toBeVisible();
    expect(onUpdate).not.toHaveBeenCalled();
    await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons.cancel);
    await waitFor(() => {
      expect(
        screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL),
      ).not.toBeInTheDocument();
    });
    expect(onUpdate).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );
    await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons.ok);
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
      firstParty: false,
      copyright: 'AI copyright',
      licenseName: 'MIT',
      licenseText: undefined,
      aiFieldReviews: { packageName: true },
    });
    await waitFor(() => {
      expect(
        screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL),
      ).not.toBeInTheDocument();
    });
  });

  it('preserves the value and review when restoring a preferred attribution is cancelled', async () => {
    const { onUpdate } = await renderReviewedPreferredAttribution();
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageName),
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );
    expect(
      await screen.findByLabelText(CONFIRMATION_DIALOG_LABEL),
    ).toBeVisible();
    expect(onUpdate).not.toHaveBeenCalled();

    await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons.cancel);
    await waitFor(() => {
      expect(
        screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL),
      ).not.toBeInTheDocument();
    });

    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByText(text.aiReviewView.reviewed)).toBeVisible();
    expect(
      screen.getAllByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      })[0],
    ).toHaveTextContent('Current name');
  });

  it('restores the value and clears the review when a preferred-attribution restore is confirmed', async () => {
    const { onUpdate } = await renderReviewedPreferredAttribution();
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageName),
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: text.aiReviewView.restoreValue }),
    );
    expect(
      await screen.findByLabelText(CONFIRMATION_DIALOG_LABEL),
    ).toBeVisible();
    expect(onUpdate).not.toHaveBeenCalled();

    await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons.ok);
    await waitFor(() => {
      expect(
        screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL),
      ).not.toBeInTheDocument();
    });

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
      packageName: 'AI name',
      aiFieldReviews: {},
    });
    expect(
      screen.queryByText(text.aiReviewView.reviewed),
    ).not.toBeInTheDocument();
    expect(screen.getByText(text.auditingOptions.deferred)).toBeVisible();
  });
});

describe('AI review field editing', () => {
  it('does not infer modifications while editing legacy AI content without originals', async () => {
    const packageInfo = faker.opossum.packageInfo({
      packageName: 'Legacy name',
      aiStatus: { isLegacy: true, deferred: false, humanModified: false },
    });
    await renderBody(packageInfo);
    const row = within(
      screen.getByRole('row', {
        name: (name) => name.includes(`${text.attributionColumn.packageName} `),
      }),
    );
    const stateCell = within(row.getAllByRole('cell')[1]);
    expect(stateCell.getByText(text.aiReviewView.aiGenerated)).toBeVisible();
    expect(
      stateCell.queryByLabelText('Human-modified AI icon'),
    ).not.toBeInTheDocument();
    await userEvent.click(
      row.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      }),
    );
    await userEvent.type(
      within(screen.getByRole('dialog')).getByRole('combobox'),
      '-edited',
    );
    expect(stateCell.getByText(text.aiReviewView.aiGenerated)).toBeVisible();
    expect(
      stateCell.queryByLabelText('Human-modified AI icon'),
    ).not.toBeInTheDocument();
  });

  it.each<AiReviewField<'packageName'> | undefined>([
    undefined,
    {},
    { reason: 'No name found', deferred: true },
  ])(
    'tracks additions and reversions with an empty baseline: %j',
    async (field) => {
      const packageInfo = faker.opossum.packageInfo({ packageName: '' });
      const data = getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              fields: field === undefined ? {} : { packageName: { ...field } },
            },
          },
        },
      });
      await renderBody(packageInfo, { data });
      const row = within(
        screen.getByRole('row', {
          name: (name) =>
            name.includes(`${text.attributionColumn.packageName} `),
        }),
      );
      const stateCell = within(row.getAllByRole('cell')[1]);
      await waitFor(() =>
        expect(
          stateCell.getByText(
            field?.deferred
              ? text.auditingOptions.deferred
              : text.aiReviewView.aiGenerated,
          ),
        ).toBeVisible(),
      );
      await userEvent.click(
        row.getByRole('button', {
          name: text.attributionForm.editField(
            text.attributionColumn.packageName,
          ),
        }),
      );
      const input = within(screen.getByRole('dialog')).getByRole('combobox');
      await userEvent.type(input, 'human-added');
      expect(stateCell.getByLabelText('Human-modified AI icon')).toBeVisible();
      expect(
        stateCell.getByText(
          field?.deferred
            ? text.auditingOptions.deferred
            : text.aiReviewView.modified,
        ),
      ).toBeVisible();
      await userEvent.clear(input);
      expect(stateCell.getByLabelText('AI generated icon')).toBeVisible();
      expect(
        stateCell.queryByLabelText('Human-modified AI icon'),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    { original: false, deferred: false },
    { original: false, deferred: true },
    { original: true, deferred: false },
    { original: true, deferred: true },
  ])(
    'tracks attribution-type toggles and reversions, original=$original, deferred=$deferred',
    async ({ original, deferred }) => {
      const packageInfo = faker.opossum.packageInfo({ firstParty: original });
      const data = getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              fields: {
                firstParty: {
                  value: original,
                  deferred,
                  reason: 'AI attribution-type decision',
                },
              },
            },
          },
        },
      });
      await renderBody(packageInfo, { data });
      await screen.findByText('AI attribution-type decision');
      const row = within(
        screen.getByRole('row', {
          name: (name) => name.includes(text.attributionForm.attributionType),
        }),
      );
      const stateCell = within(row.getAllByRole('cell')[1]);
      expect(stateCell.getByLabelText('AI generated icon')).toBeVisible();
      await userEvent.click(
        row.getByRole('button', {
          name: original
            ? text.filters.thirdParty
            : text.packageLists.firstParty,
        }),
      );
      expect(
        stateCell.getByText(
          deferred ? text.auditingOptions.deferred : text.aiReviewView.modified,
        ),
      ).toBeVisible();
      expect(stateCell.getByLabelText('Human-modified AI icon')).toBeVisible();
      await userEvent.click(
        row.getByRole('button', {
          name: original
            ? text.packageLists.firstParty
            : text.filters.thirdParty,
        }),
      );
      expect(
        stateCell.getByText(
          deferred
            ? text.auditingOptions.deferred
            : text.aiReviewView.aiGenerated,
        ),
      ).toBeVisible();
      expect(stateCell.getByLabelText('AI generated icon')).toBeVisible();
      expect(
        stateCell.queryByLabelText('Human-modified AI icon'),
      ).not.toBeInTheDocument();
    },
  );

  it.each([false, true])(
    'updates a single chip while editing and reverting, deferred=%s',
    async (deferred) => {
      const packageInfo = faker.opossum.packageInfo({
        packageName: 'original',
      });
      const data = getParsedInputFileEnrichedWithTestData({
        manualAttributions: {
          [packageInfo.id]: {
            ...packageInfo,
            aiAttributes: {
              fields: { packageName: { value: 'original', deferred } },
            },
          },
        },
      });
      await renderBody(packageInfo, { data });
      const row = within(
        screen.getByRole('row', {
          name: (name) =>
            name.includes(`${text.attributionColumn.packageName} `),
        }),
      );
      const stateCell = within(row.getAllByRole('cell')[1]);
      await waitFor(() =>
        expect(
          stateCell.getByText(
            deferred
              ? text.auditingOptions.deferred
              : text.aiReviewView.aiGenerated,
          ),
        ).toBeVisible(),
      );
      expect(stateCell.getByLabelText('AI generated icon')).toBeVisible();
      await userEvent.click(
        row.getByRole('button', {
          name: text.attributionForm.editField(
            text.attributionColumn.packageName,
          ),
        }),
      );
      const input = within(screen.getByRole('dialog')).getByRole('combobox');
      await userEvent.type(input, '-changed');
      expect(
        stateCell.getByText(
          deferred ? text.auditingOptions.deferred : text.aiReviewView.modified,
        ),
      ).toBeVisible();
      expect(stateCell.getByLabelText('Human-modified AI icon')).toBeVisible();
      expect(
        stateCell.queryByLabelText('AI generated icon'),
      ).not.toBeInTheDocument();
      await userEvent.clear(input);
      await userEvent.type(input, 'original');
      expect(
        stateCell.getByText(
          deferred
            ? text.auditingOptions.deferred
            : text.aiReviewView.aiGenerated,
        ),
      ).toBeVisible();
      expect(stateCell.getByLabelText('AI generated icon')).toBeVisible();
      expect(
        stateCell.queryByLabelText('Human-modified AI icon'),
      ).not.toBeInTheDocument();
    },
  );

  it('updates the draft while typing without expanding the row, and retains changes after Escape and reopening', async () => {
    const { onUpdate } = await renderBody(
      faker.opossum.packageInfo({ packageName: 'original' }),
    );
    const expand = screen.getByRole('button', {
      name: text.aiReviewView.expandField(text.attributionColumn.packageName),
    });
    const editLabel = text.attributionForm.editField(
      text.attributionColumn.packageName,
    );
    await userEvent.click(screen.getByRole('button', { name: editLabel }));
    await userEvent.type(screen.getByRole('combobox'), '-changed');
    expect(onUpdate).toHaveBeenLastCalledWith({
      packageName: 'original-changed',
    });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: editLabel })).toHaveTextContent(
      'original-changed',
    );
    await userEvent.click(screen.getByRole('button', { name: editLabel }));
    expect(screen.getByRole('combobox')).toHaveValue('original-changed');
  });

  it.each(['mouse', 'keyboard'] as const)(
    'applies a suggestion by %s without expanding the row',
    async (activation) => {
      const { onUpdate } = await renderBody(
        faker.opossum.packageInfo({ packageType: '' }),
      );
      const expand = screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageType),
      });
      await userEvent.click(
        screen.getByRole('button', {
          name: text.attributionForm.editField(
            text.attributionColumn.packageType,
          ),
        }),
      );
      const input = screen.getByRole('combobox');
      expect(input).toHaveFocus();
      expect(screen.getByRole('listbox')).toBeVisible();
      await userEvent.type(input, 'car');
      expect(onUpdate).toHaveBeenLastCalledWith({ packageType: 'car' });
      if (activation === 'mouse') {
        await userEvent.click(
          await screen.findByRole('option', { name: /cargo/ }),
        );
      } else {
        await userEvent.keyboard('{ArrowDown}{Enter}');
      }
      expect(onUpdate).toHaveBeenLastCalledWith({ packageType: 'cargo' });
      expect(input).toHaveValue('cargo');
      expect(expand).toHaveAttribute('aria-expanded', 'false');
    },
  );

  it('edits multiline copyright from expanded details and updates both displays', async () => {
    await renderBody(
      faker.opossum.packageInfo({ firstParty: false, copyright: 'initial' }),
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionForm.copyright),
      }),
    );
    const editLabel = text.attributionForm.editField(
      text.attributionForm.copyright,
    );
    await userEvent.click(
      screen.getAllByRole('button', { name: editLabel })[1],
    );
    const input = screen.getByRole('textbox', {
      name: text.attributionForm.copyright,
    });
    await userEvent.clear(input);
    await userEvent.type(input, 'first{Enter}second');
    expect(input).toHaveValue('first\nsecond');
    await userEvent.keyboard('{Escape}');
    const displays = screen.getAllByRole('button', { name: editLabel });
    expect(displays).toHaveLength(2);
    displays.forEach((button) =>
      expect(button).toHaveTextContent('first second'),
    );
    expect(
      screen.getByRole('button', {
        name: text.aiReviewView.collapseField(text.attributionForm.copyright),
      }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('edits comments inline and retains typed newlines after leaving the input', async () => {
    const { onUpdate } = await renderBody(
      faker.opossum.packageInfo({ comment: 'initial' }),
    );
    const comment = within(
      screen.getByRole('region', { name: text.attributionForm.comment }),
    );
    await userEvent.click(
      comment.getByRole('button', {
        name: text.attributionForm.editField(text.attributionForm.comment),
      }),
    );
    const input = comment.getByRole('textbox');
    await userEvent.type(input, '{Enter}second');
    expect(onUpdate).toHaveBeenLastCalledWith({ comment: 'initial\nsecond' });
    await userEvent.click(
      screen.getByRole('heading', {
        name: text.attributionColumn.packageCoordinates,
      }),
    );
    expect(comment.queryByRole('textbox')).not.toBeInTheDocument();
    expect(comment.getByRole('button')).toHaveTextContent('initial second');
  });

  it.each(['cancel', 'ok'] as const)(
    'opens without warning and handles %s on the first preferred-attribution modification',
    async (decision) => {
      const original = faker.opossum.packageInfo({
        firstParty: false,
        copyright: 'Original',
      });
      const { onUpdate } = await renderBody(
        {
          ...original,
          id: faker.string.uuid(),
          originalAttributionId: original.id,
          originalAttributionWasPreferred: true,
        },
        {
          confirmEdits: true,
          data: getParsedInputFileEnrichedWithTestData({
            externalAttributions: { [original.id]: original },
          }),
        },
      );
      const editLabel = text.attributionForm.editField(
        text.attributionForm.copyright,
      );
      await userEvent.click(screen.getByRole('button', { name: editLabel }));
      expect(
        screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL),
      ).not.toBeInTheDocument();
      await userEvent.type(
        screen.getByRole('textbox', { name: text.attributionForm.copyright }),
        'X',
      );
      expect(
        await screen.findByLabelText(CONFIRMATION_DIALOG_LABEL),
      ).toBeVisible();
      expect(onUpdate).not.toHaveBeenCalled();
      await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons[decision]);
      expect(
        await screen.findByRole('textbox', {
          name: text.attributionForm.copyright,
        }),
      ).toHaveValue(decision === 'ok' ? 'OriginalX' : 'Original');
      expect(onUpdate.mock.calls).toEqual(
        decision === 'ok' ? [[{ copyright: 'OriginalX' }]] : [],
      );
    },
  );

  it('preserves custom license text when typing and applying an SPDX fix', async () => {
    const { onUpdate } = await renderBody(
      faker.opossum.packageInfo({
        firstParty: false,
        licenseName: 'MIT',
        licenseText: 'Custom license text',
      }),
      {
        data: getParsedInputFileEnrichedWithTestData({
          frequentLicenses: {
            nameOrder: [
              { shortName: 'MIT', fullName: 'MIT License' },
              { shortName: 'Apache-2.0', fullName: 'Apache License 2.0' },
            ],
            texts: {},
          },
        }),
      },
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.licenseExpression,
        ),
      }),
    );
    const input = screen.getByRole('combobox');
    await userEvent.clear(input);
    await userEvent.type(input, 'MIT and Apache-2.0');
    await userEvent.click(await screen.findByText('capitalized'));
    expect(input).toHaveValue('MIT AND Apache-2.0');
    expect(onUpdate).toHaveBeenLastCalledWith({
      licenseName: 'MIT AND Apache-2.0',
    });
    expect(
      onUpdate.mock.calls.every(
        ([patch]) => !Object.hasOwn(patch, 'licenseText'),
      ),
    ).toBe(true);
  });
});

describe('AI review editor dismissal and focus', () => {
  it('keeps the popover intact during an outside press and closes it on release', async () => {
    await renderBody(faker.opossum.packageInfo({ packageType: '' }));
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageType,
        ),
      }),
    );
    await user.type(screen.getByRole('combobox'), 'car');
    const input = screen.getByRole('combobox');
    const backdrop = screen.getByTestId('attribution-field-editor-backdrop');
    await user.pointer({ target: backdrop, keys: '[MouseLeft>]' });
    expect(input).toBeVisible();
    expect(screen.getByRole('listbox')).toBeVisible();
    await user.pointer({ target: backdrop, keys: '[/MouseLeft]' });
    expect(input).not.toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageType,
        ),
      }),
    ).toHaveTextContent('car');
  });

  it('keeps the input focused and suggestions visible when clicking the popover heading', async () => {
    await renderBody(faker.opossum.packageInfo({ packageType: '' }));
    await userEvent.click(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageType,
        ),
      }),
    );
    const input = screen.getByRole('combobox');
    await userEvent.click(
      screen.getByText(text.attributionColumn.packageType, {
        selector: 'label',
      }),
    );
    expect(input).toHaveFocus();
    expect(screen.getByRole('listbox')).toBeVisible();
  });

  it.each(['mouse', 'keyboard'] as const)(
    'restores trigger focus after Escape only for %s activation',
    async (activation) => {
      await renderBody(faker.opossum.packageInfo({ packageName: 'original' }));
      const trigger = screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      });
      expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).not.toHaveAttribute('aria-controls');
      if (activation === 'mouse') {
        await userEvent.click(trigger);
      } else {
        trigger.focus();
        await userEvent.keyboard('{Enter}');
      }
      expect(screen.getByRole('combobox')).toHaveFocus();
      const dialog = screen.getByRole('dialog', {
        name: text.attributionColumn.packageName,
      });
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(trigger).toHaveAttribute('aria-controls', dialog.id);
      expect(within(dialog).getByRole('combobox')).toHaveFocus();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).not.toHaveAttribute('aria-controls');
      expect(trigger.matches(':focus')).toBe(activation === 'keyboard');
    },
  );
});

describe('AI review attribution reset', () => {
  it('closes popovers and collapses expanded rows when switching attributions', async () => {
    const packageInfo = faker.opossum.packageInfo({ packageName: 'original' });
    const { rerenderPackage } = await renderBody(packageInfo);
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageName),
      }),
    );
    await userEvent.click(
      screen.getAllByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      })[0],
    );
    expect(screen.getByRole('combobox')).toBeVisible();
    rerenderPackage({
      ...packageInfo,
      id: faker.string.uuid(),
      packageName: 'next package',
    });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageName),
      }),
    ).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      }),
    );
    expect(screen.getByRole('combobox')).toHaveValue('next package');
  });

  it('preserves open inputs and expansion when values change on the same attribution', async () => {
    const packageInfo = faker.opossum.packageInfo({ packageName: 'before' });
    const { rerenderPackage } = await renderBody(packageInfo);
    await userEvent.click(
      screen.getByRole('button', {
        name: text.aiReviewView.expandField(text.attributionColumn.packageName),
      }),
    );
    await userEvent.click(
      screen.getAllByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      })[0],
    );
    rerenderPackage({ ...packageInfo, packageName: 'updated' });
    expect(screen.getByRole('combobox')).toHaveValue('updated');
    expect(
      screen.getByRole('button', {
        name: text.aiReviewView.collapseField(
          text.attributionColumn.packageName,
        ),
        hidden: true,
      }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes an open input when editability is removed and does not reopen it when restored', async () => {
    const packageInfo = faker.opossum.packageInfo({ packageName: 'package' });
    const { rerenderPackage } = await renderBody(packageInfo);
    await userEvent.click(
      screen.getByRole('button', {
        name: text.attributionForm.editField(
          text.attributionColumn.packageName,
        ),
      }),
    );
    expect(screen.getByRole('combobox')).toBeVisible();
    rerenderPackage(packageInfo, false);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    rerenderPackage(packageInfo, true);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('closes the inline comment and displays the next attribution value', async () => {
    const packageInfo = faker.opossum.packageInfo({ comment: 'First comment' });
    const { rerenderPackage } = await renderBody(packageInfo);
    await userEvent.click(
      screen.getByRole('button', {
        name: text.attributionForm.editField(text.attributionForm.comment),
      }),
    );
    expect(
      screen.getByRole('textbox', { name: text.attributionForm.comment }),
    ).toBeVisible();
    rerenderPackage({
      ...packageInfo,
      id: faker.string.uuid(),
      comment: 'Second comment',
    });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText('Second comment')).toBeVisible();
  });
});
