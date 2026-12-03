// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { type Kysely, sql } from 'kysely';
import { omit, uniqBy } from 'lodash-es';

import type {
  AttributionFilterKey,
  AttributionValueFilters,
} from '../../shared/attribution-filters';
import type {
  AiReviewFields,
  AiReviewSupportedField,
  ExternalAttributionSources,
  LicenseOption,
  PackageInfo,
  ProjectMetadata,
  RawClassificationsConfig,
} from '../../shared/shared-types';
import {
  aiFieldValueFromRow,
  packageInfoWithAiStatusFromRow,
  selectAttributionsWithAiStatus,
} from '../db/attribution-ai';
import { packageInfoFromAttributionRow } from '../db/attributionData';
import { getDb } from '../db/db';
import type { DB } from '../db/generated/databaseTypes';
import { jsonArraySelection } from '../db/json-array-selection';
import { isProjectSplit } from '../db/split-info';
import {
  AttributionResourceAccess,
  EDITABLE_ATTRIBUTION_RESOURCE_ACCESS,
} from '../types/types';
import {
  aiAttributionStatistics,
  getAiProgressBarData,
  getNextAttributionToReviewForAi,
  hasAiAttributions,
} from './ai-progress-bar';
import { getAiReviewCounts } from './attributions/ai-review-counts';
import { listAttributionRelationCounts } from './attributions/attribution-relation-counts';
import { getAttributionSelectionSummary } from './attributions/attribution-selection-queries';
import { getAttributionPreview } from './attributions/get-attribution-preview';
import {
  listAttributionPreview,
  listAttributionsPage,
  locateAttribution,
} from './attributions/listAttributionsPage';
import {
  getFilterExpression,
  getFilterKeys,
  getIncompleteCoordinatesExpression,
  getIncompleteLegalExpression,
  getSearchExpression,
  getValueFilterExpression,
} from './filters';
import {
  getAttributionProgressBarData,
  getClassificationProgressBarData,
  getCriticalityProgressBarData,
  getNextFileToReviewForAttribution,
  getNextFileToReviewForClassification,
  getNextFileToReviewForCriticality,
} from './progressBarQueries';
import {
  getLinkedResourceTree,
  getResourceTree,
  getResourceTreeAiDeferredCount,
  getResourceTreeUnreviewedCount,
} from './resourceTree';
import { getNodePathsToExpand } from './resourceTreeExpansion';
import {
  externalAttributionStatistics,
  licenseTable,
  manualAttributionStatistics,
} from './statistics';
import {
  attributionToResourceRelationship,
  findMatchingAttributionUuidForLink,
  getClosestAncestorWithManualAttributionsBelowBreakpoint,
  getResourceOrThrow,
  removeParentFromPath,
  removeTrailingSlash,
  type ResourceRelationship,
  resourcesToExpand,
  toSnakeCase,
} from './utils';

type AutocompletableAttribute =
  | 'packageType'
  | 'packageNamespace'
  | 'packageName'
  | 'packageVersion'
  | 'url'
  | 'licenseName';

type AutocompleteOptions = Record<
  'manual' | 'external',
  Array<{ contained_uuid: string; value: string; count: number }>
>;

export type FilterProperties = {
  total: number;
  licenses: Array<LicenseOption>;
} & Partial<Record<AttributionFilterKey, number>>;

export type FilterPropertiesWithCanonicalLicenseNames = Omit<
  FilterProperties,
  'licenses'
> & { licenses: Array<{ name: string; canonical_name: string }> };

type AttributionCounts = Partial<
  Record<ResourceRelationship, FilterProperties>
> &
  Record<'all' | 'sameOrDescendant', FilterProperties>;

type QueryFunction = (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  param?: any,
) => Promise<{ result: NonNullable<unknown> | null }>; // Tanstack doesn't allow functions to return undefined

function mergeFilterProperties(
  counts: Array<FilterPropertiesWithCanonicalLicenseNames | undefined>,
): FilterPropertiesWithCanonicalLicenseNames {
  const result = {
    ...Object.fromEntries(['total', ...getFilterKeys()].map((key) => [key, 0])),
    licenses: [] as Array<{ name: string; canonical_name: string }>,
  } as FilterPropertiesWithCanonicalLicenseNames;

  for (const count of counts.filter((count) => count !== undefined)) {
    for (const [key, value] of Object.entries(count)) {
      if (key === 'licenses') {
        result.licenses = [
          ...new Set([
            ...result.licenses,
            ...(value as Array<{ name: string; canonical_name: string }>),
          ]),
        ];
      } else {
        const filterKey = key as AttributionFilterKey | 'total';
        result[filterKey] = (result[filterKey] ?? 0) + (value as number);
      }
    }
  }

  return result;
}

type FilterContext = {
  external: boolean;
  filters: Array<AttributionFilterKey>;
  valueFilters?: AttributionValueFilters;
  resourcePathForRelationships: string;
  search?: string;
  showResolved?: boolean;
  includeReadonly?: boolean;
  excludeUnrelated?: boolean;
};

async function filteredAttributions(props: FilterContext) {
  const db = getDb();
  const resource = await getResourceOrThrow(
    db,
    props.resourcePathForRelationships,
  );

  const closestAncestor =
    await getClosestAncestorWithManualAttributionsBelowBreakpoint(
      db,
      resource.id,
    );

  let query = db.selectFrom('attribution').select(
    attributionToResourceRelationship({
      resource,
      ancestorId: closestAncestor,
    }).as('relationship'),
  );

  query = query.where('is_external', '=', Number(props.external));
  if (props.includeReadonly) {
    query = query.where((eb) =>
      eb.or([
        eb('resource_access', 'in', EDITABLE_ATTRIBUTION_RESOURCE_ACCESS),
        eb(
          attributionToResourceRelationship({
            resource,
            ancestorId: closestAncestor,
          }),
          '!=',
          'unrelated',
        ),
      ]),
    );
  } else {
    query = query.where(
      'resource_access',
      'in',
      EDITABLE_ATTRIBUTION_RESOURCE_ACCESS,
    );
  }

  if (props.excludeUnrelated) {
    query = query.where(
      attributionToResourceRelationship({
        resource,
        ancestorId: closestAncestor,
      }),
      '!=',
      'unrelated',
    );
  }

  for (const filter of props.filters) {
    query = query.where(getFilterExpression(filter));
  }

  const valueFilterExpression = getValueFilterExpression(
    props.valueFilters ?? {},
  );
  if (valueFilterExpression) {
    query = query.where(valueFilterExpression);
  }

  if (props.search) {
    const search = props.search;
    query = query.where(getSearchExpression(search));
  }

  if (!props.showResolved) {
    query = query.where('is_resolved', '=', 0);
  }

  return query;
}

function normalizeLicenseOptions(
  licenses: Array<{ name: string; canonical_name: string | null }>,
): Array<LicenseOption> {
  return uniqBy(licenses, (l) => l.canonical_name)
    .filter(
      (l): l is { name: string; canonical_name: string } =>
        l.canonical_name !== null && !!l.name,
    )
    .map((l) => ({ id: l.canonical_name, label: l.name }))
    .toSorted((a, b) => a.label.localeCompare(b.label));
}

export const queries = {
  async isProjectSplit() {
    return { result: await isProjectSplit() };
  },
  getAttributionPreview,
  getAiReviewCounts,
  listAttributionRelationCounts,
  listAttributionsPage,
  listAttributionPreview,
  locateAttribution,
  getAttributionSelectionSummary,
  getResourceTree,
  getLinkedResourceTree,
  getResourceTreeUnreviewedCount,
  getResourceTreeAiDeferredCount,
  manualAttributionStatistics,
  externalAttributionStatistics,
  aiAttributionStatistics,
  licenseTable,

  async getAiReviewFields({
    attributionUuid,
  }: {
    attributionUuid: string;
  }): Promise<{ result: AiReviewFields }> {
    const rows = await getDb()
      .selectFrom('attribution_ai_field')
      .select([
        'field_name',
        'value',
        'reason',
        'details',
        'deferred',
        'reviewed',
      ])
      .where('attribution_uuid', '=', attributionUuid)
      .where('metadata_present', '=', 1)
      .execute();
    const result: AiReviewFields = {};
    for (const row of rows) {
      result[row.field_name as AiReviewSupportedField] = {
        ...(row.value === null ? {} : { value: aiFieldValueFromRow(row) }),
        ...(row.reason === null ? {} : { reason: row.reason }),
        ...(row.details === null ? {} : { details: row.details }),
        ...(row.deferred === null ? {} : { deferred: Boolean(row.deferred) }),
        ...(row.reviewed === null ? {} : { reviewed: Boolean(row.reviewed) }),
      };
    }
    return { result };
  },

  async getAttributionData(props: { attributionUuid: string }) {
    const result = await selectAttributionsWithAiStatus(getDb())
      .where('attribution.uuid', '=', props.attributionUuid)
      .executeTakeFirstOrThrow();
    const reviews =
      result.ai_attribution_uuid === null
        ? undefined
        : await getDb()
            .selectFrom('attribution_ai_field')
            .select(['field_name', 'reviewed'])
            .where('attribution_uuid', '=', props.attributionUuid)
            .where('metadata_present', '=', 1)
            .where('reviewed', 'is not', null)
            .execute();

    return {
      result: {
        packageInfo: {
          ...packageInfoWithAiStatusFromRow(result),
          ...(reviews && {
            aiFieldReviews: Object.fromEntries(
              reviews.map(({ field_name, reviewed }) => [
                field_name,
                Boolean(reviewed),
              ]),
            ),
          }),
          resourceAccess:
            result.resource_access === AttributionResourceAccess.Mixed
              ? 'mixed'
              : result.resource_access === AttributionResourceAccess.Readonly
                ? 'readonly'
                : 'writable',
        } satisfies PackageInfo,
        isExternal: Boolean(result.is_external),
      },
    };
  },
  async autoCompleteOptions({
    attributeName,
  }: {
    attributeName: AutocompletableAttribute;
  }): Promise<{
    result: AutocompleteOptions;
  }> {
    const query = getDb()
      .selectFrom('attribution')
      .select((eb) => [
        'uuid as contained_uuid',
        eb.ref(toSnakeCase(attributeName)).$notNull().as('value'),
        'is_external',
        eb.fn.countAll<number>().as('count'),
      ])
      .where('is_resolved', '=', 0)
      .where('resource_access', 'in', EDITABLE_ATTRIBUTION_RESOURCE_ACCESS)
      .where(toSnakeCase(attributeName), 'is not', null)
      .where(toSnakeCase(attributeName), '!=', '')
      .groupBy(['value', 'is_external']);

    const result = await query.execute();

    return {
      result: {
        external: result.filter((r) => r.is_external === 1),
        manual: result.filter((r) => r.is_external === 0),
      },
    };
  },

  async licenseOptions(
    props: FilterContext & { relationship: keyof AttributionCounts },
  ): Promise<{ result: Array<LicenseOption> }> {
    let query = getDb().selectFrom(
      (await filteredAttributions(props))
        .select(['license_name', 'canonical_license_name'])
        .as('filtered'),
    );
    if (props.relationship === 'sameOrDescendant') {
      query = query.where('relationship', 'in', ['same', 'descendant']);
    } else if (props.relationship !== 'all') {
      query = query.where('relationship', '=', props.relationship);
    }
    const licenses = await query
      .clearSelect()
      .select((eb) => [
        eb.fn<string>('trim', ['license_name']).as('name'),
        'canonical_license_name as canonical_name',
      ])
      .distinct()
      .execute();
    return { result: normalizeLicenseOptions(licenses) };
  },

  async filterProperties(
    props: FilterContext,
  ): Promise<{ result: AttributionCounts }> {
    const query = (await filteredAttributions(props))
      .select((eb) => eb.fn.countAll<number>().as('total'))
      .select((eb) =>
        getFilterKeys().map((f) =>
          eb.fn
            .sum<number>(
              eb.case().when(getFilterExpression(f)).then(1).else(0).end(),
            )
            .as(f),
        ),
      )
      .select(
        sql<string>`
          json_group_array(distinct json_object(
            'name', trim(license_name),
            'canonical_name', canonical_license_name
          ))`.as('licenses'),
      )
      .groupBy('relationship');
    const sums = await query.execute();

    const sumsPerRelationship = Object.fromEntries(
      sums.map((s) => [
        s.relationship,
        {
          ...omit(s, 'relationship', 'licenses'),
          licenses: JSON.parse(s.licenses) ?? [],
        },
      ]),
    ) as Record<
      ResourceRelationship,
      FilterPropertiesWithCanonicalLicenseNames
    >;
    const all = mergeFilterProperties(Object.values(sumsPerRelationship));
    const sameOrDescendant = mergeFilterProperties([
      sumsPerRelationship.same,
      sumsPerRelationship.descendant,
    ]);

    const byRelationship = { ...sumsPerRelationship, all, sameOrDescendant };

    const deduplicatedByRelationship: AttributionCounts =
      {} as AttributionCounts;

    for (const relationship of Object.keys(byRelationship) as Array<
      keyof typeof byRelationship
    >) {
      const count = byRelationship[relationship];
      if (count === undefined) {
        continue;
      }
      const deduplicatedLicenses = normalizeLicenseOptions(count.licenses);
      deduplicatedByRelationship[relationship] = {
        ...count,
        licenses: deduplicatedLicenses,
      };
    }

    return { result: deduplicatedByRelationship };
  },

  async resolvedAttributionUuids() {
    const result = await getDb()
      .selectFrom('attribution')
      .select('uuid')
      .where('is_resolved', '=', 1)
      .execute();

    return { result: new Set(result.map((r) => r.uuid)) };
  },

  getNodePathsToExpand,

  /**
   * If prioritizeResourcePath is given, it will always be included in the list
   * except if its level is deeper than `limit`.
   */
  async getResourcePathsAndParentsForAttributions({
    attributionUuids,
    limit,
    prioritizedResourcePath,
  }: {
    attributionUuids: Array<string>;
    limit?: number;
    prioritizedResourcePath?: string;
  }) {
    const results: Array<string> = [];

    if (prioritizedResourcePath) {
      const prioritizedResource = await getResourceOrThrow(
        getDb(),
        prioritizedResourcePath,
      );

      results.push(
        ...(await resourcesToExpand(getDb(), {
          aboveAttributionUuids: attributionUuids,
          aboveResourceId: prioritizedResource.id,
          limit,
        })),
      );
    }

    results.push(
      ...(await resourcesToExpand(getDb(), {
        aboveAttributionUuids: attributionUuids,
        limit,
      })),
    );

    const deduplicatedLimitedResults = new Set<string>();

    for (const r of results) {
      deduplicatedLimitedResults.add(r);
      if (limit && deduplicatedLimitedResults.size === limit) {
        break;
      }
    }

    return { result: Array.from(deduplicatedLimitedResults) };
  },

  async getFrequentLicenseNames() {
    const result = await getDb()
      .selectFrom('frequent_license')
      .select(['short_name as shortName', 'full_name as fullName'])
      .execute();

    return { result };
  },

  async getFrequentLicenseText(props: { licenseName: string }) {
    const result = await getDb()
      .selectFrom('frequent_license')
      .select('license_text')
      .where((eb) =>
        eb.or([
          eb('short_name', '=', props.licenseName),
          eb('full_name', '=', props.licenseName),
        ]),
      )
      .executeTakeFirst();

    return { result: result?.license_text ?? null };
  },

  getAttributionProgressBarData,
  getCriticalityProgressBarData,
  getClassificationProgressBarData,
  getAiProgressBarData,
  getNextAttributionToReviewForAi,
  hasAiAttributions,
  getNextFileToReviewForAttribution,
  getNextFileToReviewForCriticality,
  getNextFileToReviewForClassification,

  async resourceHasIncompleteManualAttributions({
    resourcePath,
  }: {
    resourcePath: string;
  }) {
    const result = await getDb()
      .transaction()
      .execute(async (trx) => {
        const resource = await getResourceOrThrow(trx, resourcePath);
        const attributions = await trx
          .selectFrom('resource_to_attribution')
          .innerJoin('attribution', 'uuid', 'attribution_uuid')
          .select('attribution.uuid')
          .where('resource_id', '=', resource.id)
          .where('attribution.is_external', '=', 0)
          .where((eb) =>
            eb.or([
              getIncompleteCoordinatesExpression(),
              getIncompleteLegalExpression(),
            ]),
          )
          .limit(1)
          .executeTakeFirst();
        return !!attributions;
      });
    return { result };
  },

  async getExternalAttributionSources(): Promise<{
    result: ExternalAttributionSources;
  }> {
    const result = await getDb()
      .selectFrom('external_attribution_source')
      .selectAll()
      .execute();
    return {
      result: Object.fromEntries(
        result.map((r) => [
          r.key,
          {
            name: r.name,
            priority: r.priority,
            isRelevantForPreferred: r.is_relevant_for_preferred === 1,
          },
        ]),
      ),
    };
  },

  async isPreferenceFeatureEnabled(): Promise<{
    result: boolean;
  }> {
    const result = await getDb()
      .selectFrom('external_attribution_source')
      .select('is_relevant_for_preferred')
      .where('is_relevant_for_preferred', '=', 1)
      .executeTakeFirst();
    return { result: !!result };
  },

  async getBaseUrlForSource(props: { sourcePath: string }) {
    const trimmedSourcePath = removeTrailingSlash(props.sourcePath);
    const baseUrlResult = await getDb()
      .withRecursive('link', (eb) =>
        eb
          .selectFrom('resource')
          .select([
            'parent_id',
            'is_attribution_breakpoint',
            'path',
            'base_url',
          ])
          .where('path', '=', trimmedSourcePath)
          .unionAll(
            eb
              .selectFrom('resource as parent')
              .innerJoin('link', 'parent.id', 'link.parent_id')
              .select([
                'parent.parent_id',
                'parent.is_attribution_breakpoint',
                'parent.path',
                'parent.base_url',
              ])
              .where('link.base_url', 'is', null)
              .where('link.is_attribution_breakpoint', '=', 0),
          ),
      )
      .selectFrom('link')
      .select((eb) => ['path', eb.ref('base_url').$notNull().as('base_url')])
      .where('base_url', 'is not', null)
      .executeTakeFirst();

    if (!baseUrlResult) {
      return { result: null };
    }
    const pathToReplaceWith = removeParentFromPath(
      baseUrlResult.path,
      trimmedSourcePath,
    );
    return {
      result: baseUrlResult.base_url.replace('{path}', pathToReplaceWith),
    };
  },

  async getAttributionBreakpoints() {
    const result = await getDb()
      .selectFrom('resource')
      .select('path')
      .where('is_attribution_breakpoint', '=', 1)
      .execute();
    return { result: new Set(result.map((r) => r.path)) };
  },

  async getReadonlyResourcePaths() {
    const result = await getDb()
      .selectFrom('resource')
      .select('path')
      .where('is_readonly', '=', 1)
      .execute();
    return { result: new Set(result.map((r) => r.path)) };
  },

  async getResourceInfoOnAttributions(props: {
    attributionUuids: Array<string>;
  }) {
    if (props.attributionUuids.length === 0) {
      return { result: {} };
    }

    const attributions = await getDb()
      .selectFrom('attribution as a')
      .select(['a.uuid', 'a.is_external'])
      .select((eb) =>
        eb
          .selectFrom('resource_to_attribution as rta')
          .select(eb.fn.countAll<number>().as('count'))
          .whereRef('rta.attribution_uuid', '=', 'a.uuid')
          .as('resource_count'),
      )
      .where('a.uuid', 'in', jsonArraySelection(props.attributionUuids))
      .execute();

    return {
      result: Object.fromEntries(
        attributions.map((attribution) => [
          attribution.uuid,
          {
            resourceCount: attribution.resource_count,
            isManual: attribution.is_external === 0,
          },
        ]),
      ),
    };
  },

  async classifications(): Promise<{ result: RawClassificationsConfig }> {
    const result = await getDb()
      .selectFrom('classification')
      .selectAll()
      .execute();

    return {
      result: Object.fromEntries(
        result.map((r) => [r.classification, r.description]),
      ),
    };
  },

  async metadata(): Promise<{ result: ProjectMetadata }> {
    const result = await getDb().selectFrom('metadata').selectAll().execute();

    return {
      result: Object.fromEntries(
        result.map((r) => [
          r.key,
          r.value_json ? JSON.parse(r.value_json) : undefined,
        ]),
      ) as ProjectMetadata,
    };
  },

  async getAttributionLinkStatus(props: {
    resourcePath: string;
    attributionUuid: string;
  }) {
    const db = getDb();
    const resource = await getResourceOrThrow(db, props.resourcePath);
    const attribution = await db
      .selectFrom('attribution')
      .selectAll()
      .where('uuid', '=', props.attributionUuid)
      .executeTakeFirst();

    const matchingManualAttributionUuid =
      attribution?.is_external === 1
        ? await findMatchingAttributionUuidForLink(
            db,
            packageInfoFromAttributionRow(attribution),
          )
        : undefined;
    const matchedManualUuid = matchingManualAttributionUuid ?? '';

    const linkWouldBeRedundant = await getLinkWouldBeRedundant(
      db,
      resource.id,
      matchedManualUuid,
    );

    const result = await db
      .selectFrom('resource')
      .select((eb) => [
        eb
          .exists(
            eb
              .selectFrom('resource_to_attribution')
              .select('resource_id')
              .where('resource_id', '=', resource.id)
              .where('attribution_uuid', '=', props.attributionUuid),
          )
          .as('on_resource'),
        eb
          .exists(
            eb
              .selectFrom('resource_to_attribution')
              .select('resource_id')
              .where('resource_id', '>', resource.id)
              .where('resource_id', '<=', resource.max_descendant_id)
              .where('attribution_uuid', '=', props.attributionUuid),
          )
          .as('on_descendants'),
        eb
          .exists(
            eb
              .selectFrom('resource_to_attribution')
              .select('resource_id')
              .where('resource_id', '=', resource.id)
              .where('attribution_uuid', '=', matchedManualUuid),
          )
          .as('matching_manual_on_resource'),
        eb
          .exists(
            eb
              .selectFrom('resource_to_attribution')
              .select('resource_id')
              .where('resource_id', '>', resource.id)
              .where('resource_id', '<=', resource.max_descendant_id)
              .where('attribution_uuid', '=', matchedManualUuid),
          )
          .as('matching_manual_on_descendants'),
      ])
      .where('id', '=', resource.id)
      .executeTakeFirstOrThrow();

    return {
      result: {
        onResource: Boolean(result.on_resource),
        onDescendants: Boolean(result.on_descendants),
        matchingManualOnResource: Boolean(result.matching_manual_on_resource),
        matchingManualOnDescendants: Boolean(
          result.matching_manual_on_descendants,
        ),
        linkWouldBeRedundant,
      },
    };
  },
} satisfies Record<string, QueryFunction>;

/**
 * Returns true if linking the matched manual attribution to the resource
 * would be a no-op: the resource has no own manual attributions, is not an
 * attribution breakpoint itself, and its closest attributed ancestor has
 * exactly the matched manual attribution as its only manual attribution
 * (see removeRedundantAttributions).
 */
async function getLinkWouldBeRedundant(
  db: Kysely<DB>,
  resourceId: number,
  matchedManualUuid: string,
): Promise<boolean> {
  if (matchedManualUuid === '') {
    return false;
  }

  const closestAttributedAncestor = await db
    .selectFrom('resource')
    .innerJoin(
      'closest_attributed_ancestors as parent_caa',
      'parent_caa.resource_id',
      'resource.parent_id',
    )
    .select('parent_caa.manual')
    .where('resource.id', '=', resourceId)
    .executeTakeFirst();

  const ancestorId = closestAttributedAncestor?.manual;
  if (ancestorId === null || ancestorId === undefined) {
    return false;
  }

  const redundancy = await db
    .selectFrom('resource')
    .select((eb) => [
      eb('is_attribution_breakpoint', '=', 0).as('not_breakpoint'),
      eb
        .not(
          eb.exists(
            eb
              .selectFrom('resource_to_attribution')
              .select('resource_id')
              .where('resource_id', '=', resourceId)
              .where('attribution_is_external', '=', 0),
          ),
        )
        .as('resource_without_own_manual'),
      eb
        .exists(
          eb
            .selectFrom('resource_to_attribution')
            .select('resource_id')
            .where('resource_id', '=', ancestorId)
            .where('attribution_uuid', '=', matchedManualUuid),
        )
        .as('match_on_ancestor'),
      eb
        .not(
          eb.exists(
            eb
              .selectFrom('resource_to_attribution')
              .select('resource_id')
              .where('resource_id', '=', ancestorId)
              .where('attribution_is_external', '=', 0)
              .where('attribution_uuid', '!=', matchedManualUuid),
          ),
        )
        .as('ancestor_only_matched'),
    ])
    .where('id', '=', resourceId)
    .executeTakeFirstOrThrow();

  return Boolean(
    redundancy.not_breakpoint &&
    redundancy.resource_without_own_manual &&
    redundancy.match_on_ancestor &&
    redundancy.ancestor_only_matched,
  );
}

type Queries = typeof queries;
export type QueryName = keyof Queries;

// Queries have either one parameter P (QueryParams = P) or none (QueryParams = void)
export type QueryParams<C extends QueryName> =
  Parameters<Queries[C]> extends [infer P] ? P : void;
export type QueryReturn<C extends QueryName> = ReturnType<Queries[C]>;
export type QueryResult<C extends QueryName> = Awaited<
  QueryReturn<C>
>['result'];
