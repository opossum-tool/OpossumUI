// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import BetterSqlite3 from 'better-sqlite3';
import type { Insertable } from 'kysely';

import { Criticality } from '../../../shared/shared-types';
import { initializeDbWithTestData } from '../../../testing/global-test-helpers';
import { AttributionResourceAccess } from '../../types/types';
import { getDb } from '../db';
import type { Attribution } from '../generated/databaseTypes';

describe('database initialization', () => {
  it.each([
    undefined,
    {},
    { license: 'Needs review' },
    { future: { nested: [1, true] } },
  ])(
    'stores deferredFields separately from other AI metadata: %j',
    async (deferredFields) => {
      await initializeDbWithTestData({
        manualAttributions: {
          attributions: {
            ai: {
              id: 'ai',
              criticality: Criticality.None,
              aiAttributes: {
                deferredFields,
                opaque: { kept: true },
              },
            },
          },
          resourcesToAttributions: {},
          attributionsToResources: {},
        },
      });

      await expect(
        getDb()
          .selectFrom('attribution_ai')
          .select(['deferred_fields', 'additional_data'])
          .where('attribution_uuid', '=', 'ai')
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({
        deferred_fields:
          deferredFields === undefined ? null : JSON.stringify(deferredFields),
        additional_data: '{"opaque":{"kept":true}}',
      });
    },
  );

  it('constrains AI metadata rows and cascades attribution deletion', async () => {
    await initializeDbWithTestData({
      manualAttributions: {
        attributions: {
          ai: {
            id: 'ai',
            criticality: Criticality.None,
            ...{
              aiAttributes: {
                humanModified: true,
                arbitrary: { nested: [1, true] },
                fields: {},
              },
            },
          },
          falseFlag: {
            id: 'falseFlag',
            criticality: Criticality.None,
            ...{ aiAttributes: { humanModified: false, kept: true } },
          },
          missingFlag: {
            id: 'missingFlag',
            criticality: Criticality.None,
            ...{ aiAttributes: { kept: 'default' } },
          },
          empty: {
            id: 'empty',
            criticality: Criticality.None,
            ...{ aiAttributes: {} },
          },
          invalidJson: { id: 'invalidJson', criticality: Criticality.None },
        },
        resourcesToAttributions: {},
        attributionsToResources: {},
      },
    });

    expect(
      await getDb()
        .selectFrom('attribution')
        .select('additional_data')
        .where('uuid', '=', 'ai')
        .executeTakeFirstOrThrow(),
    ).toEqual({ additional_data: '{}' });
    await expect(
      getDb()
        .selectFrom('attribution_ai')
        .select('additional_data')
        .where('attribution_uuid', '=', 'ai')
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({
      additional_data: '{"arbitrary":{"nested":[1,true]},"fields":{}}',
    });
    await expect(
      getDb()
        .selectFrom('attribution_ai')
        .select('additional_data')
        .where('attribution_uuid', '=', 'falseFlag')
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({ additional_data: '{"kept":true}' });
    await expect(
      getDb()
        .selectFrom('attribution_ai')
        .select('additional_data')
        .where('attribution_uuid', '=', 'missingFlag')
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({
      additional_data: '{"kept":"default"}',
    });
    await expect(
      getDb()
        .selectFrom('attribution_ai')
        .select('additional_data')
        .where('attribution_uuid', '=', 'empty')
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({ additional_data: '{}' });

    await expect(
      getDb()
        .insertInto('attribution_ai')
        .values({ attribution_uuid: 'orphan', additional_data: '{}' })
        .execute(),
    ).rejects.toThrow();
    await expect(
      getDb()
        .updateTable('attribution_ai')
        .set({ original_first_party: 2 })
        .where('attribution_uuid', '=', 'ai')
        .execute(),
    ).rejects.toThrow();
    await expect(
      getDb()
        .updateTable('attribution_ai_field')
        .set({ modified: 2 })
        .where('attribution_uuid', '=', 'ai')
        .execute(),
    ).rejects.toThrow();
    await expect(
      getDb()
        .updateTable('attribution_ai_field')
        .set({ metadata_present: 2 })
        .where('attribution_uuid', '=', 'ai')
        .execute(),
    ).rejects.toThrow();
    await expect(
      getDb()
        .insertInto('attribution_ai')
        .values({ attribution_uuid: 'invalidJson', additional_data: '{' })
        .execute(),
    ).rejects.toThrow();
    await expect(
      getDb()
        .insertInto('attribution_ai')
        .values({ attribution_uuid: 'invalidJson', additional_data: '[]' })
        .execute(),
    ).rejects.toThrow();
    for (const invalidJson of ['not JSON', 'null', '[]', '"reason"', '1']) {
      await expect(
        getDb()
          .insertInto('attribution_ai')
          .values({
            attribution_uuid: 'invalidJson',
            additional_data: '{}',
            deferred_fields: invalidJson,
          })
          .execute(),
      ).rejects.toThrow();
    }
    await expect(
      getDb()
        .insertInto('attribution_ai')
        .values({ attribution_uuid: 'ai', additional_data: '{}' })
        .execute(),
    ).rejects.toThrow();

    await getDb().deleteFrom('attribution').where('uuid', '=', 'ai').execute();
    await expect(
      getDb()
        .selectFrom('attribution_ai')
        .selectAll()
        .where('attribution_uuid', '=', 'ai')
        .execute(),
    ).resolves.toEqual([]);
    expect(
      await getDb()
        .selectFrom('attribution_ai')
        .select('attribution_uuid')
        .execute(),
    ).toEqual(
      expect.arrayContaining([
        { attribution_uuid: 'falseFlag' },
        { attribution_uuid: 'missingFlag' },
        { attribution_uuid: 'empty' },
      ]),
    );
  });

  it('calculates readonly resource state from inherited split rules', async () => {
    await initializeDbWithTestData({
      resources: {
        readonly: {
          'child.ts': 1,
          writable: { 'still-readonly.ts': 1, 'writable.ts': 1 },
        },
        'also-readonly.ts': 1,
      },
      readonlyRules: [
        { path: '/', readonly: true },
        { path: '/readonly/writable', readonly: false },
        { path: '/readonly/writable/still-readonly.ts', readonly: true },
      ],
    });

    const resources = await getDb()
      .selectFrom('resource')
      .select(['path', 'is_readonly', 'has_editable_descendant'])
      .orderBy('id')
      .execute();

    expect(resources).toEqual([
      { path: '', is_readonly: 1, has_editable_descendant: 1 },
      { path: '/readonly', is_readonly: 1, has_editable_descendant: 1 },
      {
        path: '/readonly/writable',
        is_readonly: 0,
        has_editable_descendant: 1,
      },
      {
        path: '/readonly/writable/still-readonly.ts',
        is_readonly: 1,
        has_editable_descendant: 0,
      },
      {
        path: '/readonly/writable/writable.ts',
        is_readonly: 0,
        has_editable_descendant: 1,
      },
      {
        path: '/readonly/child.ts',
        is_readonly: 1,
        has_editable_descendant: 0,
      },
      {
        path: '/also-readonly.ts',
        is_readonly: 1,
        has_editable_descendant: 0,
      },
    ]);
  });

  it('uses root access for attributions without resource links', async () => {
    await initializeDbWithTestData({
      resources: {
        readonly: { 'readonly.ts': 1 },
        writable: { 'writable.ts': 1 },
      },
      manualAttributions: {
        attributions: {
          orphaned: { id: 'orphaned', criticality: Criticality.None },
          readonly: { id: 'readonly', criticality: Criticality.None },
          writable: { id: 'writable', criticality: Criticality.None },
          shared: { id: 'shared', criticality: Criticality.None },
        },
        resourcesToAttributions: {
          '/readonly/readonly.ts': ['readonly', 'shared'],
          '/writable/writable.ts': ['writable', 'shared'],
        },
        attributionsToResources: {},
      },
      readonlyRules: [
        { path: '/', readonly: true },
        { path: '/writable', readonly: false },
      ],
    });

    const attributions = await getDb()
      .selectFrom('attribution')
      .select(['uuid', 'resource_access'])
      .orderBy('uuid')
      .execute();

    expect(attributions).toEqual([
      {
        uuid: 'orphaned',
        resource_access: AttributionResourceAccess.Readonly,
      },
      {
        uuid: 'readonly',
        resource_access: AttributionResourceAccess.Readonly,
      },
      { uuid: 'shared', resource_access: AttributionResourceAccess.Mixed },
      {
        uuid: 'writable',
        resource_access: AttributionResourceAccess.Writable,
      },
    ]);

    expect(
      await getDb()
        .selectFrom('resource_to_attribution')
        .select('attribution_uuid')
        .where('attribution_uuid', '=', 'orphaned')
        .execute(),
    ).toEqual([]);
  });

  it('inserts attribution links in bounded batches across categories', async () => {
    const externalAttributionIds = Array.from(
      { length: 15_002 },
      (_, index) => `external-${index}`,
    );
    const externalAttributions = Object.fromEntries(
      externalAttributionIds.map((id) => [
        id,
        { id, criticality: Criticality.None },
      ]),
    );
    const largeResourceLinks = [
      ...externalAttributionIds.slice(0, 14_999),
      externalAttributionIds[0],
      externalAttributionIds[14_999],
    ];

    await initializeDbWithTestData({
      resources: { large: 1, second: 1 },
      externalAttributions: {
        attributions: externalAttributions,
        resourcesToAttributions: {
          '/large/': largeResourceLinks,
          '/second': [externalAttributionIds[15_000]],
          '/unknown': [externalAttributionIds[15_001]],
        },
        attributionsToResources: {},
      },
      manualAttributions: {
        attributions: {
          'manual-only': {
            id: 'manual-only',
            criticality: Criticality.None,
          },
        },
        resourcesToAttributions: {
          '/large': [externalAttributionIds[0]],
          '/second/': ['manual-only'],
          '/unknown/': ['manual-only'],
        },
        attributionsToResources: {},
      },
    });

    const linkCount = await getDb()
      .selectFrom('resource_to_attribution')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirstOrThrow();
    expect(linkCount.count).toBe(15_002);

    await expect(
      getDb()
        .selectFrom('resource_to_attribution')
        .innerJoin(
          'resource',
          'resource.id',
          'resource_to_attribution.resource_id',
        )
        .select([
          'resource.path as resourcePath',
          'resource_to_attribution.attribution_uuid as attributionUuid',
          'resource_to_attribution.attribution_is_external as isExternal',
        ])
        .where('attribution_uuid', 'in', [
          externalAttributionIds[0],
          externalAttributionIds[14_999],
          externalAttributionIds[15_000],
          'manual-only',
          externalAttributionIds[15_001],
        ])
        .orderBy('resourcePath')
        .orderBy('attributionUuid')
        .execute(),
    ).resolves.toEqual([
      {
        resourcePath: '/large',
        attributionUuid: externalAttributionIds[0],
        isExternal: 1,
      },
      {
        resourcePath: '/large',
        attributionUuid: externalAttributionIds[14_999],
        isExternal: 1,
      },
      {
        resourcePath: '/second',
        attributionUuid: externalAttributionIds[15_000],
        isExternal: 1,
      },
      {
        resourcePath: '/second',
        attributionUuid: 'manual-only',
        isExternal: 0,
      },
    ]);
  });

  it('reuses full link statements and prepares one statement for each remainder', async () => {
    const externalRepeatedIds = Array.from(
      { length: 45_000 },
      () => 'external-repeated',
    );
    const manualRepeatedIds = Array.from(
      { length: 45_000 },
      () => 'manual-repeated',
    );
    const prepareSpy = vi.spyOn(BetterSqlite3.prototype, 'prepare');
    const prepareLinkStatements = () =>
      prepareSpy.mock.calls.filter(([sql]) =>
        sql.includes('INSERT OR IGNORE INTO resource_to_attribution'),
      );

    try {
      await initializeDbWithTestData({
        resources: { file: 1 },
        externalAttributions: {
          attributions: {
            'external-repeated': {
              id: 'external-repeated',
              criticality: Criticality.None,
            },
            'external-final': {
              id: 'external-final',
              criticality: Criticality.None,
            },
          },
          resourcesToAttributions: {
            '/file': [...externalRepeatedIds, 'external-final'],
          },
          attributionsToResources: {},
        },
        manualAttributions: {
          attributions: {
            'manual-repeated': {
              id: 'manual-repeated',
              criticality: Criticality.None,
            },
            'manual-final': {
              id: 'manual-final',
              criticality: Criticality.None,
            },
          },
          resourcesToAttributions: {
            '/file/': [...manualRepeatedIds, 'manual-final'],
          },
          attributionsToResources: {},
        },
      });

      expect(prepareLinkStatements()).toHaveLength(4);
      expect(
        await getDb()
          .selectFrom('resource_to_attribution')
          .select(['attribution_uuid', 'attribution_is_external'])
          .orderBy('attribution_is_external', 'desc')
          .orderBy('attribution_uuid')
          .execute(),
      ).toEqual([
        { attribution_uuid: 'external-final', attribution_is_external: 1 },
        { attribution_uuid: 'external-repeated', attribution_is_external: 1 },
        { attribution_uuid: 'manual-final', attribution_is_external: 0 },
        { attribution_uuid: 'manual-repeated', attribution_is_external: 0 },
      ]);
    } finally {
      prepareSpy.mockRestore();
    }
  });

  it('rolls back initialization when a resource link has no attribution', async () => {
    const validLinks = Array.from({ length: 15_000 }, () => 'valid');
    await expect(
      initializeDbWithTestData({
        resources: { 'file.ts': 1 },
        externalAttributions: {
          attributions: {
            valid: { id: 'valid', criticality: Criticality.None },
          },
          resourcesToAttributions: {
            '/file.ts': [...validLinks, 'missing'],
          },
          attributionsToResources: {},
        },
      }),
    ).rejects.toThrow();

    await expect(
      getDb().selectFrom('attribution').selectAll().execute(),
    ).rejects.toThrow();
  });

  it('defaults resources to writable when split metadata is absent', async () => {
    await initializeDbWithTestData({ resources: { 'file.ts': 1 } });

    expect(
      await getDb()
        .selectFrom('resource')
        .select(['path', 'is_readonly'])
        .orderBy('id')
        .execute(),
    ).toEqual([
      { path: '', is_readonly: 0 },
      { path: '/file.ts', is_readonly: 0 },
    ]);
  });

  it('persists attribution sources and generated canonical license names', async () => {
    await initializeDbWithTestData({
      externalAttributions: {
        attributions: {
          external: {
            id: 'external',
            criticality: Criticality.Medium,
            licenseName: 'MIT License',
            source: { name: 'scanner' },
          },
          secondExternal: {
            id: 'secondExternal',
            criticality: Criticality.High,
            licenseName: 'Apache-2.0',
            source: {
              name: 'other-scanner',
              documentConfidence: 80,
              additionalName: 'additional',
            },
          },
        },
        resourcesToAttributions: {},
        attributionsToResources: {},
      },
    });

    expect(
      await getDb()
        .selectFrom('attribution')
        .select([
          'uuid',
          'is_external',
          'license_name',
          'canonical_license_name',
          'source_name',
          'source_document_confidence',
          'source_additional_name',
        ])
        .orderBy('uuid')
        .execute(),
    ).toEqual([
      {
        uuid: 'external',
        is_external: 1,
        license_name: 'MIT License',
        canonical_license_name: 'mitlicense',
        source_name: 'scanner',
        source_document_confidence: null,
        source_additional_name: null,
      },
      {
        uuid: 'secondExternal',
        is_external: 1,
        license_name: 'Apache-2.0',
        canonical_license_name: 'apache2.0',
        source_name: 'other-scanner',
        source_document_confidence: 80,
        source_additional_name: 'additional',
      },
    ]);

    expect(
      await getDb()
        .selectFrom('source_for_attribution')
        .selectAll()
        .orderBy('attribution_uuid')
        .execute(),
    ).toEqual([
      {
        attribution_uuid: 'external',
        external_attribution_source_key: 'scanner',
        document_confidence: null,
        additional_name: null,
      },
      {
        attribution_uuid: 'secondExternal',
        external_attribution_source_key: 'other-scanner',
        document_confidence: 80,
        additional_name: 'additional',
      },
    ]);
  });

  it('enforces attribution column constraints', async () => {
    await initializeDbWithTestData();

    const invalidValues: Array<Insertable<Attribution>> = [
      { uuid: 'invalid-boolean', is_external: 2 },
      { uuid: 'invalid-resource-access', is_external: 0, resource_access: 99 },
      { uuid: 'invalid-criticality', is_external: 0, criticality: 99 },
      {
        uuid: 'invalid-confidence',
        is_external: 0,
        attribution_confidence: 101,
      },
      { uuid: 'invalid-classification', is_external: 0, classification: -1 },
      {
        uuid: 'invalid-additional-data',
        is_external: 0,
        additional_data: '[]',
      },
      { uuid: 'invalid-origin-ids', is_external: 0, origin_ids: '{}' },
      {
        uuid: 'invalid-preferred-origin-ids',
        is_external: 0,
        preferred_over_origin_ids: 'not-json',
      },
    ];

    for (const values of invalidValues) {
      await expect(
        getDb().insertInto('attribution').values(values).execute(),
      ).rejects.toThrow();
    }

    await getDb()
      .insertInto('attribution')
      .values([
        {
          uuid: 'valid-lower-boundaries',
          is_external: 0,
          attribution_confidence: 0,
          classification: 0,
          additional_data: '{}',
          origin_ids: '[]',
          preferred_over_origin_ids: '[]',
        },
        {
          uuid: 'valid-upper-confidence',
          is_external: 0,
          attribution_confidence: 100,
          additional_data: '{}',
        },
      ])
      .execute();
  });
});
