// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { AiReviewFilter } from '../../../../shared/ai-review';
import type { AttributionFilterKey } from '../../../../shared/attribution-filters';
import {
  attributionFixture,
  initializeAiAttributionFixture,
} from '../../__tests__/ai-attribution-test-helpers';
import { getAiReviewCounts } from '../ai-review-counts';
import {
  allPage,
  defaultCriteria,
  locate,
} from './attribution-query-test-helpers';

const criteria = {
  ...defaultCriteria,
  aiOnly: true,
  resourcePathForRelationships: '/',
  includeReadonly: true,
};

beforeEach(async () => {
  await initializeAiAttributionFixture({
    resourcePaths: ['/file', '/other', '/readonly/file'],
    attributions: {
      clean: attributionFixture('clean', {
        packageName: 'AI clean',
        aiAttributes: { fields: { packageName: { value: 'AI clean' } } },
      }),
      reviewed: attributionFixture('reviewed', {
        packageName: 'AI reviewed',
        aiAttributes: {
          fields: {
            packageName: {
              value: 'AI reviewed',
              deferred: true,
              reviewed: true,
            },
          },
        },
      }),
      reviewedFollowUp: attributionFixture('reviewedFollowUp', {
        packageName: 'AI reviewed follow-up',
        followUp: true,
        aiAttributes: {
          fields: {
            packageName: {
              value: 'AI reviewed follow-up',
              deferred: true,
              reviewed: true,
            },
          },
        },
      }),
      partiallyReviewed: attributionFixture('partiallyReviewed', {
        packageName: 'AI partially reviewed',
        aiAttributes: {
          fields: {
            packageName: {
              value: 'AI partially reviewed',
              deferred: true,
              reviewed: true,
            },
            packageVersion: { deferred: true },
          },
        },
      }),
      deferred: attributionFixture('deferred', {
        packageName: 'AI deferred',
        aiAttributes: {
          fields: { packageName: { value: 'AI deferred', deferred: true } },
        },
      }),
      allStatuses: attributionFixture('allStatuses', {
        packageName: 'AI all statuses',
        followUp: true,
        aiAttributes: {
          fields: { packageName: { value: 'original', deferred: true } },
        },
      }),
      followUp: attributionFixture('followUp', {
        packageName: 'AI follow-up',
        followUp: true,
        aiAttributes: { fields: { packageName: { value: 'AI follow-up' } } },
      }),
      modified: attributionFixture('modified', {
        packageName: 'AI modified',
        aiAttributes: { fields: { packageName: { value: 'original' } } },
      }),
      readonly: attributionFixture('readonly', {
        packageName: 'AI readonly',
        aiAttributes: {
          fields: { packageName: { value: 'AI readonly', deferred: true } },
        },
      }),
      unlinked: attributionFixture('unlinked', {
        packageName: 'AI unlinked',
        aiAttributes: { fields: { packageName: { value: 'AI unlinked' } } },
      }),
      manual: attributionFixture('manual', {
        packageName: 'AI manual',
        followUp: true,
      }),
    },
    resourceLinks: {
      '/file': [
        'clean',
        'deferred',
        'allStatuses',
        'followUp',
        'modified',
        'manual',
      ],
      '/other': ['deferred', 'allStatuses'],
      '/readonly/file': ['readonly'],
    },
    externalAttributions: {
      signal: attributionFixture('signal', {
        aiAttributes: { deferredFields: {} },
      }),
    },
    externalResourceLinks: { '/file': ['signal'] },
    readonlyRules: [{ path: '/readonly', readonly: true }],
  });
});

describe('AI review counts and filtering', () => {
  it.each([
    {
      aiReviewFilter: 'all',
      expectedIds: [
        'allStatuses',
        'clean',
        'deferred',
        'followUp',
        'modified',
        'partiallyReviewed',
        'readonly',
        'reviewed',
        'reviewedFollowUp',
        'unlinked',
      ],
      targetId: 'allStatuses',
    },
    {
      aiReviewFilter: 'deferred',
      expectedIds: ['allStatuses', 'deferred', 'partiallyReviewed', 'readonly'],
      targetId: 'deferred',
    },
    {
      aiReviewFilter: 'needsFollowUp',
      expectedIds: ['allStatuses', 'followUp', 'reviewedFollowUp'],
      targetId: 'followUp',
    },
    {
      aiReviewFilter: 'humanModified',
      expectedIds: ['allStatuses', 'modified'],
      targetId: 'modified',
    },
    {
      aiReviewFilter: 'reviewed',
      expectedIds: ['reviewed', 'reviewedFollowUp'],
      targetId: 'reviewed',
    },
  ] satisfies Array<{
    aiReviewFilter: AiReviewFilter;
    expectedIds: Array<string>;
    targetId: string;
  }>)(
    'keeps the $aiReviewFilter count, pages, and navigation consistent',
    async ({ aiReviewFilter, expectedIds, targetId }) => {
      const counts = await getAiReviewCounts(criteria);
      const page = await allPage({ ...criteria, aiReviewFilter });
      expect(counts.result[aiReviewFilter]).toBe(expectedIds.length);
      expect(Object.keys(page.result.attributions)).toEqual(expectedIds);

      const navigation = await locate({
        ...criteria,
        aiReviewFilter,
        targetAttributionUuid: targetId,
        navigationScope: 'all',
      });
      expect(navigation.result).toMatchObject({ found: true });
      expect(navigation.result).toHaveProperty('prefix', page.result);
    },
  );

  it.each(['allStatuses', 'partiallyReviewed', 'clean', 'modified'])(
    'does not locate %s among fully reviewed results',
    async (targetAttributionUuid) => {
      const navigation = await locate({
        ...criteria,
        aiReviewFilter: 'reviewed',
        targetAttributionUuid,
        navigationScope: 'all',
      });
      expect(navigation.result).toEqual({ found: false });
    },
  );

  it.each([
    {
      filters: ['aiReviewed'],
      expectedIds: ['reviewed', 'reviewedFollowUp'],
    },
    {
      filters: ['aiDeferred', 'aiHumanModified'],
      expectedIds: ['allStatuses'],
    },
    {
      filters: ['aiReviewed', 'aiDeferred'],
      expectedIds: [],
    },
    {
      filters: ['aiGenerated', 'aiHumanModified'],
      expectedIds: ['allStatuses', 'modified'],
    },
    {
      filters: ['aiReviewed', 'needsFollowUp'],
      expectedIds: ['reviewedFollowUp'],
    },
  ] satisfies Array<{
    filters: Array<AttributionFilterKey>;
    expectedIds: Array<string>;
  }>)(
    'combines attribution filters $filters',
    async ({ filters, expectedIds }) => {
      const page = await allPage({ ...criteria, aiOnly: false, filters });

      expect(Object.keys(page.result.attributions)).toEqual(expectedIds);
    },
  );

  it('applies search to every category while preserving overlapping counts', async () => {
    const counts = await getAiReviewCounts({
      ...criteria,
      search: 'AI all statuses',
    });
    expect(counts.result).toEqual({
      all: 1,
      deferred: 1,
      needsFollowUp: 1,
      humanModified: 1,
      reviewed: 0,
    });
    const empty = await getAiReviewCounts({
      ...criteria,
      search: 'no matches',
    });
    expect(empty.result).toEqual({
      all: 0,
      deferred: 0,
      needsFollowUp: 0,
      humanModified: 0,
      reviewed: 0,
    });
  });

  it('uses the same readonly eligibility as the list', async () => {
    const counts = await getAiReviewCounts({
      ...criteria,
      includeReadonly: false,
    });
    const page = await allPage({ ...criteria, includeReadonly: false });
    expect(counts.result.all).toBe(
      Object.keys(page.result.attributions).length,
    );
    expect(counts.result.deferred).toBe(3);
    expect(page.result.attributions.readonly).toBeUndefined();
  });
});
