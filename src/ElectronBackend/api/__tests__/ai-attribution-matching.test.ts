// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { sql } from 'kysely';

import { getDb } from '../../db/db';
import { getSaveFileArgs } from '../getSaveFileArgs';
import { mutations } from '../mutations';
import {
  attributionFixture,
  initializeAiAttributionFixture,
  linkedAttributionIds,
} from './ai-attribution-test-helpers';

describe('AI attribution matching', () => {
  it.each([undefined, false, true])(
    'ignores historical humanModified=%s when matching identical AI evidence',
    async (humanModified) => {
      const fields = { packageName: { value: 'original' } };
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target', '/destination'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'original',
            aiAttributes: { fields, humanModified },
          }),
          target: attributionFixture('target', {
            packageName: 'changed',
            aiAttributes: { fields, humanModified: !humanModified },
          }),
        },
        resourceLinks: { '/source': ['source'], '/target': ['target'] },
      });
      await mutations.createOrMatchAttributions({
        resourcePath: '/destination',
        attributions: {
          source: attributionFixture('source', { packageName: 'changed' }),
        },
      });
      expect(await linkedAttributionIds('/destination')).toEqual(['target']);
      const { result: saved } = await getSaveFileArgs();
      expect(saved.manualAttributions.target.aiAttributes).toEqual({
        fields,
        humanModified: true,
      });
      expect(saved.manualAttributions.source.aiAttributes?.humanModified).toBe(
        false,
      );
    },
  );

  it.each(['original', 'different'])(
    'keeps differing original values distinct: %s',
    async (targetOriginal) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target', '/destination'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'original',
            aiAttributes: { fields: { packageName: { value: 'original' } } },
          }),
          target: attributionFixture('target', {
            packageName: 'changed',
            aiAttributes: {
              fields: { packageName: { value: targetOriginal } },
            },
          }),
        },
        resourceLinks: { '/source': ['source'], '/target': ['target'] },
      });
      await mutations.createOrMatchAttributions({
        resourcePath: '/destination',
        attributions: {
          source: attributionFixture('source', { packageName: 'changed' }),
        },
      });
      const [id] = await linkedAttributionIds('/destination');
      expect(id === 'target').toBe(targetOriginal === 'original');
      expect(
        (await getSaveFileArgs()).result.manualAttributions[id].aiAttributes
          ?.humanModified,
      ).toBe(true);
    },
  );

  it('preserves metadata and cache on readonly targets when matching', async () => {
    const fields = { packageName: { value: 'original', deferred: true } };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source', '/readonly', '/destination'],
      attributions: {
        source: attributionFixture('source', {
          packageName: 'original',
          aiAttributes: { fields },
        }),
        target: attributionFixture('target', {
          packageName: 'changed',
          aiAttributes: { fields },
        }),
      },
      resourceLinks: { '/source': ['source'], '/readonly': ['target'] },
      readonlyRules: [{ path: '/readonly', readonly: true }],
    });
    const before = await getDb()
      .selectFrom('attribution_ai_field')
      .selectAll()
      .where('attribution_uuid', '=', 'target')
      .execute();
    await mutations.createOrMatchAttributions({
      resourcePath: '/destination',
      attributions: {
        source: attributionFixture('source', { packageName: 'changed' }),
      },
    });
    expect(await linkedAttributionIds('/destination')).toEqual(['target']);
    expect(
      await getDb()
        .selectFrom('attribution_ai_field')
        .selectAll()
        .where('attribution_uuid', '=', 'target')
        .execute(),
    ).toEqual(before);
  });

  it('keeps non-AI sources separate from AI targets', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/target', '/destination'],
      attributions: {
        target: attributionFixture('target', {
          packageName: 'same',
          aiAttributes: {},
        }),
      },
      resourceLinks: { '/target': ['target'] },
      externalAttributions: {
        signal: attributionFixture('signal', { packageName: 'same' }),
      },
    });
    await mutations.createOrMatchAttributions({
      resourcePath: '/destination',
      attributions: {
        copy: attributionFixture('signal', { packageName: 'same' }),
      },
    });
    const [id] = await linkedAttributionIds('/destination');
    expect(id).not.toBe('target');
    expect(
      (await getSaveFileArgs()).result.manualAttributions[id],
    ).not.toHaveProperty('aiAttributes');
  });

  it('rolls back a match when linking fails', async () => {
    const fields = { packageName: { value: 'original' } };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source', '/target', '/destination'],
      attributions: {
        source: attributionFixture('source', {
          packageName: 'original',
          aiAttributes: { fields },
        }),
        target: attributionFixture('target', {
          packageName: 'changed',
          aiAttributes: { fields },
        }),
      },
      resourceLinks: { '/source': ['source'], '/target': ['target'] },
    });
    const before = (await getSaveFileArgs()).result;
    await sql`CREATE TRIGGER reject_link BEFORE INSERT ON resource_to_attribution
      BEGIN SELECT RAISE(ABORT, 'link failed'); END`.execute(getDb());
    try {
      await expect(
        mutations.createOrMatchAttributions({
          resourcePath: '/destination',
          attributions: {
            source: attributionFixture('source', { packageName: 'changed' }),
          },
        }),
      ).rejects.toThrow('link failed');
    } finally {
      await sql`DROP TRIGGER reject_link`.execute(getDb());
    }
    expect((await getSaveFileArgs()).result).toEqual(before);
  });
});
