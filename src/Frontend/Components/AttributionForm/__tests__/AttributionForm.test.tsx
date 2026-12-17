// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
// SPDX-FileCopyrightText: Nico Carl <nicocarl@protonmail.com>
//
// SPDX-License-Identifier: Apache-2.0
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  Criticality,
  type PackageInfo,
  RawCriticality,
} from '../../../../shared/shared-types';
import { text } from '../../../../shared/text';
import { faker } from '../../../../testing/Faker';
import {
  expectAiStatusBadges,
  expectAiStatusIcons,
} from '../../../../testing/ui';
import { OpossumColors } from '../../../shared-styles';
import { setTemporaryDisplayPackageInfo } from '../../../state/actions/resource-actions/all-views-simple-actions';
import { setUserSetting } from '../../../state/actions/user-settings-actions/user-settings-actions';
import { useAppDispatch } from '../../../state/hooks';
import { getTemporaryDisplayPackageInfo } from '../../../state/selectors/resource-selectors';
import { getParsedInputFileEnrichedWithTestData } from '../../../test-helpers/general-test-helpers';
import { renderComponent } from '../../../test-helpers/render';
import { generatePurl } from '../../../util/handle-purl';
import type { Confirm } from '../../ConfirmationDialog/ConfirmationDialog';
import type { PackagePatch } from '../attribution-form.types';
import { AttributionForm as FormContainer } from '../AttributionForm';
import { AuditAttributionFormBody } from '../audit-attribution-form-body';

function AttributionForm(props: {
  packageInfo: PackageInfo;
  onUpdate?: (patch: PackagePatch) => void;
  onEdit?: Confirm;
  dimmed?: boolean;
  interactionBlocked?: boolean;
}) {
  const dispatch = useAppDispatch();
  const onUpdate =
    props.onUpdate ??
    ((patch: PackagePatch) =>
      dispatch(
        setTemporaryDisplayPackageInfo({ ...props.packageInfo, ...patch }),
      ));
  return (
    <FormContainer {...props} onUpdate={onUpdate}>
      <AuditAttributionFormBody
        packageInfo={props.packageInfo}
        onUpdate={onUpdate}
        onEdit={props.onEdit}
      />
    </FormContainer>
  );
}

describe('AttributionForm', () => {
  describe('attribution type', () => {
    it('changes the attribution type after confirmation', async () => {
      const packageInfo = faker.opossum.packageInfo({ firstParty: false });
      const onEdit = vi.fn((onConfirm: () => unknown) => {
        void onConfirm();
        return Promise.resolve(true);
      });
      const onUpdate = vi.fn();
      await renderComponent(
        <AttributionForm
          packageInfo={packageInfo}
          onEdit={onEdit}
          onUpdate={onUpdate}
        />,
      );

      await userEvent.click(
        screen.getByRole('button', { name: text.filters.firstParty }),
      );

      expect(onEdit).toHaveBeenCalledOnce();
      expect(onUpdate).toHaveBeenCalledWith({ firstParty: true });
    });

    it('ignores clicks on the selected attribution type', async () => {
      const packageInfo = faker.opossum.packageInfo({ firstParty: false });
      const onEdit = vi.fn((onConfirm: () => unknown) => {
        void onConfirm();
        return Promise.resolve(true);
      });
      await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={onEdit} />,
      );

      await userEvent.click(
        screen.getByRole('button', { name: text.filters.thirdParty }),
      );

      expect(onEdit).not.toHaveBeenCalled();
    });

    it('disables the attribution type when the form is read-only', async () => {
      await renderComponent(
        <AttributionForm packageInfo={faker.opossum.packageInfo()} />,
      );

      expect(
        screen.getByRole('button', { name: text.filters.firstParty }),
      ).toBeDisabled();
    });
  });

  describe('PURL handling', () => {
    it('confirms ordinary package edits before updating the form state', async () => {
      const packageInfo = faker.opossum.packageInfo({ packageName: 'before' });
      const onEdit = vi.fn();
      const { store } = await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={onEdit} />,
      );

      const packageName = screen.getByDisplayValue('before');
      await userEvent.clear(packageName);
      await userEvent.type(packageName, 'after');

      expect(onEdit).toHaveBeenCalled();
      expect(getTemporaryDisplayPackageInfo(store.getState()).packageName).toBe(
        undefined,
      );
    });

    it('copies PURL to clipboard', async () => {
      const writeText = vi.fn();
      vi.stubGlobal('navigator', {
        clipboard: { writeText },
      });
      const packageInfo = faker.opossum.packageInfo();
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      await userEvent.click(
        screen.getByLabelText(text.attributionColumn.copyToClipboard),
      );

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith(generatePurl(packageInfo));
    });

    it('pastes PURL from clipboard', async () => {
      const packageInfo = faker.opossum.packageInfo({
        packageName: 'before',
        packageVersion: '1.0.0',
        packageType: 'npm',
      });
      const readText = vi.fn().mockReturnValue('pkg:npm/after@2.0.0');
      const onEdit = vi.fn((onConfirm) => {
        void onConfirm();
        return Promise.resolve(true);
      });
      vi.stubGlobal('navigator', {
        clipboard: { readText },
      });

      const { store } = await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={onEdit} />,
      );

      await userEvent.click(
        screen.getByLabelText(text.attributionColumn.pasteFromClipboard),
      );

      expect(readText).toHaveBeenCalledTimes(1);
      expect(onEdit).toHaveBeenCalledOnce();
      expect(getTemporaryDisplayPackageInfo(store.getState())).toMatchObject({
        packageName: 'after',
        packageVersion: '2.0.0',
        packageType: 'npm',
      });
    });

    it('confirms before URL enrichment', async () => {
      const onEdit = vi.fn();
      await renderComponent(
        <AttributionForm
          packageInfo={faker.opossum.packageInfo({
            packageName: 'package',
            packageType: 'npm',
            url: undefined,
            copyright: undefined,
            licenseName: undefined,
          })}
          onEdit={onEdit}
        />,
      );

      await userEvent.click(
        screen.getByLabelText(text.attributionColumn.getUrlAndLegal),
      );

      expect(onEdit).toHaveBeenCalledTimes(1);
    });
  });

  describe('chips at the top of the attribution form', () => {
    it('renders a source name, if it is defined', async () => {
      const packageInfo: PackageInfo = {
        source: faker.opossum.source(),
        criticality: Criticality.None,
        id: faker.string.uuid(),
      };
      await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
        data: getParsedInputFileEnrichedWithTestData({}),
      });

      expect(
        await screen.findByText(packageInfo.source!.name),
      ).toBeInTheDocument();
    });

    it('renders the name of the original source for external attributions', async () => {
      const source = faker.opossum.source({
        additionalName: faker.company.name(),
      });
      const packageInfo = faker.opossum.packageInfo({
        source,
      });

      await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
        data: getParsedInputFileEnrichedWithTestData({}),
      });

      expect(
        await screen.findByText(source.additionalName!),
      ).toBeInTheDocument();
    });

    it('renders from the DB if external attribution source is defined there', async () => {
      const source = faker.opossum.source({
        additionalName: faker.company.name(),
      });
      const packageInfo = faker.opossum.packageInfo({
        source,
      });

      await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
        data: getParsedInputFileEnrichedWithTestData({
          externalAttributionSources: {
            [source.additionalName!]: { name: 'pretty name', priority: 1 },
          },
        }),
      });

      expect(await screen.findByText('pretty name')).toBeInTheDocument();
    });

    it('renders original signal source for manual attributions', async () => {
      const source = faker.opossum.source();
      const packageInfo = faker.opossum.packageInfo({
        originalAttributionSource: source,
      });

      await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
        data: getParsedInputFileEnrichedWithTestData({}),
      });

      expect(
        await screen.findByText(
          text.attributionColumn.originallyFrom + source.name,
        ),
      ).toBeInTheDocument();
    });

    it('renders a chip for follow-up', async () => {
      const packageInfo = faker.opossum.packageInfo();
      const { store } = await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={vi.fn()} />,
      );

      expect(
        getTemporaryDisplayPackageInfo(store.getState()).followUp,
      ).toBeUndefined();

      await userEvent.click(screen.getByText(text.auditingOptions.add));
      await userEvent.click(
        screen.getByRole('menuitem', { name: text.auditingOptions.followUp }),
      );
      await userEvent.keyboard('{Escape}');

      expect(getTemporaryDisplayPackageInfo(store.getState()).followUp).toBe(
        true,
      );
    });

    it('renders a chip for exclude from notice', async () => {
      const packageInfo = faker.opossum.packageInfo();
      const { store } = await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={vi.fn()} />,
      );

      expect(
        getTemporaryDisplayPackageInfo(store.getState()).excludeFromNotice,
      ).toBeUndefined();

      await userEvent.click(screen.getByText(text.auditingOptions.add));
      await userEvent.click(
        screen.getByText(text.auditingOptions.excludedFromNotice),
      );
      await userEvent.keyboard('{Escape}');
      expect(
        getTemporaryDisplayPackageInfo(store.getState()).excludeFromNotice,
      ).toBe(true);
    });

    it('renders a chip for needs review', async () => {
      const packageInfo = faker.opossum.packageInfo();
      const { store } = await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={vi.fn()} />,
      );

      expect(
        getTemporaryDisplayPackageInfo(store.getState()).needsReview,
      ).toBeUndefined();

      await userEvent.click(screen.getByText(text.auditingOptions.add));
      await userEvent.click(screen.getByText(text.auditingOptions.needsReview));
      await userEvent.keyboard('{Escape}');

      expect(getTemporaryDisplayPackageInfo(store.getState()).needsReview).toBe(
        true,
      );
    });

    it('does not render an add button when no interactive options are unselected', async () => {
      const packageInfo = faker.opossum.packageInfo({
        excludeFromNotice: true,
        followUp: true,
        needsReview: true,
        preferred: true,
      });
      await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={vi.fn()} />,
      );

      expect(
        screen.queryByText(text.auditingOptions.add),
      ).not.toBeInTheDocument();
    });

    it('renders a chip for preferred', async () => {
      const packageInfo = faker.opossum.packageInfo({ preferred: true });
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(
        screen.getByTestId('auditing-option-preferred'),
      ).toBeInTheDocument();
    });

    it('renders a chip for was-preferred', async () => {
      const packageInfo = faker.opossum.packageInfo({ wasPreferred: true });
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(
        screen.getByTestId('auditing-option-was-preferred'),
      ).toBeInTheDocument();
    });

    it('renders a chip for pre-selected signals', async () => {
      const packageInfo = faker.opossum.packageInfo({ preSelected: true });
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(
        screen.getByTestId('auditing-option-pre-selected'),
      ).toBeInTheDocument();
    });

    it('renders a chip showing the confidence', async () => {
      const packageInfo = faker.opossum.packageInfo({});
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(
        screen.getByTestId('auditing-option-confidence'),
      ).toBeInTheDocument();
    });

    it('renders a chip for modified preferred', async () => {
      const originalPackageInfo = faker.opossum.packageInfo({
        packageName: 'original',
        wasPreferred: true,
        originalAttributionWasPreferred: true,
      });
      const packageInfo = faker.opossum.packageInfo({
        ...originalPackageInfo,
        id: 'newId',
        originalAttributionId: originalPackageInfo.id,
        packageName: 'changed',
        wasPreferred: false,
      });

      await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
        data: getParsedInputFileEnrichedWithTestData({
          externalAttributions: {
            [originalPackageInfo.id]: originalPackageInfo,
            [packageInfo.id]: packageInfo,
          },
        }),
      });

      expect(
        await screen.findByText(text.auditingOptions.modifiedPreferred),
      ).toBeInTheDocument();
    });

    describe('criticality chip', () => {
      [Criticality.Medium, Criticality.High].forEach((criticality) => {
        it(`renders a chip for ${RawCriticality[criticality]} criticality`, async () => {
          const packageInfo = faker.opossum.packageInfo({
            criticality,
          });

          await renderComponent(<AttributionForm packageInfo={packageInfo} />);

          const criticalityChip = screen.queryByTestId(
            'auditing-option-criticality',
          );
          expect(criticalityChip).toBeInTheDocument();
          expect(criticalityChip).toHaveTextContent(
            text.auditingOptions[
              criticality !== Criticality.None
                ? criticality
                : Criticality.Medium
            ],
          );
        });
      });

      it('does not render a criticality chip if showing criticality is disabled', async () => {
        const packageInfo = faker.opossum.packageInfo({
          criticality: Criticality.Medium,
        });

        await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
          actions: [setUserSetting({ showCriticality: false })],
        });

        const criticalityChip = screen.queryByTestId(
          'auditing-option-criticality',
        );
        expect(criticalityChip).not.toBeInTheDocument();
      });
    });

    describe('classification chip', () => {
      it('renders a chip for items with classification', async () => {
        const packageInfo = faker.opossum.packageInfo({
          classification: 1,
        });

        await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
          actions: [setUserSetting({ showClassifications: true })],
        });

        const classificationChip = screen.getByTestId(
          'auditing-option-classification',
        );
        expect(classificationChip).toBeInTheDocument();
      });

      it('does not render a chip for if showing of classification items is disabled', async () => {
        const packageInfo = faker.opossum.packageInfo({
          classification: 1,
        });

        await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
          actions: [setUserSetting({ showClassifications: false })],
        });

        const classificationChip = screen.queryByTestId(
          'auditing-option-classification',
        );
        expect(classificationChip).not.toBeInTheDocument();
      });

      it.each([0, undefined])(
        'does not render a chip for classification %s',
        async (classification) => {
          const packageInfo = faker.opossum.packageInfo({
            classification,
          });

          await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
            actions: [setUserSetting({ showClassifications: true })],
          });

          const classificationChip = screen.queryByTestId(
            'auditing-option-classification',
          );
          expect(classificationChip).not.toBeInTheDocument();
        },
      );

      it('shows the correct text if configured', async () => {
        const packageInfo = faker.opossum.packageInfo({
          classification: 1,
        });
        const classificationText = faker.word.words();

        await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
          data: getParsedInputFileEnrichedWithTestData({
            config: {
              classifications: {
                1: classificationText,
              },
            },
          }),
        });

        const classificationChip = screen.getByTestId(
          'auditing-option-classification',
        );
        expect(classificationChip).toBeInTheDocument();
        expect(
          await within(classificationChip).findByText(classificationText),
        ).toBeInTheDocument();
      });

      it('shows empty text if no configuration', async () => {
        const packageInfo = faker.opossum.packageInfo({
          classification: 1,
        });
        await renderComponent(<AttributionForm packageInfo={packageInfo} />);

        const classificationChip = screen.getByTestId(
          'auditing-option-classification',
        );
        expect(classificationChip).toBeInTheDocument();
        expect(classificationChip).toHaveTextContent('C');
      });
    });

    it('explains the Deferred badge when hovering its label', async () => {
      const packageInfo = faker.opossum.packageInfo({
        aiStatus: { deferred: true },
      });
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);
      const badge = screen.getByTestId('auditing-option-deferred');

      await userEvent.hover(
        within(badge).getByText(text.auditingOptions.deferred),
      );

      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        text.auditingOptions.deferredTooltip,
      );
      expect(badge).toHaveAccessibleDescription(
        text.auditingOptions.deferredTooltip,
      );
    });

    it.each([
      {
        name: 'ordinary attribution',
        aiStatus: undefined,
        expected: [],
        expectedIcons: [],
      },
      {
        name: 'AI attribution without flags',
        aiStatus: { deferred: false },
        expected: [text.auditingOptions.aiGenerated],
        expectedIcons: ['AI generated icon'],
      },
      {
        name: 'unmodified AI attribution without deferred fields',
        aiStatus: { humanModified: false, deferred: false },
        expected: [text.auditingOptions.aiGenerated],
        expectedIcons: ['AI generated icon'],
      },
      {
        name: 'human-modified attribution without deferred fields',
        aiStatus: { humanModified: true, deferred: false },
        expected: [
          text.auditingOptions.aiGenerated,
          text.auditingOptions.humanModified,
        ],
        expectedIcons: ['AI generated icon', 'Human-modified AI icon'],
      },
      {
        name: 'deferred attribution without a human-modified flag',
        aiStatus: { deferred: true },
        expected: [text.auditingOptions.deferred],
        expectedIcons: ['Deferred AI icon'],
      },
      {
        name: 'unmodified attribution with deferred fields',
        aiStatus: { humanModified: false, deferred: true },
        expected: [text.auditingOptions.deferred],
        expectedIcons: ['Deferred AI icon'],
      },
      {
        name: 'human-modified attribution with deferred fields',
        aiStatus: { humanModified: true, deferred: true },
        expected: [
          text.auditingOptions.deferred,
          text.auditingOptions.humanModified,
        ],
        expectedIcons: ['Deferred AI icon', 'Human-modified AI icon'],
      },
    ])(
      'shows the expected AI badges for $name',
      async ({ aiStatus, expected, expectedIcons }) => {
        const packageInfo = faker.opossum.packageInfo({ aiStatus });
        await renderComponent(<AttributionForm packageInfo={packageInfo} />, {
          data: getParsedInputFileEnrichedWithTestData({}),
        });

        await expectAiStatusBadges(
          expected,
          screen.getByTestId('attribution-form-wrapper'),
        );
        await expectAiStatusIcons(
          expectedIcons,
          screen.getByTestId('attribution-form-wrapper'),
        );
      },
    );

    it.each([
      {
        id: 'ai-generated',
        aiStatus: { deferred: false },
        iconLabel: 'AI generated icon',
        backgroundColor: OpossumColors.lightBlue,
        iconColor: OpossumColors.darkBlue,
      },
      {
        id: 'human-modified',
        aiStatus: { humanModified: true, deferred: false },
        iconLabel: 'Human-modified AI icon',
        backgroundColor: OpossumColors.lavender,
        iconColor: OpossumColors.darkBlue,
      },
      {
        id: 'deferred',
        aiStatus: { deferred: true },
        iconLabel: 'Deferred AI icon',
        backgroundColor: OpossumColors.mediumOrange,
        iconColor: OpossumColors.black,
      },
    ])(
      'uses the expected colors and icon for the $id badge',
      async ({ id, aiStatus, iconLabel, backgroundColor, iconColor }) => {
        await renderComponent(
          <AttributionForm
            packageInfo={faker.opossum.packageInfo({ aiStatus })}
          />,
          { data: getParsedInputFileEnrichedWithTestData({}) },
        );

        const badge = screen.getByTestId(`auditing-option-${id}`);
        expect(badge).toHaveStyle({ backgroundColor });
        expect(within(badge).getByLabelText(iconLabel)).toHaveStyle({
          color: iconColor,
        });
      },
    );
  });

  describe('url handling', () => {
    it('renders a URL icon and opens a link in browser', async () => {
      const packageInfo: PackageInfo = {
        url: 'https://www.testurl.com/',
        criticality: Criticality.None,
        id: faker.string.uuid(),
      };
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(screen.getByLabelText('Url icon')).toBeInTheDocument();
      fireEvent.click(screen.getByLabelText('Url icon'));
      expect(global.window.electronAPI.openLink).toHaveBeenCalledWith(
        packageInfo.url,
      );
    });

    it('opens a link without protocol', async () => {
      const packageInfo: PackageInfo = {
        url: 'www.testurl.com',
        criticality: Criticality.None,
        id: faker.string.uuid(),
      };
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      fireEvent.click(screen.getByLabelText('Url icon'));
      expect(global.window.electronAPI.openLink).toHaveBeenCalledWith(
        `https://${packageInfo.url}`,
      );
    });

    it('hides url icon if empty url', async () => {
      const packageInfo: PackageInfo = {
        url: '',
        criticality: Criticality.None,
        id: faker.string.uuid(),
      };
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(screen.queryByLabelText('Url icon')).not.toBeInTheDocument();
    });
  });

  describe('license handling', () => {
    it('shows default license text placeholder when frequent license name selected and no custom license text entered', async () => {
      const defaultLicenseText = faker.lorem.paragraphs();
      const packageInfo = faker.opossum.packageInfo();
      await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={vi.fn()} />,
        {
          data: getParsedInputFileEnrichedWithTestData({
            frequentLicenses: {
              nameOrder: [
                {
                  shortName: packageInfo.licenseName!,
                  fullName: packageInfo.licenseName!,
                },
              ],
              texts: { [packageInfo.licenseName!]: defaultLicenseText },
            },
          }),
        },
      );

      const toggle = screen.getByLabelText('license-text-toggle-button');
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');

      expect(
        screen.getByRole('textbox', {
          name: text.attributionColumn.licenseTextDefault,
        }),
      ).toHaveAttribute('placeholder', defaultLicenseText);
      expect(
        screen.getByLabelText(text.attributionColumn.licenseTextDefault),
      ).toBeInTheDocument();
      expect(
        screen.queryByLabelText(text.attributionColumn.licenseText),
      ).not.toBeInTheDocument();
    });

    it('does not show default license text placeholder when custom license text entered', async () => {
      const defaultLicenseText = faker.lorem.paragraphs();
      const packageInfo = faker.opossum.packageInfo({
        licenseText: faker.lorem.paragraphs(),
      });
      await renderComponent(
        <AttributionForm packageInfo={packageInfo} onEdit={vi.fn()} />,
        {
          data: getParsedInputFileEnrichedWithTestData({
            frequentLicenses: {
              nameOrder: [
                {
                  shortName: packageInfo.licenseName!,
                  fullName: packageInfo.licenseName!,
                },
              ],
              texts: { [packageInfo.licenseName!]: defaultLicenseText },
            },
          }),
        },
      );

      await userEvent.click(
        screen.getByLabelText('license-text-toggle-button'),
      );

      expect(
        screen.getByRole('textbox', {
          name: text.attributionColumn.licenseText,
        }),
      ).not.toHaveAttribute('placeholder', defaultLicenseText);
      expect(
        screen.queryByLabelText(text.attributionColumn.licenseTextDefault),
      ).not.toBeInTheDocument();
      expect(
        screen.getByLabelText(text.attributionColumn.licenseText),
      ).toBeInTheDocument();
    });

    it('does not show copyright or license name fields when attribution is first party', async () => {
      const packageInfo = faker.opossum.packageInfo({ firstParty: true });
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(screen.queryByLabelText('Copyright')).not.toBeInTheDocument();
      expect(
        screen.queryByLabelText(text.attributionColumn.licenseExpression),
      ).not.toBeInTheDocument();
    });

    it('does show copyright or license name fields when attribution is third party', async () => {
      const packageInfo = faker.opossum.packageInfo({ firstParty: false });
      await renderComponent(<AttributionForm packageInfo={packageInfo} />);

      expect(screen.getByLabelText('Copyright')).toBeInTheDocument();
      expect(
        screen.getByLabelText(text.attributionColumn.licenseExpression),
      ).toBeInTheDocument();
    });
  });
});
