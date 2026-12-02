// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Criticality, RawCriticality } from '../../../../shared/shared-types';
import { faker } from '../../../../testing/Faker';
import { expectAiStatusIcons } from '../../../../testing/ui';
import { setUserSetting } from '../../../state/actions/user-settings-actions/user-settings-actions';
import { getParsedInputFileEnrichedWithTestData } from '../../../test-helpers/general-test-helpers';
import { renderComponent } from '../../../test-helpers/render';
import { getPackageCardListItemHeight, PackageCard } from '../PackageCard';

describe('The PackageCard', () => {
  it.each(['compact', 'comfortable'] as const)(
    'selects the whole card at %s density while keeping checkbox clicks independent',
    async (density) => {
      const onClick = vi.fn();
      const onChange = vi.fn();
      await renderComponent(
        <PackageCard
          packageInfo={faker.opossum.packageInfo({
            packageName: 'Example',
            packageVersion: '1.0',
          })}
          density={density}
          onClick={onClick}
          checkbox={{ checked: false, onChange }}
        />,
      );
      const card = screen.getByLabelText('package card Example, 1.0');

      await userEvent.click(card);
      expect(onClick).toHaveBeenCalledTimes(1);

      await userEvent.click(screen.getByText('Example, 1.0'));
      expect(onClick).toHaveBeenCalledTimes(2);

      await userEvent.click(screen.getByRole('checkbox'));
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(2);

      card.focus();
      await userEvent.keyboard('{Enter}');
      expect(onClick).toHaveBeenCalledTimes(3);
    },
  );

  it('keeps list item heights consistent with configured card heights', async () => {
    const packageInfo = faker.opossum.packageInfo({
      packageName: 'Example',
      packageVersion: '1.0',
    });
    const { rerender } = await renderComponent(
      <PackageCard packageInfo={packageInfo} />,
    );
    const card = screen.getByLabelText('package card Example, 1.0');
    const compactHeight = Number.parseFloat(getComputedStyle(card).height);
    expect(getComputedStyle(card).boxSizing).toBe('border-box');
    expect(getPackageCardListItemHeight()).toBe(compactHeight + 1);

    rerender(<PackageCard packageInfo={packageInfo} density="comfortable" />);

    const comfortableHeight = Number.parseFloat(getComputedStyle(card).height);
    expect(comfortableHeight).toBeGreaterThan(compactHeight);
    expect(getComputedStyle(card).boxSizing).toBe('border-box');
    expect(getPackageCardListItemHeight('comfortable')).toBe(
      comfortableHeight + 1,
    );
  });

  it.each(['compact', 'comfortable'] as const)(
    'can hide the occurrence count at %s density',
    async (density) => {
      const packageInfo = faker.opossum.packageInfo({
        packageName: 'Example',
        packageVersion: '1.0',
        count: 13,
      });
      const { rerender } = await renderComponent(
        <PackageCard packageInfo={packageInfo} density={density} />,
      );
      expect(screen.getByText('13')).toBeVisible();

      rerender(
        <PackageCard
          packageInfo={packageInfo}
          showCount={false}
          density={density}
        />,
      );
      expect(screen.queryByText('13')).not.toBeInTheDocument();
    },
  );

  it.each([
    { name: 'ordinary attribution', aiStatus: undefined, expected: [] },
    {
      name: 'AI attribution without flags',
      aiStatus: { deferred: false },
      expected: ['AI generated icon'],
    },
    {
      name: 'unmodified AI attribution',
      aiStatus: { humanModified: false, deferred: false },
      expected: ['AI generated icon'],
    },
    {
      name: 'human-modified AI attribution',
      aiStatus: { humanModified: true, deferred: false },
      expected: ['AI generated icon', 'Human-modified AI icon'],
    },
    {
      name: 'deferred attribution',
      aiStatus: { deferred: true },
      expected: ['Deferred AI icon'],
    },
    {
      name: 'unmodified deferred attribution',
      aiStatus: { humanModified: false, deferred: true },
      expected: ['Deferred AI icon'],
    },
    {
      name: 'human-modified deferred attribution',
      aiStatus: { humanModified: true, deferred: true },
      expected: ['Deferred AI icon', 'Human-modified AI icon'],
    },
  ])('renders AI status symbols for $name', async ({ aiStatus, expected }) => {
    const { container } = await renderComponent(
      <PackageCard packageInfo={faker.opossum.packageInfo({ aiStatus })} />,
    );

    await expectAiStatusIcons(expected, container);
  });

  it('renders with preferred icon', async () => {
    await renderComponent(
      <PackageCard
        packageInfo={faker.opossum.packageInfo({
          wasPreferred: true,
          preferred: true,
        })}
        onClick={vi.fn()}
      />,
    );
    expect(screen.getByTestId('preferred-icon')).toBeInTheDocument();
    expect(screen.queryByTestId('was-preferred-icon')).not.toBeInTheDocument();
  });

  it('renders with was-preferred icon', async () => {
    await renderComponent(
      <PackageCard
        packageInfo={faker.opossum.packageInfo({ wasPreferred: true })}
        onClick={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('preferred-icon')).not.toBeInTheDocument();
    expect(screen.getByTestId('was-preferred-icon')).toBeInTheDocument();
  });

  it('renders package card with count', async () => {
    const packageInfo = faker.opossum.packageInfo({ count: 13 });

    await renderComponent(
      <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
    );

    expect(
      screen.getByText(
        `${packageInfo.packageName!}, ${packageInfo.packageVersion!}`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(packageInfo.licenseName!)).toBeInTheDocument();
    expect(screen.getByText('13')).toBeInTheDocument();
  });

  it('renders package card with checkbox', async () => {
    const packageInfo = faker.opossum.packageInfo();

    await renderComponent(
      <PackageCard
        packageInfo={packageInfo}
        onClick={vi.fn()}
        checkbox={{ checked: true, onChange: vi.fn() }}
      />,
    );

    expect(
      screen.getByText(
        `${packageInfo.packageName!}, ${packageInfo.packageVersion!}`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(packageInfo.licenseName!)).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
  });

  it('renders a readonly lock in place of the selection checkbox', async () => {
    const packageInfo = faker.opossum.packageInfo({
      resourceAccess: 'readonly',
    });

    await renderComponent(
      <PackageCard
        packageInfo={packageInfo}
        onClick={vi.fn()}
        checkbox={{ checked: false, onChange: vi.fn() }}
      />,
    );

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('readonly-indicator')).toBeInTheDocument();
  });

  describe('classification icon', () => {
    it('renders the classification icon for classification > 0', async () => {
      const packageInfo = faker.opossum.packageInfo({ classification: 1 });

      await renderComponent(
        <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
        {
          data: getParsedInputFileEnrichedWithTestData({
            config: {
              classifications: {
                1: faker.word.words(),
              },
            },
          }),
        },
      );

      const classificationIcon = screen.getByTestId('classification-tooltip');
      expect(classificationIcon).toBeVisible();
    });

    it('does not render the classification icon for classification 0', async () => {
      const packageInfo = faker.opossum.packageInfo({ classification: 0 });

      await renderComponent(
        <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
        {
          data: getParsedInputFileEnrichedWithTestData({
            config: {
              classifications: {
                1: faker.word.words(),
              },
            },
          }),
        },
      );

      const classificationIcon = screen.queryByTestId('classification-tooltip');
      expect(classificationIcon).not.toBeInTheDocument();
    });

    it('does render the classification icon for un-configured classifications', async () => {
      const packageInfo = faker.opossum.packageInfo({ classification: 3 });

      await renderComponent(
        <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
        {
          data: getParsedInputFileEnrichedWithTestData({
            config: {
              classifications: {
                1: faker.word.words(),
              },
            },
          }),
        },
      );

      const classificationIcon = screen.getByTestId('classification-tooltip');
      expect(classificationIcon).toBeVisible();
    });

    it('does not render the classification icon if classification display is disabled', async () => {
      const packageInfo = faker.opossum.packageInfo({ classification: 3 });

      await renderComponent(
        <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
        {
          data: getParsedInputFileEnrichedWithTestData({
            config: {
              classifications: {
                1: faker.word.words(),
              },
            },
          }),
          actions: [setUserSetting({ showClassifications: false })],
        },
      );

      const classificationIcon = screen.queryByTestId('classification-tooltip');
      expect(classificationIcon).not.toBeInTheDocument();
    });
  });

  describe('criticality icon', () => {
    [Criticality.Medium, Criticality.High].forEach((criticality) => {
      it(`renders the criticality icon for criticality ${RawCriticality[criticality]}`, async () => {
        const packageInfo = faker.opossum.packageInfo({
          criticality,
        });

        await renderComponent(
          <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
        );

        const criticalityIcon = screen.getByLabelText('Criticality icon');
        expect(criticalityIcon).toBeVisible();
      });
    });

    it('does not render the criticality icon for criticality none', async () => {
      const packageInfo = faker.opossum.packageInfo({
        criticality: Criticality.None,
      });

      await renderComponent(
        <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
      );

      const criticalityIcon = screen.queryByLabelText('Criticality icon');
      expect(criticalityIcon).not.toBeInTheDocument();
    });

    it('does not render the criticality icon if disabled', async () => {
      const packageInfo = faker.opossum.packageInfo({
        criticality: Criticality.High,
      });

      await renderComponent(
        <PackageCard packageInfo={packageInfo} onClick={vi.fn()} />,
        { actions: [setUserSetting({ showCriticality: false })] },
      );

      const criticalityIcon = screen.queryByLabelText('Criticality icon');
      expect(criticalityIcon).not.toBeInTheDocument();
    });
  });
});
