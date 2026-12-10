// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import {
  type Expression,
  expressionBuilder,
  type ExpressionBuilder,
  type OperandExpression,
  type SqlBool,
} from 'kysely';

import {
  ATTRIBUTION_FILTER_KEYS,
  type AttributionFilterKey,
  type AttributionValueFilters,
  hasLicenseConditions,
  type LicenseConditions,
  type MissingAttribute,
} from '../../shared/attribution-filters';
import { normalizeLicenseSearch } from '../../shared/text-search';
import {
  getAiReviewFilterExpression,
  isAiGenerated,
} from '../db/attribution-ai';
import type { DB } from '../db/generated/databaseTypes';

const LOW_CONFIDENCE_THRESHOLD = 60;

const TYPES_REQUIRING_NAMESPACE = [
  'bitbucket',
  'composer',
  'deb',
  'github',
  'gitlab',
  'maven',
];

/**
 * Return a kysely expression that is 1 if a column in the table
 * matches the expression, 0 else
 */
function getFilters(): Record<
  AttributionFilterKey,
  OperandExpression<SqlBool>
> {
  const eb = expressionBuilder<DB, 'attribution'>();
  const filters = {
    aiDeferred: getAiReviewFilterExpression(eb, 'deferred'),
    aiGenerated: isAiGenerated(eb),
    aiHumanModified: getAiReviewFilterExpression(eb, 'humanModified'),
    aiReviewed: getAiReviewFilterExpression(eb, 'reviewed'),
    currentlyPreferred: eb('preferred', '=', 1),
    excludedFromNotice: eb('exclude_from_notice', '=', 1),
    firstParty: eb('first_party', '=', 1),
    highConfidence: eb(
      'attribution_confidence',
      '>=',
      LOW_CONFIDENCE_THRESHOLD,
    ),
    lowConfidence: eb(
      'attribution.attribution_confidence',
      '<',
      LOW_CONFIDENCE_THRESHOLD,
    ),
    needsFollowUp: eb('follow_up', '=', 1),
    needsReview: eb('needs_review', '=', 1),
    notExcludedFromNotice: eb('exclude_from_notice', '=', 0),
    preSelected: eb('pre_selected', '=', 1),
    notPreSelected: eb('pre_selected', '=', 0),
    previouslyPreferred: eb('was_preferred', '=', 1),
    thirdParty: eb('first_party', '=', 0),
    modifiedPreferred: eb.and([
      eb('original_attribution_was_preferred', '=', 1),
      eb('was_preferred', '=', 0),
    ]),
  };

  return filters;
}

function getMissingAttributeFilters(): Record<
  MissingAttribute,
  OperandExpression<SqlBool>
> {
  const eb = expressionBuilder<DB, 'attribution'>();
  const isRelevant = eb.and([
    eb('exclude_from_notice', '=', 0),
    eb('first_party', '=', 0),
  ]);

  return {
    url: eb.and([
      isRelevant,
      eb.or([eb('url', 'is', null), eb('url', '=', '')]),
    ]),
    packageName: eb.and([
      isRelevant,
      eb.or([eb('package_name', 'is', null), eb('package_name', '=', '')]),
    ]),
    packageType: eb.and([
      isRelevant,
      eb.or([eb('package_type', 'is', null), eb('package_type', '=', '')]),
    ]),
    packageNamespace: eb.and([
      isRelevant,
      eb('package_type', 'in', TYPES_REQUIRING_NAMESPACE),
      eb.or([
        eb('package_namespace', 'is', null),
        eb('package_namespace', '=', ''),
      ]),
    ]),
    copyright: eb.and([
      isRelevant,
      eb.or([eb('copyright', 'is', null), eb('copyright', '=', '')]),
    ]),
    licenseInformation: eb.and([
      isRelevant,
      eb.or([eb('license_name', 'is', null), eb('license_name', '=', '')]),
      eb.or([eb('license_text', 'is', null), eb('license_text', '=', '')]),
    ]),
  };
}

export function getFilterExpression(
  filter: AttributionFilterKey,
): OperandExpression<SqlBool> {
  return getFilters()[filter];
}

export function getFilterKeys(): ReadonlyArray<AttributionFilterKey> {
  return ATTRIBUTION_FILTER_KEYS;
}

function getMissingAttributeExpression(
  attribute: MissingAttribute,
): OperandExpression<SqlBool> {
  return getMissingAttributeFilters()[attribute];
}

export function getIncompleteCoordinatesExpression(): OperandExpression<SqlBool> {
  const filters = getMissingAttributeFilters();
  const eb = expressionBuilder<DB, 'attribution'>();
  return eb.or([
    filters.url,
    filters.packageName,
    filters.packageType,
    filters.packageNamespace,
  ]);
}

export function getIncompleteLegalExpression(): OperandExpression<SqlBool> {
  const filters = getMissingAttributeFilters();
  const eb = expressionBuilder<DB, 'attribution'>();
  return eb.or([filters.copyright, filters.licenseInformation]);
}

export function getValueFilterExpression(
  filters: AttributionValueFilters,
): OperandExpression<SqlBool> | undefined {
  const eb = expressionBuilder<DB, 'attribution'>();
  const expressions: Array<OperandExpression<SqlBool>> = [];

  if (filters.classification !== undefined) {
    expressions.push(eb('classification', '=', filters.classification));
  }

  if (filters.criticality !== undefined) {
    expressions.push(eb('criticality', '=', filters.criticality));
  }

  const licenseExpression = getLicenseFilterExpression(
    eb,
    eb.ref('canonical_license_name'),
    filters,
  );
  if (licenseExpression) {
    expressions.push(licenseExpression);
  }

  if (filters.incompleteCoordinates) {
    expressions.push(
      filters.incompleteCoordinates === 'any'
        ? getIncompleteCoordinatesExpression()
        : getMissingAttributeExpression(filters.incompleteCoordinates),
    );
  }

  if (filters.incompleteLegal) {
    expressions.push(
      filters.incompleteLegal === 'any'
        ? getIncompleteLegalExpression()
        : getMissingAttributeExpression(filters.incompleteLegal),
    );
  }

  return expressions.length ? eb.and(expressions) : undefined;
}

export function getSearchExpression(
  search: string,
): OperandExpression<SqlBool> {
  const eb = expressionBuilder<DB, 'attribution'>();
  return eb.or(
    (
      [
        'copyright',
        'comment',
        'package_name',
        'package_namespace',
        'package_version',
      ] as const
    ).map((term) => eb(term, 'like', `%${search}%`)),
  );
}

export function getLicenseFilterExpression<TDB, TB extends keyof TDB>(
  eb: ExpressionBuilder<TDB, TB>,
  canonicalName: Expression<string | null>,
  filters: LicenseConditions,
): Expression<SqlBool> | undefined {
  if (!hasLicenseConditions(filters)) {
    return undefined;
  }
  const expressions: Array<Expression<SqlBool>> = [];
  if (filters.licenseIds?.length) {
    expressions.push(eb(canonicalName, 'in', filters.licenseIds));
  }
  for (const search of filters.licenseSearches ?? []) {
    const normalizedSearch = normalizeLicenseSearch(search.trim());
    if (!normalizedSearch) {
      continue;
    }
    expressions.push(
      eb(
        eb.fn<number>('instr', [canonicalName, eb.val(normalizedSearch)]),
        '>',
        0,
      ),
    );
  }
  return eb.or(expressions);
}
