// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type {
  AiAttributes,
  PersistedPackageInfo,
} from '../../../shared/shared-types';
import {
  initializeDbWithTestData,
  pathsToResources,
} from '../../../testing/global-test-helpers';
import {
  aiAttributionStatistics,
  getAiProgressBarData,
  getNextAttributionToReviewForAi,
  hasAiAttributions,
} from '../ai-progress-bar';

async function initializeAiData() {
  await initializeDbWithTestData({
    resources: pathsToResources([
      '/folder/file.ts',
      '/other.ts',
      '/readonly.ts',
    ]),
    readonlyRules: [{ path: '/readonly.ts', readonly: true }],
    manualAttributions: {
      attributions: {
        a: { id: 'a', criticality: 0, aiAttributes: { deferredFields: {} } },
        b: {
          id: 'b',
          criticality: 0,
          aiAttributes: { deferredFields: {}, humanModified: false },
        },
        c: {
          id: 'c',
          criticality: 0,
          aiAttributes: {
            fields: { packageName: { value: 'original', deferred: true } },
          },
        },
        d: { id: 'd', criticality: 0, aiAttributes: {} },
        e: {
          id: 'e',
          criticality: 0,
          aiAttributes: { fields: { packageName: { value: 'original' } } },
        },
        f: { id: 'f', criticality: 0, aiAttributes: { deferredFields: {} } },
        readonly: {
          id: 'readonly',
          criticality: 0,
          aiAttributes: { deferredFields: {} },
        },
        ordinary: { id: 'ordinary', criticality: 0 },
      },
      resourcesToAttributions: {
        '/folder': ['a', 'b', 'c', 'd', 'e', 'ordinary'],
        '/other.ts': ['a', 'f'],
        '/readonly.ts': ['a', 'readonly'],
      },
      attributionsToResources: {
        a: ['/folder', '/other.ts', '/readonly.ts'],
        b: ['/folder'],
        c: ['/folder'],
        d: ['/folder'],
        e: ['/folder'],
        f: ['/other.ts'],
        ordinary: ['/folder'],
        readonly: ['/readonly.ts'],
      },
    },
    externalAttributions: {
      attributions: {
        signal: {
          id: 'signal',
          criticality: 0,
          aiAttributes: { deferredFields: {} },
        },
      },
      resourcesToAttributions: { '/other.ts': ['signal'] },
      attributionsToResources: { signal: ['/other.ts'] },
    },
  });
}

test('counts distinct writable manual AI attributions in all four states', async () => {
  await initializeAiData();
  expect((await getAiProgressBarData()).result).toEqual({
    noReviewNeeded: 1,
    humanModified: 1,
    reviewed: 0,
    needsReview: 4,
  });
});

test('cycles through pending attributions on folders and files and wraps around', async () => {
  await initializeAiData();
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/',
        selectedAttributionUuid: '',
      })
    ).result,
  ).toEqual({ attributionUuid: 'a', resourcePath: '/folder/' });
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/folder/',
        selectedAttributionUuid: 'a',
      })
    ).result,
  ).toEqual({ attributionUuid: 'b', resourcePath: '/folder/' });
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/folder/',
        selectedAttributionUuid: 'b',
      })
    ).result,
  ).toEqual({ attributionUuid: 'c', resourcePath: '/folder/' });
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/folder/',
        selectedAttributionUuid: 'c',
      })
    ).result,
  ).toEqual({ attributionUuid: 'f', resourcePath: '/other.ts' });
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/other.ts',
        selectedAttributionUuid: 'f',
      })
    ).result,
  ).toEqual({ attributionUuid: 'a', resourcePath: '/folder/' });
});

test('keeps AI availability without pending or writable manual AI attributions', async () => {
  await initializeDbWithTestData({
    resources: pathsToResources(['/file.ts']),
    readonlyRules: [{ path: '/', readonly: true }],
    manualAttributions: {
      attributions: { ai: { id: 'ai', criticality: 0, aiAttributes: {} } },
      resourcesToAttributions: { '/file.ts': ['ai'] },
      attributionsToResources: { ai: ['/file.ts'] },
    },
  });
  expect((await hasAiAttributions()).result).toBe(true);
  expect((await getAiProgressBarData()).result).toEqual({
    noReviewNeeded: 0,
    humanModified: 0,
    reviewed: 0,
    needsReview: 0,
  });
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/',
        selectedAttributionUuid: '',
      })
    ).result,
  ).toBeNull();
});

test('reports no AI availability for a project without AI metadata', async () => {
  await initializeDbWithTestData();
  expect((await hasAiAttributions()).result).toBe(false);
});

test('finds the first writable link of a widely linked pending attribution and skips unlinked or readonly-only candidates', async () => {
  const writablePaths = Array.from(
    { length: 2048 },
    (_, index) => `/folder/file-${String(index).padStart(4, '0')}.ts`,
  );
  const readonlyPath = '/a-readonly.ts';
  const links = [readonlyPath, ...writablePaths];
  await initializeDbWithTestData({
    resources: pathsToResources(links),
    readonlyRules: [{ path: readonlyPath, readonly: true }],
    manualAttributions: {
      attributions: {
        unlinked: {
          id: 'unlinked',
          criticality: 0,
          aiAttributes: { deferredFields: {} },
        },
        readonly: {
          id: 'readonly',
          criticality: 0,
          aiAttributes: { deferredFields: {} },
        },
        pending: {
          id: 'pending',
          criticality: 0,
          aiAttributes: { deferredFields: {} },
        },
        modified: {
          id: 'modified',
          criticality: 0,
          aiAttributes: {
            fields: { packageName: { value: 'original', deferred: true } },
          },
        },
        nonDeferred: { id: 'nonDeferred', criticality: 0, aiAttributes: {} },
      },
      resourcesToAttributions: {
        ...Object.fromEntries(
          writablePaths.map((path) => [
            path,
            ['pending', 'modified', 'nonDeferred'],
          ]),
        ),
        [readonlyPath]: ['readonly', 'pending'],
      },
      attributionsToResources: {
        unlinked: [],
        readonly: [readonlyPath],
        pending: links,
        modified: writablePaths,
        nonDeferred: writablePaths,
      },
    },
  });
  expect(
    (
      await getNextAttributionToReviewForAi({
        selectedResourcePath: '/',
        selectedAttributionUuid: '',
      })
    ).result,
  ).toEqual({ attributionUuid: 'modified', resourcePath: writablePaths[0] });
});

test.each([
  {
    scenario: 'unchanged AI output',
    fields: { packageName: { value: 'Package' } },
    state: 'noReviewNeeded',
  },
  {
    scenario: 'a human modification',
    fields: { packageName: { value: 'Original' } },
    state: 'humanModified',
  },
  {
    scenario: 'a reviewed unchanged field',
    fields: {
      packageName: { value: 'Package', deferred: true, reviewed: true },
    },
    state: 'reviewed',
  },
  {
    scenario: 'a reviewed modified field',
    fields: {
      packageName: { value: 'Original', deferred: true, reviewed: true },
    },
    state: 'reviewed',
  },
  {
    scenario: 'a modified outstanding field',
    fields: { packageName: { value: 'Original', deferred: true } },
    state: 'needsReview',
  },
  {
    scenario: 'a partial review',
    fields: {
      packageName: { value: 'Package', deferred: true, reviewed: true },
      packageVersion: { deferred: true },
    },
    state: 'needsReview',
  },
  {
    scenario: 'a first-party change making a legal deferral inapplicable',
    fields: {
      firstParty: { value: false },
      licenseName: { deferred: true },
    },
    firstParty: true,
    state: 'humanModified',
  },
  {
    scenario: 'an inapplicable deferral without human changes',
    fields: {
      packageName: { value: 'Package' },
      firstParty: { value: true },
      licenseName: { deferred: true },
    },
    firstParty: true,
    state: 'noReviewNeeded',
  },
] satisfies Array<{
  scenario: string;
  fields: AiAttributes['fields'];
  firstParty?: boolean;
  state: keyof Awaited<ReturnType<typeof getAiProgressBarData>>['result'];
}>)(
  'classifies $scenario consistently and exclusively',
  async ({ fields, state, ...options }) => {
    const attribution: PersistedPackageInfo = {
      id: 'ai',
      criticality: 0,
      packageName: 'Package',
      firstParty: 'firstParty' in options ? options.firstParty : false,
      aiAttributes: { fields },
    };
    await initializeDbWithTestData({
      resources: pathsToResources(['/file.ts']),
      manualAttributions: {
        attributions: { ai: attribution },
        resourcesToAttributions: { '/file.ts': ['ai'] },
        attributionsToResources: { ai: ['/file.ts'] },
      },
    });
    const expected = {
      noReviewNeeded: 0,
      humanModified: 0,
      reviewed: 0,
      needsReview: 0,
      [state]: 1,
    };
    expect((await getAiProgressBarData()).result).toEqual(expected);
    expect(
      Object.fromEntries(
        (await aiAttributionStatistics()).result.map(({ name, count }) => [
          name,
          count,
        ]),
      ),
    ).toEqual({ ...expected, nonAi: 0 });
    expect(
      (
        await getNextAttributionToReviewForAi({
          selectedResourcePath: '/',
          selectedAttributionUuid: '',
        })
      ).result,
    ).toEqual(
      state === 'needsReview'
        ? { attributionUuid: 'ai', resourcePath: '/file.ts' }
        : null,
    );
  },
);
