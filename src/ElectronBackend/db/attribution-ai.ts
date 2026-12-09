// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type {
  AliasableExpression,
  ExpressionBuilder,
  Kysely,
  Selectable,
  SqlBool,
  Transaction,
} from 'kysely';

import {
  type AiReviewFilter,
  isAiAttributionFieldModified,
} from '../../shared/ai-review';
import {
  type AttributionContent,
  THIRD_PARTY_KEYS,
} from '../../shared/attribution-comparison';
import {
  AI_REVIEW_SUPPORTED_FIELDS,
  type AiAttributes,
  type AiReviewField,
  type AiReviewSupportedField,
  type CommonPackageInfo,
  type PackageInfo,
} from '../../shared/shared-types';
import { packageInfoFromAttributionRow } from './attributionData';
import type { Attribution, AttributionAi, DB } from './generated/databaseTypes';
import { jsonArraySelection } from './json-array-selection';

const AI_REVIEW_THIRD_PARTY_FIELDS = AI_REVIEW_SUPPORTED_FIELDS.filter((key) =>
  THIRD_PARTY_KEYS.includes(key),
);

const AI_ORIGINAL_CONTENT_COLUMNS = [
  'original_package_name',
  'original_package_namespace',
  'original_package_type',
  'original_package_version',
  'original_url',
  'original_license_name',
  'original_copyright',
  'original_first_party',
] as const satisfies ReadonlyArray<keyof AttributionAi>;

/** Preserve missing originals, including the distinction between absent and false. */
function aiOriginalContentFromRow(
  row: Pick<
    Selectable<AttributionAi>,
    (typeof AI_ORIGINAL_CONTENT_COLUMNS)[number]
  >,
): Pick<CommonPackageInfo, AiReviewSupportedField> {
  return {
    packageName: row.original_package_name ?? undefined,
    packageNamespace: row.original_package_namespace ?? undefined,
    packageType: row.original_package_type ?? undefined,
    packageVersion: row.original_package_version ?? undefined,
    url: row.original_url ?? undefined,
    licenseName: row.original_license_name ?? undefined,
    copyright: row.original_copyright ?? undefined,
    firstParty:
      row.original_first_party === null
        ? undefined
        : Boolean(row.original_first_party),
  };
}

export async function getAiFieldsByAttribution(
  db: Kysely<DB>,
  uuids?: Array<string>,
  includeExtensions = true,
) {
  const rows = await db
    .selectFrom('attribution_ai_field')
    .selectAll()
    .where('metadata_present', '=', 1)
    .$if(uuids !== undefined, (query) =>
      query.where('attribution_uuid', 'in', jsonArraySelection(uuids!)),
    )
    .execute();
  const fields = new Map<string, NonNullable<AiAttributes['fields']>>();
  if (!rows.length) {
    return fields;
  }
  // Read and decode originals once per attribution, rather than repeating them
  // for every field row (notably long copyright strings during bulk export).
  const originalsByAttribution = new Map(
    (
      await db
        .selectFrom('attribution_ai')
        .select(['attribution_uuid', ...AI_ORIGINAL_CONTENT_COLUMNS])
        .$if(uuids !== undefined, (query) =>
          query.where('attribution_uuid', 'in', jsonArraySelection(uuids!)),
        )
        .execute()
    ).map((row) => [row.attribution_uuid, aiOriginalContentFromRow(row)]),
  );
  for (const row of rows) {
    const originals = originalsByAttribution.get(row.attribution_uuid);
    // A nontransactional focused read can race with attribution deletion.
    if (!originals) {
      continue;
    }
    const attributionFields = fields.get(row.attribution_uuid) ?? {};
    const addField = <K extends AiReviewSupportedField>(key: K) => {
      const field: AiReviewField<K> & Record<string, unknown> = {
        ...(includeExtensions
          ? (JSON.parse(row.additional_data) as Record<string, unknown>)
          : {}),
        ...(originals[key] === undefined ? {} : { value: originals[key] }),
        ...(row.reason === null ? {} : { reason: row.reason }),
        ...(row.details === null ? {} : { details: row.details }),
        ...(row.deferred === null ? {} : { deferred: Boolean(row.deferred) }),
        ...(row.reviewed === 1 ? { reviewed: true } : {}),
      };
      attributionFields[key] = field;
    };
    addField(row.field_name);
    fields.set(row.attribution_uuid, attributionFields);
  }
  return fields;
}

export type AttributionWithAiStatus = Selectable<Attribution> & {
  ai_attribution_uuid: string | null;
  ai_human_modified: SqlBool;
  ai_deferred: SqlBool;
  ai_is_legacy: SqlBool;
};

function getAttributionAiQuery(eb: ExpressionBuilder<DB, 'attribution'>) {
  return eb
    .selectFrom('attribution_ai')
    .select('attribution_uuid')
    .whereRef('attribution_ai.attribution_uuid', '=', 'attribution.uuid');
}

export function getAiDeferredExpression(
  eb: ExpressionBuilder<DB, 'attribution_ai'>,
) {
  const fields = eb
    .selectFrom('attribution_ai_field')
    .select('attribution_uuid')
    .whereRef(
      'attribution_ai_field.attribution_uuid',
      '=',
      'attribution_ai.attribution_uuid',
    );
  const outstandingFields = fields
    .innerJoin(
      'attribution',
      'attribution.uuid',
      'attribution_ai_field.attribution_uuid',
    )
    .where((eb) =>
      eb.or([
        eb('attribution.first_party', '=', 0),
        eb('field_name', 'not in', AI_REVIEW_THIRD_PARTY_FIELDS),
      ]),
    )
    .where('deferred', '=', 1)
    .where('reviewed', '=', 0);
  // Tracking rows exist only when the file supplies fields. Otherwise the
  // legacy object's presence is the only available deferral information.
  return eb
    .case()
    .when(eb.exists(fields))
    .then(eb.exists(outstandingFields))
    .else(eb('attribution_ai.deferred_fields', 'is not', null))
    .end();
}

export function getAiHumanModifiedExpression(
  eb: ExpressionBuilder<DB, 'attribution_ai'>,
) {
  return eb.exists(
    eb
      .selectFrom('attribution_ai_field')
      .select('attribution_uuid')
      .whereRef(
        'attribution_ai_field.attribution_uuid',
        '=',
        'attribution_ai.attribution_uuid',
      )
      .where('modified', '=', 1),
  );
}

export function isAiDeferred(
  eb: ExpressionBuilder<DB, 'attribution'>,
): AliasableExpression<SqlBool> {
  return eb.exists(getAttributionAiQuery(eb).where(getAiDeferredExpression));
}

export function isAiHumanModified(
  eb: ExpressionBuilder<DB, 'attribution'>,
): AliasableExpression<SqlBool> {
  return eb.exists(
    eb
      .selectFrom('attribution_ai_field')
      .select('attribution_uuid')
      .whereRef(
        'attribution_ai_field.attribution_uuid',
        '=',
        'attribution.uuid',
      )
      .where('modified', '=', 1),
  );
}

export function isAiGenerated(
  eb: ExpressionBuilder<DB, 'attribution'>,
): AliasableExpression<SqlBool> {
  return eb.exists(getAttributionAiQuery(eb));
}

export function isAiReviewed(
  eb: ExpressionBuilder<DB, 'attribution'>,
): AliasableExpression<SqlBool> {
  return eb.exists(
    eb
      .selectFrom('attribution_ai_field')
      .select('attribution_uuid')
      .whereRef(
        'attribution_ai_field.attribution_uuid',
        '=',
        'attribution.uuid',
      )
      .where('reviewed', '=', 1),
  );
}

export function getAiReviewFilterExpression(
  eb: ExpressionBuilder<DB, 'attribution'>,
  filter: AiReviewFilter,
): AliasableExpression<SqlBool> {
  switch (filter) {
    case 'all':
      return eb.and([]);
    case 'deferred':
      return isAiDeferred(eb);
    case 'needsFollowUp':
      return eb('attribution.follow_up', '=', 1);
    case 'humanModified':
      return isAiHumanModified(eb);
    case 'reviewed':
      return eb.and([eb.not(isAiDeferred(eb)), isAiReviewed(eb)]);
  }
}

export function selectAttributionsWithAiStatus(db: Kysely<DB>) {
  return db
    .selectFrom('attribution')
    .leftJoin(
      'attribution_ai',
      'attribution.uuid',
      'attribution_ai.attribution_uuid',
    )
    .selectAll('attribution')
    .select('attribution_ai.attribution_uuid as ai_attribution_uuid')
    .select((eb) => isAiHumanModified(eb).as('ai_human_modified'))
    .select((eb) =>
      eb
        .not(
          eb.exists(
            eb
              .selectFrom('attribution_ai_field')
              .select('attribution_uuid')
              .whereRef(
                'attribution_ai_field.attribution_uuid',
                '=',
                'attribution.uuid',
              ),
          ),
        )
        .as('ai_is_legacy'),
    )
    .select((eb) => getAiDeferredExpression(eb).as('ai_deferred'));
}

export function packageInfoWithAiStatusFromRow(
  row: AttributionWithAiStatus,
): PackageInfo {
  return {
    ...packageInfoFromAttributionRow(row),
    ...(row.ai_attribution_uuid === null
      ? {}
      : {
          aiStatus: {
            humanModified: Boolean(row.ai_human_modified),
            deferred: Boolean(row.ai_deferred),
            ...(row.ai_is_legacy ? { isLegacy: true } : {}),
          },
        }),
  };
}

export async function initializeAttributionAiFromSource(
  trx: Transaction<DB>,
  sourceUuid: string,
  targetUuid: string,
) {
  const result = await trx
    .insertInto('attribution_ai')
    .columns([
      'attribution_uuid',
      'additional_data',
      'deferred_fields',
      ...AI_ORIGINAL_CONTENT_COLUMNS,
    ])
    .expression((eb) =>
      eb
        .selectFrom('attribution_ai')
        .select([
          eb.val(targetUuid).as('attribution_uuid'),
          'additional_data',
          'deferred_fields',
          ...AI_ORIGINAL_CONTENT_COLUMNS,
        ])
        .where('attribution_uuid', '=', sourceUuid),
    )
    .executeTakeFirstOrThrow();
  if (!result.numInsertedOrUpdatedRows) {
    return;
  }
  await initializeAttributionAiFieldsFromSource(trx, sourceUuid, targetUuid);
}

async function initializeAttributionAiFieldsFromSource(
  trx: Transaction<DB>,
  sourceUuid: string,
  targetUuid: string,
) {
  await trx
    .insertInto('attribution_ai_field')
    .columns([
      'attribution_uuid',
      'field_name',
      'metadata_present',
      'modified',
      'reason',
      'details',
      'deferred',
      'reviewed',
      'additional_data',
    ])
    .expression((eb) =>
      eb
        .selectFrom('attribution_ai_field')
        .select([
          eb.val(targetUuid).as('attribution_uuid'),
          'field_name',
          'metadata_present',
          'modified',
          'reason',
          'details',
          'deferred',
          'reviewed',
          'additional_data',
        ])
        .where('attribution_uuid', '=', sourceUuid),
    )
    .execute();
}

export async function updateAttributionAiReview(
  trx: Kysely<DB>,
  attributionUuid: string,
  content: AttributionContent & Pick<PackageInfo, 'aiFieldReviews'>,
) {
  const fields = await trx
    .selectFrom('attribution_ai_field')
    .innerJoin(
      'attribution_ai',
      'attribution_ai.attribution_uuid',
      'attribution_ai_field.attribution_uuid',
    )
    .select([
      'field_name',
      'modified',
      'reviewed',
      'metadata_present',
      'deferred',
    ])
    .select(AI_ORIGINAL_CONTENT_COLUMNS)
    .where('attribution_ai_field.attribution_uuid', '=', attributionUuid)
    .execute();
  for (const field of fields) {
    const fieldName = field.field_name as AiReviewSupportedField;
    const modified = Number(
      isAiAttributionFieldModified(
        content,
        field.field_name,
        aiOriginalContentFromRow(field)[field.field_name],
      ),
    );
    let reviewed = field.reviewed;
    if (
      content.aiFieldReviews !== undefined &&
      field.metadata_present &&
      field.deferred === 1
    ) {
      reviewed = content.aiFieldReviews[fieldName] ? 1 : 0;
    }
    if (modified !== field.modified || reviewed !== field.reviewed) {
      await trx
        .updateTable('attribution_ai_field')
        .set({ modified, reviewed })
        .where('attribution_uuid', '=', attributionUuid)
        .where('field_name', '=', field.field_name)
        .execute();
    }
  }
}
