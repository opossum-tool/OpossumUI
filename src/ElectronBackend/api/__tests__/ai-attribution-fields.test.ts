// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import {
  AI_REVIEW_SUPPORTED_FIELDS,
  type AiAttributes,
} from '../../../shared/shared-types';
import { getDb } from '../../db/db';
import { getSaveFileArgs } from '../getSaveFileArgs';
import { mutations } from '../mutations';
import { queries } from '../queries';
import {
  attributionFixture,
  initializeAiAttributionFixture,
  linkedAttributionIds,
} from './ai-attribution-test-helpers';

describe('AI attribution fields', () => {
  it('preserves empty text and false originals through edited copies and reloads', async () => {
    const metadata: AiAttributes = {
      fields: {
        packageName: {
          value: '',
          reason: 'Empty manifest name',
          extra: [true],
        },
        firstParty: { value: false, deferred: false },
        licenseName: {},
        futureField: { value: false, nested: { retained: '' } },
      },
      model: { version: 1 },
    };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source', '/copy'],
      attributions: {
        source: attributionFixture('source', { aiAttributes: metadata }),
      },
      resourceLinks: { '/source': ['source'] },
    });
    await mutations.createOrMatchAttributions({
      resourcePath: '/copy',
      attributions: {
        copy: attributionFixture('source', {
          packageName: 'human',
          firstParty: true,
        }),
      },
    });
    const [copy] = await linkedAttributionIds('/copy');
    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.source.aiAttributes).toEqual({
      ...metadata,
      humanModified: false,
    });
    expect(saved.manualAttributions[copy].aiAttributes).toEqual({
      ...metadata,
      humanModified: true,
    });
    await initializeAiAttributionFixture({
      resourcePaths: ['/source', '/copy'],
      attributions: saved.manualAttributions,
      resourceLinks: saved.resourcesToAttributions,
    });
    for (const id of ['source', copy]) {
      const { result: fields } = await queries.getAiReviewFields({
        attributionUuid: id,
      });
      expect(fields).toEqual({
        packageName: { value: '', reason: 'Empty manifest name' },
        firstParty: { value: false, deferred: false },
        licenseName: {},
      });
      expect(
        (await getSaveFileArgs()).result.manualAttributions[id].aiAttributes,
      ).toEqual(saved.manualAttributions[id].aiAttributes);
    }
  });

  it('queries the complete normalized review metadata for one attribution without opaque extensions', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/source'],
      attributions: {
        source: attributionFixture('source', {
          aiAttributes: {
            fields: {
              packageName: {
                value: 'Original AI name',
                reason: 'Manifest',
                details: '**Evidence**',
                deferred: false,
                extra: 'opaque',
              },
              copyright: { reason: 'No holder found', deferred: true },
              futureField: { reason: 'Unknown field' },
            },
          },
        }),
        other: attributionFixture('other', {
          aiAttributes: { fields: { url: { value: 'https://other.invalid' } } },
        }),
        manual: attributionFixture('manual'),
      },
      resourceLinks: { '/source': ['source', 'other', 'manual'] },
    });
    await expect(
      queries.getAiReviewFields({ attributionUuid: 'source' }),
    ).resolves.toEqual({
      result: {
        packageName: {
          value: 'Original AI name',
          reason: 'Manifest',
          details: '**Evidence**',
          deferred: false,
        },
        copyright: { reason: 'No holder found', deferred: true },
      },
    });
    await expect(
      queries.getAiReviewFields({ attributionUuid: 'manual' }),
    ).resolves.toEqual({ result: {} });
    await expect(
      queries.getAiReviewFields({ attributionUuid: 'missing' }),
    ).resolves.toEqual({ result: {} });
  });

  it('stores all AI fields in queryable columns and round-trips optional and unknown properties', async () => {
    const fields = Object.fromEntries(
      AI_REVIEW_SUPPORTED_FIELDS.map((key) => [
        key,
        { value: key === 'firstParty' ? false : `AI ${key}` },
      ]),
    );
    const metadata: AiAttributes = {
      fields: {
        ...fields,
        copyright: {
          deferred: true,
          reviewed: true,
          reason: 'No confirmed holder',
          details: '**Sources**',
          future: { nested: true },
        },
        licenseName: {
          value: 'MIT',
          deferred: false,
          reason: '',
        },
        url: { details: 'Only a note' },
        futureField: { value: 'kept', reviewed: false, extra: [1, true] },
        futureScalar: 'also kept',
      },
      model: 'preserved',
    };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source'],
      attributions: {
        source: attributionFixture('source', {
          packageName: 'Human name',
          aiAttributes: metadata,
        }),
      },
      resourceLinks: { '/source': ['source'] },
    });
    const rows = await getDb()
      .selectFrom('attribution_ai_field')
      .selectAll()
      .execute();
    expect(rows).toHaveLength(AI_REVIEW_SUPPORTED_FIELDS.length);
    expect(rows).toContainEqual({
      attribution_uuid: 'source',
      field_name: 'copyright',
      metadata_present: 1,
      modified: 0,
      deferred: 1,
      reviewed: 1,
      reason: 'No confirmed holder',
      details: '**Sources**',
      additional_data: '{"future":{"nested":true}}',
    });
    expect(rows).toContainEqual({
      attribution_uuid: 'source',
      field_name: 'licenseName',
      metadata_present: 1,
      modified: 1,
      deferred: 0,
      reviewed: 0,
      reason: '',
      details: null,
      additional_data: '{}',
    });
    expect(
      await getDb()
        .selectFrom('attribution_ai')
        .selectAll()
        .executeTakeFirstOrThrow(),
    ).toMatchObject({
      original_package_name: 'AI packageName',
      original_package_namespace: 'AI packageNamespace',
      original_package_type: 'AI packageType',
      original_package_version: 'AI packageVersion',
      original_url: null,
      original_license_name: 'MIT',
      original_copyright: null,
      original_first_party: 0,
    });
    const { result } = await getSaveFileArgs();
    expect(result.manualAttributions.source.aiAttributes).toEqual({
      ...metadata,
      humanModified: true,
    });
    expect(result.manualAttributions.source.packageName).toBe('Human name');

    await getDb()
      .deleteFrom('attribution')
      .where('uuid', '=', 'source')
      .execute();
    expect(
      await getDb().selectFrom('attribution_ai_field').selectAll().execute(),
    ).toEqual([]);
  });

  it('normalizes legacy reviewed=false to an absent flag without changing AI evidence', async () => {
    const field = {
      value: 'original',
      deferred: true,
      reason: 'Check upstream',
      details: '**Evidence**',
    };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source'],
      attributions: {
        source: attributionFixture('source', {
          packageName: 'original',
          aiAttributes: {
            fields: { packageName: { ...field, reviewed: false } },
          },
        }),
      },
      resourceLinks: { '/source': ['source'] },
    });

    expect(
      (await queries.getAiReviewFields({ attributionUuid: 'source' })).result
        .packageName,
    ).toEqual(field);
    const { result: details } = await queries.getAttributionData({
      attributionUuid: 'source',
    });
    expect(details.packageInfo.aiFieldReviews).toEqual({});
    expect(details.packageInfo.aiStatus?.deferred).toBe(true);
    const { result: saved } = await getSaveFileArgs();
    expect(saved.manualAttributions.source.aiAttributes?.fields).toEqual({
      packageName: field,
    });
  });

  it('preserves unsupported fields as opaque metadata without tracking modifications or deferrals', async () => {
    const metadata: AiAttributes = {
      fields: {
        futureField: { deferred: true, nested: [1, null] },
        packagePURLAppendix: { value: 'original appendix', deferred: true },
        licenseText: { value: 'original license text', deferred: true },
        comment: { value: 'original comment', deferred: true },
      },
    };
    await initializeAiAttributionFixture({
      resourcePaths: ['/source'],
      attributions: {
        source: attributionFixture('source', {
          packagePURLAppendix: 'changed appendix',
          licenseText: 'changed license text',
          comment: 'changed comment',
          aiAttributes: metadata,
        }),
      },
      resourceLinks: { '/source': ['source'] },
    });
    const rows = await getDb()
      .selectFrom('attribution_ai_field')
      .selectAll()
      .execute();
    expect(rows).toHaveLength(AI_REVIEW_SUPPORTED_FIELDS.length);
    expect(
      rows.every((row) => row.metadata_present === 0 && row.modified === 0),
    ).toBe(true);
    const { result } = await getSaveFileArgs();
    expect(result.manualAttributions.source.aiAttributes).toEqual({
      ...metadata,
      humanModified: false,
    });
    const { result: details } = await queries.getAttributionData({
      attributionUuid: 'source',
    });
    expect(details.packageInfo.aiStatus?.deferred).toBe(false);
  });

  it.each<{ metadata: AiAttributes; deferred: boolean }>([
    {
      metadata: { fields: { licenseName: { deferred: true } } },
      deferred: true,
    },
    {
      metadata: { fields: { licenseName: { deferred: false } } },
      deferred: false,
    },
    {
      metadata: { fields: { licenseName: { deferred: true, reviewed: true } } },
      deferred: false,
    },
    {
      metadata: {
        fields: { licenseName: { deferred: true, reviewed: false } },
      },
      deferred: true,
    },
    {
      metadata: {
        fields: {
          licenseName: { deferred: true, reviewed: true },
          copyright: { deferred: true },
        },
      },
      deferred: true,
    },
    {
      metadata: {
        fields: { licenseName: { deferred: true, reviewed: true } },
        deferredFields: {},
      },
      deferred: true,
    },
    {
      metadata: { fields: { licenseName: { reason: 'A note' } } },
      deferred: false,
    },
    {
      metadata: {
        fields: { licenseName: { value: 'MIT' } },
        deferredFields: {},
      },
      deferred: true,
    },
    { metadata: { deferredFields: {} }, deferred: true },
    { metadata: { fields: {} }, deferred: false },
    { metadata: {}, deferred: false },
  ])(
    'reports deferral from normalized fields with a legacy fallback: $metadata',
    async ({ metadata, deferred }) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source'],
        attributions: {
          source: attributionFixture('source', {
            licenseName: metadata.fields?.licenseName?.value,
            aiAttributes: metadata,
          }),
        },
        resourceLinks: { '/source': ['source'] },
      });
      const { result } = await queries.getAttributionData({
        attributionUuid: 'source',
      });
      expect(result.packageInfo.aiStatus?.deferred).toBe(deferred);
      const { result: progress } = await queries.getAiProgressBarData();
      expect(progress.deferredUnmodified).toBe(Number(deferred));
      expect(progress.nonDeferredUnmodified).toBe(Number(!deferred));
    },
  );

  it.each([undefined, {}])(
    'preserves absent versus empty fields on save: %j',
    async (fields) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source'],
        attributions: {
          source: attributionFixture('source', { aiAttributes: { fields } }),
        },
        resourceLinks: { '/source': ['source'] },
      });
      const { result } = await getSaveFileArgs();
      expect(result.manualAttributions.source.aiAttributes).toEqual({
        ...(fields === undefined ? {} : { fields }),
        humanModified: false,
      });
    },
  );

  it('keeps omitted and explicitly empty metadata distinct when matching', async () => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/source', '/target', '/copy'],
      attributions: {
        source: attributionFixture('source', { aiAttributes: {} }),
        target: attributionFixture('target', {
          packageName: 'human-added',
          aiAttributes: { fields: { packageName: {} } },
        }),
      },
      resourceLinks: { '/source': ['source'], '/target': ['target'] },
    });
    await mutations.createOrMatchAttributions({
      resourcePath: '/copy',
      attributions: {
        copy: attributionFixture('source', { packageName: 'human-added' }),
      },
    });
    const [copy] = await linkedAttributionIds('/copy');
    expect(copy).not.toBe('target');
    const { result } = await getSaveFileArgs();
    expect(result.manualAttributions[copy].aiAttributes).not.toHaveProperty(
      'fields',
    );
    expect(result.manualAttributions.target.aiAttributes?.fields).toEqual({
      packageName: {},
    });
  });

  it.each([
    { value: 'different guess' },
    { value: 'guess', reason: 'different explanation' },
    { value: 'guess', details: 'different details' },
    { value: 'guess', deferred: true },
  ])('does not consolidate different AI history: %j', async (targetField) => {
    await initializeAiAttributionFixture({
      resourcePaths: ['/source', '/target', '/copy'],
      attributions: {
        source: attributionFixture('source', {
          packageName: 'source',
          aiAttributes: { fields: { packageName: { value: 'guess' } } },
        }),
        target: attributionFixture('target', {
          packageName: 'target',
          aiAttributes: { fields: { packageName: targetField } },
        }),
      },
      resourceLinks: { '/source': ['source'], '/target': ['target'] },
    });
    await mutations.createOrMatchAttributions({
      resourcePath: '/copy',
      attributions: {
        copy: attributionFixture('source', { packageName: 'target' }),
      },
    });
    const [copyUuid] = await linkedAttributionIds('/copy');
    expect(copyUuid).not.toBe('source');
    expect(copyUuid).not.toBe('target');
    const { result } = await getSaveFileArgs();
    expect(result.manualAttributions[copyUuid]).toMatchObject({
      packageName: 'target',
      aiAttributes: {
        fields: { packageName: { value: 'guess' } },
        humanModified: true,
      },
    });
  });

  it.each(['original', 'different'])(
    'matches fields including unknown metadata, independently of key order: %s',
    async (futureField) => {
      await initializeAiAttributionFixture({
        resourcePaths: ['/source', '/target'],
        attributions: {
          source: attributionFixture('source', {
            packageName: 'before',
            aiAttributes: {
              fields: {
                packageName: { value: 'guess', reason: 'reason' },
                licenseName: { value: 'MIT' },
                futureField: 'original',
              },
            },
          }),
          target: attributionFixture('target', {
            packageName: 'after',
            aiAttributes: {
              fields: {
                licenseName: { value: 'MIT' },
                packageName: { reason: 'reason', value: 'guess' },
                futureField,
              },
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
      expect(await linkedAttributionIds('/source')).toEqual([
        futureField === 'original' ? 'target' : 'source',
      ]);
    },
  );
});
