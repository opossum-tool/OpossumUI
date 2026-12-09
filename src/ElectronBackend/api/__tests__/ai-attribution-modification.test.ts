// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { sql } from 'kysely';

import {
  AI_REVIEW_SUPPORTED_FIELDS,
  type AiAttributes,
} from '../../../shared/shared-types';
import { getDb } from '../../db/db';
import { getSaveFileArgs } from '../getSaveFileArgs';
import { mutations } from '../mutations';
import { queries } from '../queries';
import {
  attributionContent,
  attributionFixture,
  initializeAiAttributionFixture,
  linkedAttributionIds,
} from './ai-attribution-test-helpers';

async function fieldRows(id = 'ai') {
  return getDb()
    .selectFrom('attribution_ai_field')
    .selectAll()
    .where('attribution_uuid', '=', id)
    .where('metadata_present', '=', 1)
    .orderBy('field_name')
    .execute();
}

describe('derived AI field modification', () => {
  it.each([
    undefined,
    {},
    { license: 'Check upstream', future: { nested: [true] } },
  ])(
    'does not infer legacy modifications across edits, copies, and reloads: %j',
    async (deferredFields) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/a', '/other'],
        attributions: {
          ai: attributionFixture('ai', {
            packageName: 'foo',
            licenseName: 'MIT',
            aiAttributes: { deferredFields, humanModified: true },
          }),
        },
        resourceLinks: { '/a': ['ai'], '/other': ['ai'] },
      });
      const expectedStatus = {
        deferred: deferredFields !== undefined,
        humanModified: false,
        isLegacy: true,
      };
      const { result: original } = await queries.getAttributionData({
        attributionUuid: 'ai',
      });
      expect(original.packageInfo.aiStatus).toEqual(expectedStatus);
      await mutations.updateAttributions({
        attributions: {
          ai: { ...original.packageInfo, packageName: 'Global edit' },
        },
      });
      await mutations.modifyOrMatchOnlyOnOneResource({
        resourcePath: '/a',
        attributions: {
          ai: { ...original.packageInfo, packageName: 'Local edit' },
        },
      });
      const [copy] = await linkedAttributionIds('/a');
      expect(copy).not.toBe('ai');
      const { result: saved } = await getSaveFileArgs();
      for (const id of ['ai', copy]) {
        expect(saved.manualAttributions[id].aiAttributes).toEqual({
          deferredFields,
          humanModified: false,
        });
        expect(saved.manualAttributions[id].aiAttributes).not.toHaveProperty(
          'fields',
        );
      }
      await initializeAiAttributionFixture({
        resourcePaths: ['/a', '/other'],
        attributions: saved.manualAttributions,
        resourceLinks: saved.resourcesToAttributions,
      });
      for (const id of ['ai', copy]) {
        expect(
          (await queries.getAttributionData({ attributionUuid: id })).result
            .packageInfo.aiStatus,
        ).toEqual(expectedStatus);
        expect(
          (await queries.getAiReviewFields({ attributionUuid: id })).result,
        ).toEqual({});
        expect(
          await getDb()
            .selectFrom('attribution_ai_field')
            .selectAll()
            .where('attribution_uuid', '=', id)
            .execute(),
        ).toEqual([]);
      }
    },
  );

  it.each<AiAttributes>([
    { fields: {}, deferredFields: {} },
    { fields: { packageName: { value: 'Original' } }, deferredFields: {} },
    { fields: { packageName: { value: 'Original' } } },
    { fields: {} },
    { fields: { futureField: { value: 'opaque' } } },
  ])('retains new-style tracking across reloads: %j', async (aiAttributes) => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: {
        ai: attributionFixture('ai', { packageName: 'foo', aiAttributes }),
      },
      resourceLinks: { '/a': ['ai'] },
    });
    expect(
      (await queries.getAttributionData({ attributionUuid: 'ai' })).result
        .packageInfo.aiStatus?.humanModified,
    ).toBe(true);
    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.ai.aiAttributes).toEqual({
      ...aiAttributes,
      humanModified: true,
    });
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: saved.manualAttributions,
      resourceLinks: saved.resourcesToAttributions,
    });
    expect(
      (await queries.getAttributionData({ attributionUuid: 'ai' })).result
        .packageInfo.aiStatus?.humanModified,
    ).toBe(true);
    expect(
      (await getSaveFileArgs()).result.manualAttributions.ai.aiAttributes,
    ).toEqual(saved.manualAttributions.ai.aiAttributes);
  });

  it.each(AI_REVIEW_SUPPORTED_FIELDS)(
    'tracks additions and reversions of omitted %s metadata across copies and reloads',
    async (key) => {
      const empty = key === 'firstParty' ? false : '';
      const added = key === 'firstParty' ? true : 'human-added';
      await initializeAiAttributionFixture({
        resourcePaths: ['/a', '/copy'],
        attributions: {
          ai: attributionFixture('ai', { aiAttributes: { fields: {} } }),
        },
        resourceLinks: { '/a': ['ai'] },
      });
      for (const value of [added, empty, added]) {
        await mutations.updateAttributions({
          attributions: { ai: attributionFixture('ai', { [key]: value }) },
        });
        const row = await getDb()
          .selectFrom('attribution_ai_field')
          .selectAll()
          .where('attribution_uuid', '=', 'ai')
          .where('field_name', '=', key)
          .executeTakeFirstOrThrow();
        expect(row).toMatchObject({
          metadata_present: 0,
          modified: Number(value === added),
        });
        expect(
          (await queries.getAttributionData({ attributionUuid: 'ai' })).result
            .packageInfo.aiStatus?.humanModified,
        ).toBe(value === added);
      }
      await mutations.createOrMatchAttributions({
        resourcePath: '/copy',
        attributions: {
          copy: attributionFixture('ai', { [key]: added, comment: 'copy' }),
        },
      });
      const [copy] = await linkedAttributionIds('/copy');
      expect(copy).not.toBe('ai');
      const { result: saved } = await getSaveFileArgs();
      for (const id of ['ai', copy]) {
        expect(saved.manualAttributions[id].aiAttributes).toHaveProperty(
          'fields',
          {},
        );
        // Reload must reconstruct the status without the legacy aggregate flag.
        delete saved.manualAttributions[id].aiAttributes!.humanModified;
      }
      await initializeAiAttributionFixture({
        resourcePaths: ['/a', '/copy'],
        attributions: saved.manualAttributions,
        resourceLinks: saved.resourcesToAttributions,
      });
      for (const id of ['ai', copy]) {
        const { result } = await queries.getAttributionData({
          attributionUuid: id,
        });
        expect(result.packageInfo.aiStatus?.humanModified).toBe(true);
        await expect(
          queries.getAiReviewFields({ attributionUuid: id }),
        ).resolves.toEqual({ result: {} });
      }
    },
  );

  it.each([{}, { reason: 'No value found', deferred: true }])(
    'preserves explicit metadata without an original value: %j',
    async (field) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/a'],
        attributions: {
          ai: attributionFixture('ai', {
            packageName: 'human-added',
            aiAttributes: { fields: { packageName: field } },
          }),
        },
        resourceLinks: { '/a': ['ai'] },
      });
      expect((await fieldRows())[0]).toMatchObject({
        metadata_present: 1,
        modified: 1,
      });
      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions.ai.aiAttributes?.fields).toEqual({
        packageName: field,
      });
      await mutations.updateAttributions({
        attributions: { ai: attributionFixture('ai') },
      });
      expect((await fieldRows())[0].modified).toBe(0);
    },
  );

  it.each([false, true])(
    'tracks changes and reversions against original firstParty=%s, including save/reload',
    async (original) => {
      const field = {
        value: original,
        deferred: true,
        reason: 'Check the package owner',
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/a'],
        attributions: {
          ai: attributionFixture('ai', {
            firstParty: original,
            aiAttributes: { fields: { firstParty: field } },
          }),
        },
        resourceLinks: { '/a': ['ai'] },
      });
      await expect(
        queries.getAiReviewFields({ attributionUuid: 'ai' }),
      ).resolves.toEqual({ result: { firstParty: field } });
      for (const firstParty of [!original, original, undefined]) {
        await mutations.updateAttributions({
          attributions: { ai: attributionFixture('ai', { firstParty }) },
        });
        const modified = Boolean(firstParty) !== original;
        expect((await fieldRows())[0]).toMatchObject({
          field_name: 'firstParty',
          modified: Number(modified),
          deferred: 1,
        });
        expect(
          (await queries.getAttributionData({ attributionUuid: 'ai' })).result
            .packageInfo.aiStatus,
        ).toEqual({ humanModified: modified, deferred: true });
        const { result: saved } = await getSaveFileArgs();
        expect(saved.manualAttributions.ai.aiAttributes).toEqual({
          fields: { firstParty: field },
          humanModified: modified,
        });
        await initializeAiAttributionFixture({
          resourcePaths: ['/a'],
          attributions: saved.manualAttributions,
          resourceLinks: saved.resourcesToAttributions,
        });
        expect((await fieldRows())[0].modified).toBe(Number(modified));
      }
    },
  );

  it('recomputes the attribution-type flag on an edited copy', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/a', '/copy'],
      attributions: {
        ai: attributionFixture('ai', {
          firstParty: false,
          aiAttributes: { fields: { firstParty: { value: false } } },
        }),
      },
      resourceLinks: { '/a': ['ai'] },
    });
    await mutations.createOrMatchAttributions({
      resourcePath: '/copy',
      attributions: { copy: attributionFixture('ai', { firstParty: true }) },
    });
    const [copy] = await linkedAttributionIds('/copy');
    expect(copy).not.toBe('ai');
    expect((await fieldRows(copy))[0]).toMatchObject({
      field_name: 'firstParty',
      modified: 1,
    });
    expect((await fieldRows())[0].modified).toBe(0);
    expect(
      (await getSaveFileArgs()).result.manualAttributions[copy].aiAttributes
        ?.fields?.firstParty?.value,
    ).toBe(false);
  });

  it.each(['licenseName', 'copyright'] as const)(
    'ignores hidden first-party %s differences and refreshes them when switching attribution type',
    async (key) => {
      const ai = attributionFixture('ai', {
        firstParty: true,
        packageName: 'original',
        [key]: 'changed',
        aiAttributes: {
          humanModified: true,
          fields: {
            [key]: { value: 'original', reason: 'AI evidence' },
            packageName: { value: 'original' },
            firstParty: { value: true },
          },
        },
      });
      await initializeAiAttributionFixture({
        resourcePaths: ['/a'],
        attributions: { ai },
        resourceLinks: { '/a': ['ai'] },
      });

      expect((await fieldRows()).every(({ modified }) => modified === 0)).toBe(
        true,
      );
      for (const firstParty of [true, false, true]) {
        await mutations.updateAttributions({
          attributions: { ai: { ...ai, firstParty } },
        });
        expect(await fieldRows()).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              field_name: key,
              modified: Number(!firstParty),
              reason: 'AI evidence',
            }),
            expect.objectContaining({ field_name: 'packageName', modified: 0 }),
          ]),
        );
        const { result } = await queries.getAttributionData({
          attributionUuid: 'ai',
        });
        expect(result.packageInfo.aiStatus?.humanModified).toBe(!firstParty);
        expect(result.packageInfo[key]).toBe('changed');
      }

      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions.ai.aiAttributes?.humanModified).toBe(
        false,
      );
      expect(saved.manualAttributions.ai[key]).toBeUndefined();
      // Saving omits inactive values without deleting the working-session copy.
      expect(
        (await queries.getAttributionData({ attributionUuid: 'ai' })).result
          .packageInfo[key],
      ).toBe('changed');
      await initializeAiAttributionFixture({
        resourcePaths: ['/a'],
        attributions: saved.manualAttributions,
        resourceLinks: saved.resourcesToAttributions,
      });
      expect((await fieldRows()).every(({ modified }) => modified === 0)).toBe(
        true,
      );
    },
  );

  it('still counts visible package-field edits on first-party attributions', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: {
        ai: attributionFixture('ai', {
          firstParty: true,
          packageVersion: 'changed',
          aiAttributes: { fields: { packageVersion: { value: 'original' } } },
        }),
      },
      resourceLinks: { '/a': ['ai'] },
    });
    expect((await fieldRows())[0].modified).toBe(1);
    expect(
      (await queries.getAttributionData({ attributionUuid: 'ai' })).result
        .packageInfo.aiStatus?.humanModified,
    ).toBe(true);
  });

  it.each(AI_REVIEW_SUPPORTED_FIELDS.filter((key) => key !== 'firstParty'))(
    'updates and reverts %s without changing AI evidence or deferral',
    async (key) => {
      const original = 'original';
      const aiField = {
        value: original,
        deferred: true,
        reason: 'Reason',
        details: '**Evidence**',
      };
      await initializeAiAttributionFixture({
        resourcePaths: ['/a'],
        attributions: {
          ai: attributionFixture('ai', {
            [key]: original,
            aiAttributes: { fields: { [key]: aiField } },
          }),
        },
        resourceLinks: { '/a': ['ai'] },
      });
      for (const value of ['changed', '', original]) {
        await mutations.updateAttributions({
          attributions: { ai: attributionFixture('ai', { [key]: value }) },
        });
        expect(await fieldRows()).toEqual([
          expect.objectContaining({
            field_name: key,
            modified: Number(value !== original),
            deferred: 1,
          }),
        ]);
        const { result } = await queries.getAttributionData({
          attributionUuid: 'ai',
        });
        expect(result.packageInfo.aiStatus).toEqual({
          deferred: true,
          humanModified: value !== original,
        });
        const { result: saved } = await getSaveFileArgs();
        expect(saved.manualAttributions.ai.aiAttributes).toEqual({
          humanModified: value !== original,
          fields: { [key]: aiField },
        });
      }
    },
  );

  it.each([undefined, false, true])(
    'ignores imported humanModified=%s and compares missing originals against empty values',
    async (humanModified) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/a'],
        attributions: {
          ai: attributionFixture('ai', {
            packageName: 'name',
            comment: 'before',
            aiAttributes: {
              humanModified,
              fields: {
                packageName: { reason: 'Original not available' },
                url: { value: '' },
              },
            },
          }),
        },
        resourceLinks: { '/a': ['ai'] },
      });
      await mutations.updateAttributions({
        attributions: {
          ai: attributionFixture('ai', {
            packageName: 'changed',
            comment: 'changed',
          }),
        },
      });
      expect(await fieldRows()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field_name: 'packageName', modified: 1 }),
          expect.objectContaining({ field_name: 'url', modified: 0 }),
        ]),
      );
      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions.ai.aiAttributes?.humanModified).toBe(
        true,
      );
    },
  );

  it('initializes differences and reconstructs them on save/reload', async () => {
    const ai = attributionFixture('ai', {
      packageName: 'edited',
      url: 'https://example.org',
      aiAttributes: {
        humanModified: false,
        fields: { packageName: { value: 'original' }, url: { value: '' } },
      },
    });
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: { ai },
      resourceLinks: { '/a': ['ai'] },
    });
    expect((await fieldRows()).map((row) => row.modified)).toEqual([1, 1]);
    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.ai.aiAttributes?.humanModified).toBe(true);
    expect(
      saved.manualAttributions.ai.aiAttributes?.fields?.packageName,
    ).not.toHaveProperty('modified');
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: saved.manualAttributions,
      resourceLinks: saved.resourcesToAttributions,
    });
    expect((await fieldRows()).map((row) => row.modified)).toEqual([1, 1]);
  });

  it('retains aggregate modification until every changed field is reverted', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: {
        ai: attributionFixture('ai', {
          packageName: 'changed',
          url: 'changed',
          aiAttributes: {
            fields: {
              packageName: { value: 'original' },
              url: { value: 'original' },
            },
          },
        }),
      },
      resourceLinks: { '/a': ['ai'] },
    });
    for (const url of ['changed', 'original']) {
      await mutations.updateAttributions({
        attributions: {
          ai: attributionFixture('ai', { packageName: 'original', url }),
        },
      });
      expect(
        (await queries.getAttributionData({ attributionUuid: 'ai' })).result
          .packageInfo.aiStatus?.humanModified,
      ).toBe(url === 'changed');
    }
  });

  it('refreshes only the writable copy when editing a mixed attribution', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/writable', '/readonly'],
      attributions: {
        ai: attributionFixture('ai', {
          packageName: 'original',
          aiAttributes: {
            fields: { packageName: { value: 'original', deferred: true } },
          },
        }),
      },
      resourceLinks: { '/writable': ['ai'], '/readonly': ['ai'] },
      readonlyRules: [{ path: '/readonly', readonly: true }],
    });
    await mutations.updateAttributions({
      attributions: {
        ai: attributionFixture('ai', { packageName: 'changed' }),
      },
    });
    const [copy] = await linkedAttributionIds('/writable');
    expect(copy).not.toBe('ai');
    expect(await linkedAttributionIds('/readonly')).toEqual(['ai']);
    expect((await fieldRows())[0].modified).toBe(0);
    expect((await fieldRows(copy))[0]).toMatchObject({
      modified: 1,
      deferred: 1,
    });
  });

  it('recomputes flags when creating an edited copy', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/a', '/copy'],
      attributions: {
        ai: attributionFixture('ai', {
          packageName: 'original',
          aiAttributes: { fields: { packageName: { value: 'original' } } },
        }),
      },
      resourceLinks: { '/a': ['ai'] },
    });
    await mutations.createOrMatchAttributions({
      resourcePath: '/copy',
      attributions: {
        copy: attributionFixture('ai', { packageName: 'changed' }),
      },
    });
    const [copy] = await linkedAttributionIds('/copy');
    expect((await fieldRows(copy))[0]).toMatchObject({
      modified: 1,
    });
    expect((await fieldRows())[0].modified).toBe(0);
  });

  it('updates a focused content edit alongside an auditing-only bulk change', async () => {
    const original = attributionFixture('ai', {
      packageName: 'original',
      aiAttributes: { fields: { packageName: { value: 'original' } } },
    });
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: { ai: original, other: { ...original, id: 'other' } },
      resourceLinks: { '/a': ['ai', 'other'] },
    });
    await mutations.updateAttributionProperty({
      selection: { mode: 'explicit', attributionUuids: ['ai', 'other'] },
      property: 'needsReview',
      value: true,
      attributions: {
        ai: attributionFixture('ai', { packageName: 'changed' }),
      },
      focusedAttributionUuid: 'ai',
    });
    expect((await fieldRows())[0].modified).toBe(1);
    expect((await fieldRows('other'))[0].modified).toBe(0);
    expect((await attributionContent('other')).needs_review).toBe(1);
  });

  it('rolls back content when updating the cache fails', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/a'],
      attributions: {
        ai: attributionFixture('ai', {
          packageName: 'original',
          aiAttributes: { fields: { packageName: { value: 'original' } } },
        }),
      },
      resourceLinks: { '/a': ['ai'] },
    });
    await sql`CREATE TRIGGER reject_modified BEFORE UPDATE OF modified ON attribution_ai_field
      BEGIN SELECT RAISE(ABORT, 'cache update failed'); END`.execute(getDb());
    try {
      await expect(
        mutations.updateAttributions({
          attributions: {
            ai: attributionFixture('ai', { packageName: 'changed' }),
          },
        }),
      ).rejects.toThrow('cache update failed');
    } finally {
      await sql`DROP TRIGGER reject_modified`.execute(getDb());
    }
    expect((await attributionContent('ai')).package_name).toBe('original');
    expect((await fieldRows())[0].modified).toBe(0);
  });
});
