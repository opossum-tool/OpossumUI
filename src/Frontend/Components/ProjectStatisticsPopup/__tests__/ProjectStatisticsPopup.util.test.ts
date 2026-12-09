// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { orderAiAttributionStates } from '../ProjectStatisticsPopup.util';

describe('orderAiAttributionStates', () => {
  it('puts unexpected non-AI and review states first and bulk states last', () => {
    expect(
      orderAiAttributionStates([
        { name: 'nonAi', count: 9000 },
        { name: 'noReviewNeeded', count: 99000 },
        { name: 'humanModified', count: 200 },
        { name: 'reviewed', count: 5 },
        { name: 'needsReview', count: 120 },
      ]),
    ).toEqual([
      { name: 'nonAi', count: 9000 },
      { name: 'needsReview', count: 120 },
      { name: 'reviewed', count: 5 },
      { name: 'humanModified', count: 200 },
      { name: 'noReviewNeeded', count: 99000 },
    ]);
  });

  it('keeps an already ordered input unchanged', () => {
    expect(
      orderAiAttributionStates([
        { name: 'nonAi', count: 2 },
        { name: 'noReviewNeeded', count: 1 },
      ]),
    ).toEqual([
      { name: 'nonAi', count: 2 },
      { name: 'noReviewNeeded', count: 1 },
    ]);
  });

  it('does not modify the input array', () => {
    const states: Array<{
      name: 'nonAi' | 'needsReview';
      count: number;
    }> = [
      { name: 'nonAi', count: 1 },
      { name: 'needsReview', count: 2 },
    ];
    expect(orderAiAttributionStates(states)).not.toBe(states);
    expect(states[0].name).toBe('nonAi');
  });
});
