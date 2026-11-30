// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import type {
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
import type { AttributionFormBodyProps } from '../../AttributionForm/attribution-form.types';
import { AiReviewAttributionFormBody } from '../ai-review-attribution-form-body';

function EditableForm({
  packageInfo,
  onEdit,
}: Pick<AttributionFormBodyProps, 'packageInfo' | 'onEdit'>) {
  const [draft, setDraft] = useState(packageInfo);
  return (
    <AiReviewAttributionFormBody
      packageInfo={draft}
      onEdit={onEdit}
      onUpdate={(patch) => setDraft((current) => ({ ...current, ...patch }))}
    />
  );
}

function ConfirmedEditableForm({ packageInfo }: { packageInfo: PackageInfo }) {
  const [draft, setDraft] = useState(packageInfo);
  const { confirm, dialog } = useConfirmAttributionEdit(draft);
  return (
    <>
      <AiReviewAttributionFormBody
        packageInfo={draft}
        onEdit={confirm}
        onUpdate={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      />
      {dialog}
    </>
  );
}

async function renderForm(
  overrides: Partial<PackageInfo>,
  data?: ParsedFileContent,
) {
  const packageInfo = faker.opossum.packageInfo({
    firstParty: false,
    ...overrides,
  });
  const onEdit = vi.fn((confirm: () => unknown) =>
    Promise.resolve(confirm()).then(() => true),
  );
  await renderComponent(
    <EditableForm packageInfo={packageInfo} onEdit={onEdit} />,
    { data },
  );
  return { packageInfo, onEdit };
}

function preferredDraft(original: PackageInfo): PackageInfo {
  return {
    ...original,
    id: faker.string.uuid(),
    originalAttributionId: original.id,
    originalAttributionWasPreferred: true,
  };
}

describe('AI Review field editing', () => {
  it('writes each keystroke into the attribution draft and keeps it after Escape', async () => {
    const { packageInfo } = await renderForm({ packageName: 'original' });
    const trigger = screen.getByRole('button', { name: 'Edit Component Name' });
    await userEvent.click(trigger);
    expect(screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL)).toBeNull();
    const input = await screen.findByRole('combobox', {
      name: 'Component Name',
    });
    await userEvent.type(input, '-changed');
    expect(input).toHaveValue('original-changed');
    await userEvent.keyboard('{Escape}');
    expect(
      screen.queryByRole('combobox', { name: 'Component Name' }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Edit Component Name' }),
    ).toHaveTextContent('original-changed');
    await userEvent.click(
      screen.getByRole('button', { name: 'Edit Component Name' }),
    );
    expect(
      await screen.findByRole('combobox', { name: 'Component Name' }),
    ).toHaveValue('original-changed');
    expect(packageInfo.packageName).toBe('original');
  });

  it('shows the same updated value in the summary and expanded detail', async () => {
    await renderForm({ copyright: 'initial' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Expand Copyright' }),
    );
    const editors = screen.getAllByRole('button', { name: 'Edit Copyright' });
    await userEvent.click(editors[editors.length - 1]);
    const input = await screen.findByRole('textbox', { name: 'Copyright' });
    await userEvent.clear(input);
    await userEvent.type(input, 'first{Enter}second');
    expect(input).toHaveValue('first\nsecond');
    await userEvent.keyboard('{Escape}');
    screen
      .getAllByRole('button', { name: 'Edit Copyright' })
      .forEach((button) => {
        expect(button).toHaveTextContent('first second');
      });
  });

  it('keeps comment editing inline and saves changes as they are typed', async () => {
    await renderForm({ comment: 'initial' });
    const comment = within(screen.getByRole('region', { name: 'Comment' }));
    await userEvent.click(
      comment.getByRole('button', { name: 'Edit Comment' }),
    );
    const input = comment.getByRole('textbox', { name: 'Comment' });
    await userEvent.type(input, '{Enter}second');
    expect(input).toHaveValue('initial\nsecond');
    await userEvent.click(
      screen.getByRole('heading', {
        name: text.attributionColumn.packageCoordinates,
      }),
    );
    expect(comment.queryByRole('textbox')).toBeNull();
    expect(
      comment.getByRole('button', { name: 'Edit Comment' }),
    ).toHaveTextContent('initial second');
  });

  it('opens without confirmation and confirms the first actual modification', async () => {
    const original = faker.opossum.packageInfo({ copyright: 'Original' });
    const draft = preferredDraft(original);
    await renderComponent(<ConfirmedEditableForm packageInfo={draft} />, {
      data: getParsedInputFileEnrichedWithTestData({
        externalAttributions: { [original.id]: original },
      }),
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Edit Copyright' }),
    );
    const input = await screen.findByRole('textbox', { name: 'Copyright' });
    expect(screen.queryByLabelText(CONFIRMATION_DIALOG_LABEL)).toBeNull();
    await userEvent.type(input, 'X');
    expect(
      await screen.findByLabelText(CONFIRMATION_DIALOG_LABEL),
    ).toBeVisible();
    await clickPopupButton(CONFIRMATION_DIALOG_LABEL, text.buttons.ok);
    const updatedInput = await screen.findByRole('textbox', {
      name: 'Copyright',
    });
    await userEvent.type(updatedInput, 'updated');
    expect(updatedInput).toHaveValue('OriginalXupdated');
  });
});
