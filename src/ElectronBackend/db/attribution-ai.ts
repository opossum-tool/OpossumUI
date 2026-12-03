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
import type { AttributionContent } from '../../shared/attribution-comparison';
import type {
  AiAttributes,
  AiFieldValue,
  AiReviewSupportedField,
  PackageInfo,
} from '../../shared/shared-types';
import { packageInfoFromAttributionRow } from './attributionData';
import type { Attribution, DB } from './generated/databaseTypes';
import { jsonArraySelection } from './json-array-selection';

/** Boolean originals share the text value column but keep their JSON type at the API boundary. */
export function aiFieldValueFromRow(row: {
  field_name: string;
  value: string | null;
}): AiFieldValue | undefined {
  return row.value === null
    ? undefined
    : row.field_name === 'firstParty'
      ? row.value === 'true'
      : row.value;
}

export async function getAiFieldsByAttribution(
  db: Kysely<DB>,
  uuids?: Array<string>,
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
  for (const row of rows) {
    const attributionFields = fields.get(row.attribution_uuid) ?? {};
    attributionFields[row.field_name as AiReviewSupportedField] = {
      ...(JSON.parse(row.additional_data) as Record<string, unknown>),
      ...(row.value === null ? {} : { value: aiFieldValueFromRow(row) }),
      ...(row.reason === null ? {} : { reason: row.reason }),
      ...(row.details === null ? {} : { details: row.details }),
      ...(row.deferred === null ? {} : { deferred: Boolean(row.deferred) }),
      ...(row.reviewed === 1 ? { reviewed: true } : {}),
    };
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

// Keep the existing legacy condition until deferredFields support is removed.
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
  return eb.or([
    eb.exists(fields.where('deferred', '=', 1).where('reviewed', '=', 0)),
    eb('attribution_ai.deferred_fields', 'is not', null),
  ]);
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
    case 'fullyResolved':
      return eb.and([
        eb.not(isAiDeferred(eb)),
        eb('attribution.follow_up', '=', 0),
      ]);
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
            ...(row.ai_is_legacy && {
              isLegacy: true,
            }),
          },
        }),
  };
}

export async function copyAttributionAi(
  trx: Transaction<DB>,
  sourceUuid: string,
  targetUuid: string,
) {
  const result = await trx
    .insertInto('attribution_ai')
    .columns(['attribution_uuid', 'additional_data', 'deferred_fields'])
    .expression((eb) =>
      eb
        .selectFrom('attribution_ai')
        .select([
          eb.val(targetUuid).as('attribution_uuid'),
          'additional_data',
          'deferred_fields',
        ])
        .where('attribution_uuid', '=', sourceUuid),
    )
    .executeTakeFirstOrThrow();
  if (!result.numInsertedOrUpdatedRows) {
    return;
  }
  await copyAttributionAiFields(trx, sourceUuid, targetUuid);
}

async function copyAttributionAiFields(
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
      'value',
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
          'value',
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
    .select([
      'field_name',
      'value',
      'modified',
      'reviewed',
      'metadata_present',
      'deferred',
    ])
    .where('attribution_uuid', '=', attributionUuid)
    .execute();
  for (const field of fields) {
    const fieldName = field.field_name as AiReviewSupportedField;
    const modified = Number(
      isAiAttributionFieldModified(
        content,
        fieldName,
        aiFieldValueFromRow(field),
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
