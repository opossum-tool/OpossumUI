// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { text } from '../../../../shared/text';
import { OverflowTooltip } from '../overflow-tooltip';

describe('OverflowTooltip', () => {
  it('reveals clipped text and retains its content while closing', async () => {
    render(
      <OverflowTooltip value="Full value" sx={{ whiteSpace: 'nowrap' }} />,
    );
    const value = screen.getByText('Full value');
    vi.spyOn(value, 'scrollWidth', 'get').mockReturnValue(200);
    vi.spyOn(value, 'clientWidth', 'get').mockReturnValue(100);

    await userEvent.hover(value);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Full value');
    expect(screen.getByRole('tooltip')).not.toHaveTextContent(
      text.aiReviewView.expandRowForFullText,
    );
    await userEvent.unhover(value);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Full value');
    await waitFor(() =>
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument(),
    );
  });

  it('does not show a tooltip or native title for text that fits', async () => {
    render(
      <OverflowTooltip value="Full value" sx={{ whiteSpace: 'nowrap' }} />,
    );
    const value = screen.getByText('Full value');
    await userEvent.hover(value);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(value).not.toHaveAttribute('title');
  });

  it('shows collapsed lines but requires a fresh hover after editing', async () => {
    const props = { value: 'Alice\nBob', sx: { whiteSpace: 'nowrap' } };
    const { rerender } = render(<OverflowTooltip {...props} />);
    vi.spyOn(
      screen.getByText('Alice Bob'),
      'scrollWidth',
      'get',
    ).mockReturnValue(200);
    await userEvent.hover(screen.getByText('Alice Bob'));
    expect(await screen.findByRole('tooltip')).toBeVisible();
    rerender(<OverflowTooltip {...props} disabled />);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    rerender(<OverflowTooltip {...props} />);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    vi.spyOn(
      screen.getByText('Alice Bob'),
      'scrollWidth',
      'get',
    ).mockReturnValue(200);
    await userEvent.hover(screen.getByText('Alice Bob'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Alice Bob');
  });

  it.each([
    'Copyright holder '.repeat(100),
    Array.from({ length: 100 }, (_, index) => `Copyright holder ${index}`).join(
      '\n',
    ),
  ])('bounds long previews and points to the expanded row', async (value) => {
    render(<OverflowTooltip value={value} sx={{ whiteSpace: 'nowrap' }} />);
    const element = screen.getByText(value.replace(/\s+/g, ' ').trim());
    vi.spyOn(element, 'scrollWidth', 'get').mockReturnValue(200);
    await userEvent.hover(element);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(
      `… ${text.aiReviewView.expandRowForFullText}`,
    );
    expect(tooltip.textContent.length).toBeLessThan(value.length);
    expect(tooltip.textContent.split('\n').length).toBeLessThanOrEqual(8);
  });
});
