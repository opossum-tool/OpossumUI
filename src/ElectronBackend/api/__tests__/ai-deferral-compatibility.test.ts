// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { AiAttributes } from '../../../shared/shared-types';
import { defaultCriteria } from '../attributions/__tests__/attribution-query-test-helpers';
import { getSaveFileArgs } from '../getSaveFileArgs';
import { mutations } from '../mutations';
import { queries } from '../queries';
import {
  attributionFixture,
  initializeAiAttributionFixture,
  linkedAttributionIds,
} from './ai-attribution-test-helpers';

const legacyCopy = { packageName: 'Check upstream' };

async function loadMetadata(aiAttributes: AiAttributes) {
  await initializeAiAttributionFixture({
    resourcePaths: ['/source'],
    attributions: {
      source: attributionFixture('source', {
        packageName: 'Package',
        aiAttributes,
      }),
    },
    resourceLinks: { '/source': ['source'] },
  });
}

describe('legacy files without fields', () => {
  it.each([
    { name: 'absent', metadata: {}, deferred: false },
    { name: 'empty', metadata: { deferredFields: {} }, deferred: true },
    {
      name: 'populated',
      metadata: { deferredFields: legacyCopy },
      deferred: true,
    },
  ])(
    'uses the $name legacy object as a presence marker',
    async ({ metadata, deferred }) => {
      await loadMetadata(metadata);

      const { result } = await queries.getAttributionData({
        attributionUuid: 'source',
      });
      expect(result.packageInfo.aiStatus).toEqual({
        deferred,
        humanModified: false,
        isLegacy: true,
      });
      const { result: counts } = await queries.getAiReviewCounts({
        ...defaultCriteria,
        includeReadonly: false,
      });
      expect(counts.deferred).toBe(Number(deferred));
    },
  );

  it('round-trips the legacy object without adding field metadata', async () => {
    const metadata = {
      deferredFields: { ...legacyCopy, future: { nested: [true] } },
    };
    await loadMetadata(metadata);

    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.source.aiAttributes).toStrictEqual({
      ...metadata,
      humanModified: false,
    });
    await loadMetadata(saved.manualAttributions.source.aiAttributes!);

    const { result } = await queries.getAttributionData({
      attributionUuid: 'source',
    });
    expect(result.packageInfo.aiStatus?.deferred).toBe(true);
  });

  it('uses the legacy marker even for a first-party attribution', async () => {
    await loadMetadata({ deferredFields: { copyright: 'Check the source' } });

    await mutations.updateAttributions({
      attributions: {
        source: attributionFixture('source', {
          packageName: 'Package',
          firstParty: true,
        }),
      },
    });

    const { result } = await queries.getAttributionData({
      attributionUuid: 'source',
    });
    expect(result.packageInfo.aiStatus?.deferred).toBe(true);
  });
});

describe('new files with a legacy compatibility copy', () => {
  it.each(['licenseName', 'copyright'] as const)(
    'ignores the compatibility copy when %s becomes inapplicable',
    async (key) => {
      await loadMetadata({
        fields: { [key]: { deferred: true, reason: 'Check upstream' } },
        deferredFields: { [key]: 'Check upstream' },
      });

      await mutations.updateAttributions({
        attributions: {
          source: attributionFixture('source', {
            packageName: 'Package',
            firstParty: true,
          }),
        },
      });

      const { result } = await queries.getAttributionData({
        attributionUuid: 'source',
      });
      expect(result.packageInfo.aiStatus?.deferred).toBe(false);
    },
  );
});

describe('matching legacy metadata', () => {
  it.each([
    {
      name: 'equivalent objects with reordered keys',
      source: { license: 'Review license', name: 'Review name' },
      target: { name: 'Review name', license: 'Review license' },
      expectedSourceLinks: ['target'],
    },
    {
      name: 'different reasons',
      source: { license: 'First reason' },
      target: { license: 'Second reason' },
      expectedSourceLinks: ['source'],
    },
    {
      name: 'different unknown nested contents',
      source: { future: { nested: [1, true] } },
      target: { future: { nested: [2, true] } },
      expectedSourceLinks: ['source'],
    },
    {
      name: 'absent source and empty target',
      source: undefined,
      target: {},
      expectedSourceLinks: ['source'],
    },
    {
      name: 'empty source and absent target',
      source: {},
      target: undefined,
      expectedSourceLinks: ['source'],
    },
    {
      name: 'two empty objects',
      source: {},
      target: {},
      expectedSourceLinks: ['target'],
    },
  ])(
    'matches attributions for $name',
    async ({ source, target, expectedSourceLinks }) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'before',
            aiAttributes: { deferredFields: source },
          }),
          target: attributionFixture('target', {
            packageName: 'after',
            aiAttributes: { deferredFields: target },
          }),
        },
        resourceLinks: { '/source': ['source'], '/target': ['target'] },
      });

      await mutations.updateOrMatchAttributions({
        attributions: {
          source: attributionFixture('source', { packageName: 'after' }),
        },
      });

      expect(await linkedAttributionIds('/source')).toEqual(
        expectedSourceLinks,
      );
      expect(await linkedAttributionIds('/target')).toEqual(['target']);
    },
  );
});
