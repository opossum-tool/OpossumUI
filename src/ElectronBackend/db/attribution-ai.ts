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

import type { AiReviewFilter } from '../../shared/ai-review';
import {
  type AttributionContent,
  getEffectiveHumanModified,
} from '../../shared/attribution-comparison';
import type {
  AiAttributes,
  AiFieldKey,
  PackageInfo,
} from '../../shared/shared-types';
import {
  ATTRIBUTION_CONTENT_COLUMNS,
  attributionContentFromRow,
  packageInfoFromAttributionRow,
} from './attributionData';
import type { Attribution, DB } from './generated/databaseTypes';
import { jsonArraySelection } from './json-array-selection';

export async function getAiFieldsByAttribution(
  db: Kysely<DB>,
  uuids?: Array<string>,
) {
  const rows = await db
    .selectFrom('attribution_ai_field')
    .selectAll()
    .$if(uuids !== undefined, (query) =>
      query.where('attribution_uuid', 'in', jsonArraySelection(uuids!)),
    )
    .execute();
  const fields = new Map<string, NonNullable<AiAttributes['fields']>>();
  for (const row of rows) {
    const attributionFields = fields.get(row.attribution_uuid) ?? {};
    attributionFields[row.field_name as AiFieldKey] = {
      ...(JSON.parse(row.additional_data) as Record<string, unknown>),
      ...(row.value === null ? {} : { value: row.value }),
      ...(row.reason === null ? {} : { reason: row.reason }),
      ...(row.details === null ? {} : { details: row.details }),
      ...(row.deferred === null ? {} : { deferred: Boolean(row.deferred) }),
    };
    fields.set(row.attribution_uuid, attributionFields);
  }
  return fields;
}

export type AttributionWithAiStatus = Selectable<Attribution> & {
  ai_attribution_uuid: string | null;
  ai_human_modified: number | null;
  ai_deferred: SqlBool;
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
    eb.exists(fields.where('deferred', '=', 1)),
    eb('attribution_ai.deferred_fields', 'is not', null),
  ]);
}

export function getAiHumanModifiedExpression(
  eb: ExpressionBuilder<DB, 'attribution_ai'>,
) {
  return eb(eb.fn.coalesce('attribution_ai.human_modified', eb.val(0)), '=', 1);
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
    getAttributionAiQuery(eb).where(getAiHumanModifiedExpression),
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
    .select([
      'attribution_ai.attribution_uuid as ai_attribution_uuid',
      'attribution_ai.human_modified as ai_human_modified',
    ])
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
            ...(row.ai_human_modified === null
              ? {}
              : { humanModified: Boolean(row.ai_human_modified) }),
            deferred: Boolean(row.ai_deferred),
          },
        }),
  };
}

export async function copyAttributionAi(
  trx: Transaction<DB>,
  sourceUuid: string,
  targetUuid: string,
) {
  await trx
    .insertInto('attribution_ai')
    .columns([
      'attribution_uuid',
      'additional_data',
      'deferred_fields',
      'human_modified',
    ])
    .expression((eb) =>
      eb
        .selectFrom('attribution_ai')
        .select([
          eb.val(targetUuid).as('attribution_uuid'),
          'additional_data',
          'deferred_fields',
          'human_modified',
        ])
        .where('attribution_uuid', '=', sourceUuid),
    )
    .execute();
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
      'value',
      'reason',
      'details',
      'deferred',
      'additional_data',
    ])
    .expression((eb) =>
      eb
        .selectFrom('attribution_ai_field')
        .select([
          eb.val(targetUuid).as('attribution_uuid'),
          'field_name',
          'value',
          'reason',
          'details',
          'deferred',
          'additional_data',
        ])
        .where('attribution_uuid', '=', sourceUuid),
    )
    .execute();
}

export async function createAttributionAiFromSource(
  trx: Transaction<DB>,
  sourceUuid: string,
  target: AttributionContent & { id: string },
) {
  const source = await trx
    .selectFrom('attribution')
    .innerJoin(
      'attribution_ai',
      'attribution.uuid',
      'attribution_ai.attribution_uuid',
    )
    .select(ATTRIBUTION_CONTENT_COLUMNS)
    .select([
      'attribution_ai.additional_data as ai_additional_data',
      'attribution_ai.deferred_fields',
      'attribution_ai.human_modified',
    ])
    .where('attribution.uuid', '=', sourceUuid)
    .executeTakeFirst();

  if (!source) {
    return;
  }

  const humanModified = getEffectiveHumanModified(
    attributionContentFromRow(source),
    target,
    source.human_modified === null ? undefined : Boolean(source.human_modified),
  );
  await trx
    .insertInto('attribution_ai')
    .values({
      attribution_uuid: target.id,
      additional_data: source.ai_additional_data,
      deferred_fields: source.deferred_fields,
      human_modified:
        humanModified === undefined ? null : Number(humanModified),
    })
    .execute();
  await copyAttributionAiFields(trx, sourceUuid, target.id);
}

export async function updateAttributionAiHumanModified(
  trx: Kysely<DB>,
  attributionUuid: string,
  humanModified: boolean | undefined,
) {
  await trx
    .updateTable('attribution_ai')
    .set(
      'human_modified',
      humanModified === undefined ? null : Number(humanModified),
    )
    .where('attribution_uuid', '=', attributionUuid)
    .execute();
}
