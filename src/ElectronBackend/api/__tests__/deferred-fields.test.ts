// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { Attributions } from '../../../shared/shared-types';
import { defaultCriteria } from '../attributions/__tests__/attribution-query-test-helpers';
import { getSaveFileArgs } from '../getSaveFileArgs';
import { mutations } from '../mutations';
import { queries } from '../queries';
import {
  attributionFixture,
  initializeAiAttributionFixture,
  linkedAttributionIds,
} from './ai-attribution-test-helpers';

describe('deferred fields', () => {
  describe.each(['licenseName', 'copyright'] as const)(
    '%s applicability',
    (key) => {
      it.each([false, true])(
        'preserves reviewed=%s across first-party switches and reloads',
        async (reviewed) => {
          const field = {
            value: 'Original AI value',
            deferred: true,
            ...(reviewed ? { reviewed: true } : {}),
            reason: 'Check the source',
            details: '**Evidence**',
          };
          await initializeAiAttributionFixture({
            resourcePaths: ['/source'],
            attributions: {
              source: attributionFixture('source', {
                [key]: field.value,
                aiAttributes: { fields: { [key]: field } },
              }),
            },
            resourceLinks: { '/source': ['source'] },
          });

          for (const firstParty of [false, true, false]) {
            const { result: before } = await queries.getAttributionData({
              attributionUuid: 'source',
            });
            await mutations.updateAttributions({
              attributions: { source: { ...before.packageInfo, firstParty } },
            });
            const { result: saved } = await getSaveFileArgs();
            expect(
              saved.manualAttributions.source.aiAttributes?.fields,
            ).toEqual({
              [key]: field,
            });
            await initializeAiAttributionFixture({
              resourcePaths: ['/source'],
              attributions: saved.manualAttributions,
              resourceLinks: saved.resourcesToAttributions,
            });

            const deferred = !firstParty && !reviewed;
            const { result: details } = await queries.getAttributionData({
              attributionUuid: 'source',
            });
            expect(details.packageInfo.aiStatus?.deferred).toBe(deferred);
            expect(details.packageInfo.aiFieldReviews).toEqual(
              reviewed ? { [key]: true } : {},
            );
            expect(
              (await queries.getAiReviewFields({ attributionUuid: 'source' }))
                .result,
            ).toEqual({ [key]: field });
            const { result: counts } = await queries.getAiReviewCounts({
              ...defaultCriteria,
              includeReadonly: true,
            });
            expect(counts.deferred).toBe(Number(deferred));
            expect(counts.fullyResolved).toBe(Number(!deferred));
            const { result: progress } = await queries.getAiProgressBarData();
            expect(
              progress.deferredModified + progress.deferredUnmodified,
            ).toBe(Number(deferred));
          }
        },
      );
    },
  );

  it.each([
    { fields: { packageName: { deferred: true } } },
    { fields: { firstParty: { deferred: true } } },
    { deferredFields: {} },
    {
      fields: { licenseName: { deferred: true, reviewed: true } },
      deferredFields: { license: 'Legacy deferral' },
    },
  ])(
    'keeps applicable and legacy first-party deferrals active: %j',
    async (aiAttributes) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source'],
        attributions: {
          source: attributionFixture('source', {
            firstParty: true,
            aiAttributes,
          }),
        },
        resourceLinks: { '/source': ['source'] },
      });
      expect(
        (await queries.getAttributionData({ attributionUuid: 'source' })).result
          .packageInfo.aiStatus?.deferred,
      ).toBe(true);
    },
  );

  it('keeps a deferral reviewed when reverting a human edit', async () => {
    const reviewedField = { value: 'AI name', deferred: true, reviewed: true };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source'],
      attributions: {
        source: attributionFixture('source', {
          packageName: 'Human edit',
          aiAttributes: { fields: { packageName: reviewedField } },
        }),
      },
      resourceLinks: { '/source': ['source'] },
    });
    await mutations.updateAttributions({
      attributions: {
        source: attributionFixture('source', {
          packageName: reviewedField.value,
        }),
      },
    });

    const { result } = await queries.getAttributionData({
      attributionUuid: 'source',
    });
    expect(result.packageInfo.aiStatus).toEqual({
      deferred: false,
      humanModified: false,
    });
    expect(
      (await queries.getAiReviewFields({ attributionUuid: 'source' })).result
        .packageName,
    ).toEqual(reviewedField);
  });

  it.each([false, undefined])(
    'ignores draft reviews of a field with deferred=%s when saving and matching',
    async (deferred) => {
      const field = {
        value: 'original',
        ...(deferred === undefined ? {} : { deferred }),
        reason: 'Identified upstream',
      };
      const fields = {
        packageName: field,
        licenseName: { deferred: true },
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'original',
            aiAttributes: { fields },
          }),
          target: attributionFixture('target', {
            packageName: 'original',
            aiAttributes: {
              fields: {
                ...fields,
                packageName: { ...field, reviewed: true },
              },
            },
          }),
        },
        resourceLinks: { '/source': ['source'], '/target': ['target'] },
      });
      const {
        result: { packageInfo },
      } = await queries.getAttributionData({
        attributionUuid: 'source',
      });
      await mutations.updateOrMatchAttributions({
        attributions: {
          source: {
            ...packageInfo,
            aiFieldReviews: { packageName: true, copyright: true },
          },
        },
      });
      expect(await linkedAttributionIds('/source')).toEqual(['source']);
      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions.source.aiAttributes?.fields).toEqual(
        fields,
      );
      expect(
        (await queries.getAttributionData({ attributionUuid: 'source' })).result
          .packageInfo.aiFieldReviews,
      ).toEqual({});
    },
  );

  it.each([true, undefined] as const)(
    'saves reviewed=%s from the attribution draft while preserving original metadata',
    async (reviewed) => {
      const field = {
        value: 'original',
        deferred: true,
        reviewed: true,
        reason: 'Check upstream',
        details: '**Evidence**',
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'original',
            aiAttributes: { fields: { packageName: field } },
          }),
        },
        resourceLinks: { '/source': ['source'] },
      });
      const {
        result: { packageInfo },
      } = await queries.getAttributionData({
        attributionUuid: 'source',
      });
      expect(packageInfo.aiFieldReviews).toEqual({ packageName: true });
      const aiFieldReviews =
        reviewed === undefined ? {} : { packageName: reviewed };
      await mutations.updateOrMatchAttributions({
        attributions: {
          source: { ...packageInfo, packageName: 'edited', aiFieldReviews },
        },
      });
      const { result: updated } = await queries.getAttributionData({
        attributionUuid: 'source',
      });
      expect(updated.packageInfo.aiFieldReviews).toEqual(aiFieldReviews);
      expect(updated.packageInfo.aiStatus).toEqual({
        deferred: reviewed !== true,
        humanModified: true,
      });
      const { result: saved } = await getSaveFileArgs();
      const { reviewed: _originalReview, ...originalField } = field;
      expect(saved.manualAttributions.source.aiAttributes?.fields).toEqual({
        packageName: {
          ...originalField,
          ...(reviewed === undefined ? {} : { reviewed }),
        },
      });
    },
  );

  it.each(['global', 'local', 'mixed'] as const)(
    'saves field reviews and preserves evidence for a %s edit',
    async (mode) => {
      const fields = {
        packageName: {
          value: 'original',
          deferred: true,
          reason: 'Check upstream',
          details: '**Evidence**',
          opaque: { kept: true },
        },
        licenseName: { value: 'MIT', deferred: true },
        url: { deferred: true, reviewed: true, reason: 'Already reviewed' },
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/other'],
        attributions: {
          shared: attributionFixture('shared', {
            packageName: 'original',
            licenseName: 'MIT',
            aiAttributes: { fields },
          }),
        },
        resourceLinks: { '/source': ['shared'], '/other': ['shared'] },
        readonlyRules:
          mode === 'mixed' ? [{ path: '/other', readonly: true }] : [],
      });
      const attributions: Attributions = {
        shared: {
          ...attributionFixture('shared', {
            packageName: 'original',
            licenseName: 'MIT',
          }),
          aiFieldReviews: { packageName: true, url: true },
        },
      };
      if (mode === 'local') {
        await mutations.modifyOrMatchOnlyOnOneResource({
          resourcePath: '/source',
          attributions,
        });
      } else {
        await mutations.updateOrMatchAttributions({ attributions });
      }
      const [savedId] = await linkedAttributionIds('/source');
      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions[savedId].aiAttributes?.fields).toEqual({
        ...fields,
        packageName: { ...fields.packageName, reviewed: true },
      });
      expect(saved.manualAttributions[savedId]).not.toHaveProperty(
        'aiFieldReviews',
      );
      expect(savedId === 'shared').toBe(mode === 'global');
      expect(saved.manualAttributions.shared.aiAttributes?.fields).toEqual(
        mode === 'global'
          ? {
              ...fields,
              packageName: { ...fields.packageName, reviewed: true },
            }
          : fields,
      );
      // Reload the exported data to verify that reviews survive a file save.
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/other'],
        attributions: saved.manualAttributions,
        resourceLinks: saved.resourcesToAttributions,
      });
      expect(
        (await queries.getAiReviewFields({ attributionUuid: savedId })).result
          .packageName,
      ).toEqual({
        value: 'original',
        deferred: true,
        reviewed: true,
        reason: 'Check upstream',
        details: '**Evidence**',
      });
      expect(
        (await queries.getAttributionData({ attributionUuid: savedId })).result
          .packageInfo.aiStatus,
      ).toEqual({ deferred: true, humanModified: false });
      expect(
        (await queries.getAttributionData({ attributionUuid: savedId })).result
          .packageInfo.aiFieldReviews,
      ).toEqual({ packageName: true, url: true });
    },
  );

  it.each(['global', 'local', 'mixed'] as const)(
    'preserves saved reviews during a %s edit without review changes',
    async (mode) => {
      const field = {
        value: 'original',
        deferred: true,
        reviewed: true,
        reason: 'Check upstream',
        details: '**Evidence**',
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/other'],
        attributions: {
          shared: attributionFixture('shared', {
            packageName: 'original',
            aiAttributes: { fields: { packageName: field } },
          }),
        },
        resourceLinks: { '/source': ['shared'], '/other': ['shared'] },
        readonlyRules:
          mode === 'mixed' ? [{ path: '/other', readonly: true }] : [],
      });
      const attributions = {
        shared: attributionFixture('shared', {
          packageName: 'original',
          comment: 'Edited without changing reviews',
        }),
      };
      if (mode === 'local') {
        await mutations.modifyOrMatchOnlyOnOneResource({
          resourcePath: '/source',
          attributions,
        });
      } else {
        await mutations.updateOrMatchAttributions({ attributions });
      }

      const [savedId] = await linkedAttributionIds('/source');
      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions[savedId].comment).toBe(
        'Edited without changing reviews',
      );
      expect(saved.manualAttributions[savedId].aiAttributes?.fields).toEqual({
        packageName: field,
      });
    },
  );

  it.each([true, undefined] as const)(
    'matches against the draft reviewed=%s instead of the saved review flag',
    async (reviewed) => {
      const field = {
        value: 'original',
        reason: 'Check upstream',
        deferred: true,
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'original',
            aiAttributes: {
              fields: { packageName: { ...field, reviewed: !reviewed } },
            },
          }),
          target: attributionFixture('target', {
            packageName: 'original',
            aiAttributes: {
              fields: {
                packageName: {
                  ...field,
                  reviewed: reviewed ?? false,
                },
              },
            },
          }),
        },
        resourceLinks: { '/source': ['source'], '/target': ['target'] },
      });
      await mutations.updateOrMatchAttributions({
        attributions: {
          source: {
            ...attributionFixture('source', {
              packageName: 'original',
            }),
            aiFieldReviews:
              reviewed === undefined ? {} : { packageName: reviewed },
          },
        },
      });
      expect(await linkedAttributionIds('/source')).toEqual(['target']);
      expect(
        (await queries.getAttributionData({ attributionUuid: 'target' })).result
          .packageInfo.aiStatus,
      ).toEqual({ deferred: reviewed !== true, humanModified: false });
    },
  );

  it.each([
    {
      name: 'local save',
      readonlyRules: [],
      modify: (attributions: Attributions) =>
        mutations.modifyOrMatchOnlyOnOneResource({
          resourcePath: '/source',
          attributions,
        }),
    },
    {
      name: 'mixed attribution edit',
      readonlyRules: [{ path: '/other', readonly: true }],
      modify: (attributions: Attributions) =>
        mutations.updateAttributions({ attributions }),
    },
  ])(
    'preserves reasons when copying metadata for a $name',
    async ({ readonlyRules, modify }) => {
      const metadata = {
        fields: {
          futureField: { nested: ['preserved', true] },
          packageName: { value: 'before', reason: 'Identified upstream' },
          licenseName: {
            value: 'MIT',
            deferred: true,
            reason: 'Needs review',
            details: '**Sources**',
          },
        },
        humanModified: false,
        deferredFields: {
          license: 'Needs review',
          future: { nested: [1, true] },
        },
        opaque: { kept: true },
        deferred: { opaque: [true] },
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/other'],
        attributions: {
          shared: attributionFixture('shared', {
            packageName: 'before',
            licenseName: 'MIT',
            aiAttributes: metadata,
          }),
        },
        resourceLinks: { '/source': ['shared'], '/other': ['shared'] },
        readonlyRules,
      });
      const attributions = {
        shared: attributionFixture('shared', {
          packageName: 'after',
          licenseName: 'MIT',
        }),
      };

      await modify(attributions);

      const [copyUuid] = await linkedAttributionIds('/source');
      expect(copyUuid).not.toBe('shared');
      expect(await linkedAttributionIds('/other')).toEqual(['shared']);
      const { result } = await getSaveFileArgs();
      expect(result.manualAttributions.shared.aiAttributes).toEqual(metadata);
      expect(result.manualAttributions[copyUuid].aiAttributes).toEqual({
        ...metadata,
        humanModified: true,
      });
      const { result: details } = await queries.getAttributionData({
        attributionUuid: copyUuid,
      });
      expect(details.packageInfo.aiStatus).toEqual({
        deferred: true,
        humanModified: true,
      });
    },
  );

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
    'matches attributions correctly for $name',
    async ({ source, target, expectedSourceLinks }) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'before',
            aiAttributes: {
              humanModified: true,
              deferredFields: source,
              opaque: { kept: true },
              deferred: { opaque: [true] },
            },
          }),
          target: attributionFixture('target', {
            packageName: 'after',
            aiAttributes: {
              humanModified: true,
              deferredFields: target,
              opaque: { kept: true },
              deferred: { opaque: [true] },
            },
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
