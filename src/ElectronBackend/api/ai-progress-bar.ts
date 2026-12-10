// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { type ExpressionBuilder, sql } from 'kysely';

import {
  getAiDeferredExpression,
  getAiHumanModifiedExpression,
  isAiReviewed,
} from '../db/attribution-ai';
import { getDb } from '../db/db';
import type { DB } from '../db/generated/databaseTypes';
import { GET_LEGACY_RESOURCE_PATH, getResourceOrThrow } from './utils';

function getReviewableAiAttributions() {
  return getDb()
    .selectFrom('attribution_ai')
    .innerJoin(
      'attribution',
      'attribution.uuid',
      'attribution_ai.attribution_uuid',
    )
    .where('attribution.is_external', '=', 0)
    .where('attribution.is_resolved', '=', 0);
}

function getWritableResourceLinks(
  eb: ExpressionBuilder<DB, 'attribution' | 'attribution_ai'>,
) {
  return eb
    .selectFrom('resource_to_attribution')
    .innerJoin('resource', 'resource.id', 'resource_to_attribution.resource_id')
    .select('resource_to_attribution.resource_id')
    .whereRef(
      'resource_to_attribution.attribution_uuid',
      '=',
      'attribution.uuid',
    )
    .where('resource.is_readonly', '=', 0);
}

function getAiReviewStatus(
  eb: ExpressionBuilder<DB, 'attribution' | 'attribution_ai'>,
) {
  const deferred = getAiDeferredExpression(eb);
  const reviewed = isAiReviewed(eb);
  return {
    deferred,
    reviewed: eb.and([eb.not(deferred), reviewed]),
    humanModified: eb.and([
      eb.not(deferred),
      eb.not(reviewed),
      getAiHumanModifiedExpression(eb),
    ]),
    noReviewNeeded: eb.and([
      eb.not(deferred),
      eb.not(reviewed),
      eb.not(getAiHumanModifiedExpression(eb)),
    ]),
  };
}

export async function hasAiAttributions() {
  const result = Boolean(
    await getDb()
      .selectFrom('attribution_ai')
      .select('attribution_uuid')
      .limit(1)
      .executeTakeFirst(),
  );
  return { result };
}

async function getAiAttributionCounts() {
  // Counts attribution rows, not links: the correlated EXISTS probes the
  // attribution_uuid/resource_id index and stops at the first writable link.
  // Shared by progress bar and statistics: one scan classifies AI states and
  // counts non-AI attributions together.
  const result = await getDb()
    .selectFrom('attribution')
    .leftJoin(
      'attribution_ai',
      'attribution.uuid',
      'attribution_ai.attribution_uuid',
    )
    .where('attribution.is_external', '=', 0)
    .where('attribution.is_resolved', '=', 0)
    .where((eb) => eb.exists(getWritableResourceLinks(eb)))
    .select((eb) => {
      const { deferred, reviewed, humanModified, noReviewNeeded } =
        getAiReviewStatus(eb);
      const aiRow = eb('attribution_ai.attribution_uuid', 'is not', null);
      return [
        eb.fn
          .countAll<number>()
          .filterWhere(eb.and([aiRow, noReviewNeeded]))
          .as('noReviewNeeded'),
        eb.fn
          .countAll<number>()
          .filterWhere(eb.and([aiRow, humanModified]))
          .as('humanModified'),
        eb.fn
          .countAll<number>()
          .filterWhere(eb.and([aiRow, reviewed]))
          .as('reviewed'),
        eb.fn
          .countAll<number>()
          .filterWhere(eb.and([aiRow, deferred]))
          .as('needsReview'),
        eb.fn.countAll<number>().filterWhere(eb.not(aiRow)).as('nonAi'),
      ];
    })
    .executeTakeFirstOrThrow();
  return { result };
}

export async function getAiProgressBarData() {
  const { result } = await getAiAttributionCounts();
  return {
    result: {
      noReviewNeeded: result.noReviewNeeded,
      humanModified: result.humanModified,
      reviewed: result.reviewed,
      needsReview: result.needsReview,
    },
  };
}

export async function aiAttributionStatistics() {
  const { result } = await getAiAttributionCounts();

  return {
    result: [
      {
        name: 'noReviewNeeded' as const,
        count: result.noReviewNeeded,
      },
      {
        name: 'humanModified' as const,
        count: result.humanModified,
      },
      {
        name: 'needsReview' as const,
        count: result.needsReview,
      },
      { name: 'reviewed' as const, count: result.reviewed },
      { name: 'nonAi' as const, count: result.nonAi },
    ],
  };
}

export async function getNextAttributionToReviewForAi({
  selectedResourcePath,
  selectedAttributionUuid,
}: {
  selectedResourcePath: string;
  selectedAttributionUuid: string;
}) {
  const selectedResource = await getResourceOrThrow(
    getDb(),
    selectedResourcePath,
  );
  const target = await getDb()
    // Materialize one anchor per pending attribution. This prevents SQLite
    // from flattening the scalar lookup into the outer sort and repeating it.
    // The ordered, indexed lookup stops at the first writable link, rather
    // than joining and grouping every link of every AI attribution.
    .with(
      (cte) => cte('pending_ai_attributions').materialized(),
      () =>
        getReviewableAiAttributions()
          .where(getAiDeferredExpression)
          .select('attribution.uuid')
          .select((eb) =>
            getWritableResourceLinks(eb)
              .orderBy('resource_to_attribution.resource_id')
              .limit(1)
              .as('resource_id'),
          ),
    )
    .selectFrom((db) =>
      db
        .selectFrom('pending_ai_attributions')
        .where('resource_id', 'is not', null)
        .selectAll()
        .orderBy(
          sql`(resource_id > ${selectedResource.id} OR (resource_id = ${selectedResource.id} AND uuid > ${selectedAttributionUuid}))`,
          'desc',
        )
        .orderBy('resource_id')
        .orderBy('uuid')
        .limit(1)
        .as('next_attribution'),
    )
    .innerJoin('resource', 'resource.id', 'next_attribution.resource_id')
    .select(['uuid as attributionUuid', GET_LEGACY_RESOURCE_PATH])
    .executeTakeFirst();
  return {
    result: target
      ? { attributionUuid: target.attributionUuid, resourcePath: target.path }
      : null,
  };
}
