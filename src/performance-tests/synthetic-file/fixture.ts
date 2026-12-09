// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
/* eslint-disable @typescript-eslint/no-magic-numbers */
import {
  AI_REVIEW_SUPPORTED_FIELDS,
  type AiReviewField,
  type AiReviewSupportedField,
  type CommonPackageInfo,
  type RawPackageInfo,
} from '../../shared/shared-types';
import type { SyntheticFileProfile } from './profiles';
import {
  getSyntheticFileName,
  getSyntheticModuleName,
  getSyntheticPackageDirectoryCount,
  getSyntheticPackageLayout,
  getSyntheticPackageName,
  iterateSyntheticResources,
  type SyntheticResource,
} from './resource-tree';

export const SYNTHETIC_LICENSE_NAMES = [
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'GPL-2.0-only',
  'GPL-3.0-only',
  'LGPL-2.1-only',
  'ISC',
  'MPL-2.0',
  'EPL-2.0',
  'CC0-1.0',
  'LicenseRef-Custom',
] as const;
const SYNTHETIC_CLASSIFICATION_NAMES = [
  'Permissive',
  'Notice',
  'Reciprocal',
  'Strong copyleft',
  'Restricted',
] as const;

const SOURCE_NAMES = ['ScanCode', 'ORT', 'ClearlyDefined', 'Manual import'];
const SYNTHETIC_SCENARIO_BLUEPRINT = {
  externalAttributions: {
    expandAndSelectCompanion: 0,
    expandAndSelectSignal: 1,
    signalSearchMatch: 2,
    signalSearchNonMatch: 3,
    rareSignal: 4,
    frequentSignal: 8,
    linkSignal: 6,
    linkedResourcesOpenSignal: 9,
    linkedResourcesSearchSignal: 11,
    linkedResourcesExpansionSignal: 13,
  },
  manualAttributions: {
    default: 0,
    attributionFilterMatch: 1,
    attributionFilterNonMatch: 2,
    report: 3,
    edit: 4,
    expandAndSelect: 5,
  },
  resources: {
    link: 0,
    unreviewed: 1,
    reviewed: 2,
    edit: 3,
    signalSearch: 4,
    report: 5,
    signalSort: 6,
  },
  packages: {
    expandAndSelect: 0,
    resourceSearch: 1,
  },
  expandAndSelectResourceOrdinal: 1,
} as const;
const PERFORMANCE_ATTRIBUTION_FILTER_LICENSE = 'LicenseRef-Performance-Filter';
export const PERFORMANCE_BULK_LICENSE = 'LicenseRef-Performance-Bulk';
const EXTRA_EARLY_LINK_COUNT = 50;
const SYNTHETIC_AI_DETAILS = [
  (packageIndex: number, field: string, value: string) =>
    `### Registry check\n\n- Candidate: **${value}**\n- Field: **${field}**\n\n[Package registry](https://example.com/packages/${packageIndex})`,
  (packageIndex: number, field: string, value: string) =>
    `Compared the **${field}** value with the package metadata. The registry reports **${value}**; retain it pending a maintainer review.\n\n> Source: [registry record](https://example.com/records/${packageIndex}/${field})`,
  (packageIndex: number, field: string) =>
    `### Evidence collected\n\n1. Checked the package manifest.\n2. Searched the release notes for ${field}.\n3. No authoritative value was confirmed.\n\nSee [release ${packageIndex}](https://example.com/releases/${packageIndex}) and [maintainer notes](https://example.com/notes/${packageIndex}).`,
  (packageIndex: number, field: string, value: string) =>
    `The source lists **${value}**, but its scope is unclear for this release.\n\n- Review the upstream manifest\n- Confirm with the package maintainer\n\n[Source page](https://example.com/source/${packageIndex}/${field})`,
] as const;

function getSyntheticAiDetails(
  index: number,
  fieldIndex: number,
  key: string,
  value: string,
): string {
  const template =
    SYNTHETIC_AI_DETAILS[(index + fieldIndex) % SYNTHETIC_AI_DETAILS.length];
  return template(index, key, value);
}

function getSyntheticAiReason(index: number, key: string): string {
  const reasons = [
    `Verify ${key} against the upstream package manifest.`,
    `The available ${key} evidence needs maintainer confirmation.`,
    `Review the ${key} value for release ${index}.`,
    `Source records disagree about ${key}; resolve before approval.`,
  ];
  return reasons[(index + key.length) % reasons.length];
}

function addSyntheticAiMetadata(
  info: RawPackageInfo,
  index: number,
  isHighFanout: boolean,
): void {
  const fieldKeys = AI_REVIEW_SUPPORTED_FIELDS.filter(
    (key) => typeof info[key] === 'string',
  );
  const fields: NonNullable<
    NonNullable<RawPackageInfo['aiAttributes']>['fields']
  > = {};
  fields.firstParty = {
    value: Boolean(info.firstParty),
    reason: getSyntheticAiReason(index, 'firstParty'),
    details: getSyntheticAiDetails(
      index,
      0,
      'firstParty',
      String(Boolean(info.firstParty)),
    ),
  };
  // Defer roughly one fifth of AI attributions, rather than a field in every one.
  const isDeferred = isHighFanout || index % 5 === 0;
  function addField<K extends AiReviewSupportedField>(
    key: K,
    fieldIndex: number,
  ) {
    const omitOriginal = !isHighFanout && key === 'url' && index % 5 <= 1;
    if (omitOriginal) {
      info.url = '';
    }
    const content: Pick<CommonPackageInfo, AiReviewSupportedField> = info;
    const storedValue = content[key];
    const variant = (index + fieldIndex) % 5;
    const field: AiReviewField<K> & Record<string, unknown> = {
      ...(omitOriginal || storedValue === undefined
        ? {}
        : { value: storedValue }),
      ...(variant === 0 ? { deferred: false } : {}),
      ...(isDeferred && (variant === 1 || variant === 2 || omitOriginal)
        ? { deferred: true }
        : {}),
      // Most AI fields have explanations, including non-deferred fields.
      ...(variant !== 4
        ? {
            reason: getSyntheticAiReason(index, key),
            details: getSyntheticAiDetails(
              index,
              fieldIndex,
              key,
              String(storedValue ?? ''),
            ),
          }
        : {}),
    };
    fields[key] = field;
  }
  for (const [fieldIndex, key] of fieldKeys.entries()) {
    addField(key, fieldIndex);
  }

  // Keep the high-fanout attribution on the deferred path for performance scenarios.
  if (isHighFanout) {
    for (const key of ['licenseName', 'copyright'] as const) {
      fields[key] = {
        value: info[key],
        deferred: true,
        reason: getSyntheticAiReason(index, key),
        details: getSyntheticAiDetails(index, 0, key, info[key] ?? ''),
      };
    }
  }

  info.aiAttributes = { humanModified: false, fields };
  const modifiedField = info.firstParty ? 'packageVersion' : 'licenseName';
  const originalValue = info[modifiedField];
  if (!isHighFanout && index % 5 === 4 && originalValue) {
    fields[modifiedField] = { ...fields[modifiedField], value: originalValue };
    info[modifiedField] = `${originalValue}-human-edited`;
    info.aiAttributes.humanModified = true;
  }
}

function getOriginLinkOffset(
  profile: SyntheticFileProfile,
  kind: SyntheticAttributionKind,
  index: number,
): number | undefined {
  const linkedCount = profile.originLinkedManualAttributionCount;
  const endExclusive =
    kind === 'external'
      ? profile.externalAttributionCount - profile.denseSignalCount
      : profile.manualAttributionCount - 1;
  const start = endExclusive - linkedCount;

  return index >= start && index < endExclusive ? index - start : undefined;
}

function getOriginLinkId(profile: SyntheticFileProfile, offset: number) {
  return `synthetic-origin-${profile.seed}-${offset}`;
}

export type SyntheticAttributionKind = 'external' | 'manual';

export interface SyntheticAttributionRecord {
  readonly id: string;
  readonly index: number;
  readonly packageInfo: RawPackageInfo;
}

export interface SyntheticResourceAnchor {
  readonly resourcePath: string;
  readonly resourceName: string;
  readonly resourceNames: readonly [string, string, string];
}

interface ExpandAndSelectAnchors {
  readonly targetResourceName: string;
  readonly targetResourcePath: string;
  readonly childResourceName: string;
  readonly childResourcePath: string;
  readonly firstFileResourceName: string;
  readonly firstFileResourcePath: string;
}

interface ExpandAndSelectScenario {
  readonly anchors: ExpandAndSelectAnchors;
  readonly resourceOrdinal: number;
  readonly linkedAttributions: {
    readonly external: readonly [
      SyntheticAttributionRecord,
      SyntheticAttributionRecord,
    ];
    readonly manual: readonly [SyntheticAttributionRecord];
  };
  readonly expected: {
    readonly attribution: SyntheticAttributionRecord;
    readonly signal: SyntheticAttributionRecord;
  };
}

interface ResourceSearchAnchors {
  readonly targetResourceName: string;
  readonly targetResourcePath: string;
  readonly uniqueSearchPath: string;
}

interface ResourceSearchScenario {
  readonly anchors: ResourceSearchAnchors;
}

interface ResourceFilterScenario {
  readonly unreviewedResource: SyntheticResourceAnchor;
  readonly reviewedResource: SyntheticResourceAnchor;
}

interface AttributionFilterScenario {
  readonly resource: SyntheticResourceAnchor;
  readonly licenseName: string;
  readonly matchingAttribution: SyntheticAttributionRecord;
  readonly nonMatchingAttribution: SyntheticAttributionRecord;
}

interface SignalSearchScenario {
  readonly resource: SyntheticResourceAnchor;
  readonly matchingSignal: SyntheticAttributionRecord;
  readonly nonMatchingSignal: SyntheticAttributionRecord;
}

interface SignalSortScenario {
  readonly resource: SyntheticResourceAnchor;
  readonly frequentSignal: SyntheticAttributionRecord;
  readonly rareSignal: SyntheticAttributionRecord;
}

interface ProjectStatisticsScenario {
  readonly classification: string;
  readonly criticality: 'Highly Critical Signals' | 'Medium Critical Signals';
}

interface MutationScenario {
  readonly resource: SyntheticResourceAnchor;
  readonly attribution: SyntheticAttributionRecord;
}

interface ReplaceScenario {
  readonly resource: SyntheticResourceAnchor;
  readonly source: SyntheticAttributionRecord;
  readonly replacement: SyntheticAttributionRecord;
}

interface DenseSignalScenario {
  readonly resource: SyntheticResourceAnchor;
  readonly signals: readonly SyntheticAttributionRecord[];
  readonly bulkSignals: readonly SyntheticAttributionRecord[];
  readonly frequentSignal: SyntheticAttributionRecord;
  readonly rareSignal: SyntheticAttributionRecord;
  readonly searchSignal: SyntheticAttributionRecord;
  readonly licenseName: string;
}

interface HighFanoutScenario {
  readonly external: SyntheticAttributionRecord;
  readonly linkedResourceTargets: {
    readonly open: {
      readonly signal: SyntheticAttributionRecord;
      readonly resource: SyntheticResourceAnchor;
    };
    readonly search: {
      readonly signal: SyntheticAttributionRecord;
      readonly resource: SyntheticResourceAnchor;
    };
    readonly expansion: {
      readonly signal: SyntheticAttributionRecord;
      readonly resource: SyntheticResourceAnchor;
    };
  };
  readonly manual: SyntheticAttributionRecord;
  readonly resource: SyntheticResourceAnchor;
  readonly writableResource: SyntheticResourceAnchor;
  readonly readonlyResource: SyntheticResourceAnchor;
}

interface SplitScenario {
  readonly firstPartition: readonly string[];
  readonly secondPartition: readonly string[];
  readonly sourceResource: SyntheticResourceAnchor;
  readonly firstPartitionResource: SyntheticResourceAnchor;
  readonly secondPartitionResource: SyntheticResourceAnchor;
  readonly mixedWritableResource: SyntheticResourceAnchor;
  readonly mixedReadonlyResource: SyntheticResourceAnchor;
}

type SyntheticLinkOverrides = ReadonlyMap<
  string,
  Readonly<Partial<Record<SyntheticAttributionKind, readonly string[]>>>
>;

type SyntheticLinks = Partial<
  Record<SyntheticAttributionKind, readonly string[]>
>;

export interface Fixture {
  readonly profile: SyntheticFileProfile;
  readonly linkOverrides: SyntheticLinkOverrides;
  readonly scenarios: {
    readonly expandAndSelect: ExpandAndSelectScenario;
    readonly resourceSearch: ResourceSearchScenario;
    readonly resourceFilter: ResourceFilterScenario;
    readonly attributionFilter: AttributionFilterScenario;
    readonly signalSearch: SignalSearchScenario;
    readonly signalSort: SignalSortScenario;
    readonly projectStatistics: ProjectStatisticsScenario;
    readonly report: { readonly attribution: SyntheticAttributionRecord };
    readonly link: MutationScenario;
    readonly edit: MutationScenario;
    readonly denseSignals: DenseSignalScenario;
    readonly highFanout: HighFanoutScenario;
    readonly replace: ReplaceScenario;
    readonly split: SplitScenario;
  };
}

function syntheticHash(seed: number, value: number): number {
  let result = (seed ^ value) >>> 0;
  result = Math.imul(result ^ (result >>> 16), 2246822507);
  result = Math.imul(result ^ (result >>> 13), 3266489909);
  return (result ^ (result >>> 16)) >>> 0;
}

export function getSyntheticAttributionId(
  kind: SyntheticAttributionKind,
  index: number,
): string {
  const hex = index.toString(16).padStart(12, '0');
  return `${kind === 'external' ? 'e' : 'm'}0000000-0000-4000-8000-${hex}`;
}

function getSyntheticFileAnchor(
  packageIndex: number,
  index: number,
): SyntheticResourceAnchor {
  const layout = getSyntheticPackageLayout(packageIndex);
  const moduleName = getSyntheticModuleName(index);
  const resourceName = getSyntheticFileName(index);
  return {
    resourcePath: `${layout.packageResourcePath}/${moduleName}/${resourceName}`,
    resourceName,
    resourceNames: [layout.packageResourceName, moduleName, resourceName],
  };
}

function getSyntheticPackageFileAnchor(
  profile: SyntheticFileProfile,
  packageIndex: number,
  moduleIndex = 0,
): SyntheticResourceAnchor {
  let fileIndex = 0;
  for (let index = 0; index < packageIndex; index += 1) {
    fileIndex += getSyntheticPackageDirectoryCount(profile, index);
  }
  fileIndex += moduleIndex;
  const layout = getSyntheticPackageLayout(packageIndex);
  const moduleName = getSyntheticModuleName(moduleIndex);
  const resourceName = getSyntheticFileName(fileIndex);
  return {
    resourcePath: `${layout.packageResourcePath}/${moduleName}/${resourceName}`,
    resourceName,
    resourceNames: [layout.packageResourceName, moduleName, resourceName],
  };
}

function getDenseSignalResourceAnchor(
  profile: SyntheticFileProfile,
  reservedPaths: ReadonlySet<string>,
): SyntheticResourceAnchor {
  const packagePath = `${getSyntheticPackageLayout(0).packageResourcePath}/`;
  for (const resource of iterateSyntheticResources(profile)) {
    if (
      resource.ordinal >= EXTRA_EARLY_LINK_COUNT &&
      !resource.isDirectory &&
      resource.path.startsWith(packagePath) &&
      !reservedPaths.has(resource.path)
    ) {
      const pathSegments = resource.path.slice(1).split('/') as [
        string,
        string,
        string,
      ];
      return {
        resourcePath: resource.path,
        resourceName: pathSegments[2],
        resourceNames: pathSegments,
      };
    }
  }
  throw new Error('Unable to find a dense signal resource anchor');
}

function getSyntheticPackageInfo(
  profile: SyntheticFileProfile,
  index: number,
  kind: SyntheticAttributionKind,
): RawPackageInfo {
  const external = kind === 'external';
  const denseSignalStart =
    profile.externalAttributionCount - profile.denseSignalCount;
  const isDenseSignal =
    external &&
    index >= denseSignalStart &&
    index < denseSignalStart + profile.denseSignalCount;
  const isBulkSignal =
    isDenseSignal &&
    index > denseSignalStart &&
    index <= denseSignalStart + profile.bulkSignalCount;
  const isHighFanout =
    index ===
    (external
      ? profile.externalAttributionCount - profile.denseSignalCount
      : profile.manualAttributionCount - 1);
  // Reserve one AI attribution for the high-fanout scenario.
  const isAi =
    !external &&
    profile.aiManualAttributionCount > 0 &&
    (isHighFanout || index < profile.aiManualAttributionCount - 1);
  const uniquePerformanceAttribution =
    !external &&
    index ===
      SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.attributionFilterMatch;
  const performanceSignalIndices = Object.values(
    SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions,
  ).filter(
    (attributionIndex) =>
      attributionIndex !==
      SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
        .expandAndSelectCompanion,
  );
  const uniquePerformanceSignal =
    external &&
    (performanceSignalIndices.some(
      (attributionIndex) => attributionIndex === index,
    ) ||
      isDenseSignal ||
      isHighFanout);
  const identityIndex =
    external && !uniquePerformanceSignal && index < 100
      ? index - (index % 2)
      : index;
  const licenseName = isBulkSignal
    ? PERFORMANCE_BULK_LICENSE
    : uniquePerformanceAttribution
      ? PERFORMANCE_ATTRIBUTION_FILTER_LICENSE
      : SYNTHETIC_LICENSE_NAMES[identityIndex % SYNTHETIC_LICENSE_NAMES.length];
  const info: RawPackageInfo = {
    packageName: isHighFanout
      ? `performance-high-fanout-${kind}`
      : isDenseSignal
        ? `performance-dense-signal-${(index - denseSignalStart)
            .toString()
            .padStart(5, '0')}`
        : uniquePerformanceAttribution
          ? 'performance-unique-attribution'
          : uniquePerformanceSignal
            ? `performance-${
                index ===
                SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
                  .expandAndSelectSignal
                  ? 'unique-signal'
                  : `signal-${index}`
              }`
            : `package-${(identityIndex % 500).toString().padStart(3, '0')}`,
    packageVersion: `1.${identityIndex % 100}.0`,
    packageNamespace: `synthetic-${identityIndex % 20}`,
    packageType: ['npm', 'maven', 'pypi', 'cargo'][identityIndex % 4],
    licenseName,
    url: uniquePerformanceSignal
      ? `https://example.com/performance-signal-${index}`
      : `https://example.com/packages/${identityIndex}`,
    copyright: `Copyright (c) Synthetic package ${identityIndex}`,
    attributionConfidence: 20 + (identityIndex % 61),
    classification: identityIndex % 5,
    criticality:
      identityIndex % 17 === 0
        ? 'high'
        : identityIndex % 5 === 0
          ? 'medium'
          : undefined,
    firstParty: identityIndex % 19 === 0,
    excludeFromNotice: identityIndex % 23 === 0,
    followUp: identityIndex % 29 === 0 ? 'FOLLOW_UP' : undefined,
    preferred: identityIndex % 31 === 0,
    wasPreferred: identityIndex % 37 === 0,
    comment:
      identityIndex % 11 === 0
        ? `Synthetic comment ${identityIndex}`
        : undefined,
    source: external
      ? {
          name: SOURCE_NAMES[
            isDenseSignal ? 0 : identityIndex % SOURCE_NAMES.length
          ],
          documentConfidence: 50 + (identityIndex % 51),
        }
      : undefined,
  };

  if (isAi) {
    addSyntheticAiMetadata(info, index, isHighFanout);
  }

  if (external) {
    const originIds = [`origin-${profile.seed}-${identityIndex % 1000}`];
    const originLinkOffset = getOriginLinkOffset(profile, kind, index);
    if (originLinkOffset !== undefined) {
      originIds.push(getOriginLinkId(profile, originLinkOffset));
    }
    info.originIds = originIds;
    info.preSelected = index % 20 === 0;
  } else {
    const originLinkOffset = getOriginLinkOffset(profile, kind, index);
    if (originLinkOffset !== undefined) {
      info.originIds = [getOriginLinkId(profile, originLinkOffset)];
    }
    info.needsReview = index % 10 === 0;
    info.preSelected = index === profile.aiManualAttributionCount - 1;
  }

  return info;
}

export function getSyntheticAttributionRecord(
  profile: SyntheticFileProfile,
  kind: SyntheticAttributionKind,
  index: number,
): SyntheticAttributionRecord {
  return {
    id: getSyntheticAttributionId(kind, index),
    index,
    packageInfo: getSyntheticPackageInfo(profile, index, kind),
  };
}

export function createSyntheticFileModel(
  profile: SyntheticFileProfile,
): Fixture {
  if (
    profile.externalAttributionCount <=
      Math.max(
        ...Object.values(SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions),
      ) ||
    profile.manualAttributionCount <=
      Math.max(
        ...Object.values(SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions),
      )
  ) {
    throw new Error(
      `Profile ${profile.name} cannot satisfy the synthetic scenarios`,
    );
  }

  const external = [
    getSyntheticAttributionRecord(
      profile,
      'external',
      SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
        .expandAndSelectCompanion,
    ),
    getSyntheticAttributionRecord(
      profile,
      'external',
      SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.expandAndSelectSignal,
    ),
  ] as const;
  const manual = [
    getSyntheticAttributionRecord(
      profile,
      'manual',
      SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.expandAndSelect,
    ),
  ] as const;
  const defaultManual = getSyntheticAttributionRecord(
    profile,
    'manual',
    SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.default,
  );
  const attributionFilterMatch = getSyntheticAttributionRecord(
    profile,
    'manual',
    SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.attributionFilterMatch,
  );
  const attributionFilterNonMatch = getSyntheticAttributionRecord(
    profile,
    'manual',
    SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.attributionFilterNonMatch,
  );
  const signalSearchMatch = getSyntheticAttributionRecord(
    profile,
    'external',
    SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.signalSearchMatch,
  );
  const signalSearchNonMatch = getSyntheticAttributionRecord(
    profile,
    'external',
    SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.signalSearchNonMatch,
  );
  const frequentSignal = getSyntheticAttributionRecord(
    profile,
    'external',
    SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.frequentSignal,
  );
  const rareSignal = getSyntheticAttributionRecord(
    profile,
    'external',
    SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.rareSignal,
  );
  const reportAttribution = getSyntheticAttributionRecord(
    profile,
    'manual',
    SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.report,
  );
  const linkAttribution = getSyntheticAttributionRecord(
    profile,
    'external',
    SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.linkSignal,
  );
  const editAttribution = getSyntheticAttributionRecord(
    profile,
    'manual',
    SYNTHETIC_SCENARIO_BLUEPRINT.manualAttributions.edit,
  );
  const expandAndSelectLayout = getSyntheticPackageLayout(
    SYNTHETIC_SCENARIO_BLUEPRINT.packages.expandAndSelect,
  );
  const resourceSearchLayout = getSyntheticPackageLayout(
    SYNTHETIC_SCENARIO_BLUEPRINT.packages.resourceSearch,
  );
  const packageZeroDirectoryCount = getSyntheticPackageDirectoryCount(
    profile,
    SYNTHETIC_SCENARIO_BLUEPRINT.packages.expandAndSelect,
  );
  const resourceSearchFilePath = `${resourceSearchLayout.firstModuleResourcePath}/${getSyntheticFileName(packageZeroDirectoryCount)}`;
  const linkOverrides = new Map<string, SyntheticLinks>();
  const registerLinkedAnchor = (
    index: number,
    links: SyntheticLinks,
  ): SyntheticResourceAnchor => {
    const anchor = getSyntheticFileAnchor(
      SYNTHETIC_SCENARIO_BLUEPRINT.packages.expandAndSelect,
      index,
    );
    linkOverrides.set(anchor.resourcePath, links);
    return anchor;
  };
  const linkResource = registerLinkedAnchor(
    SYNTHETIC_SCENARIO_BLUEPRINT.resources.link,
    {
      external: [linkAttribution.id, signalSearchNonMatch.id],
    },
  );
  const unreviewedResource = registerLinkedAnchor(
    SYNTHETIC_SCENARIO_BLUEPRINT.resources.unreviewed,
    {
      external: [signalSearchNonMatch.id, frequentSignal.id],
      manual: [defaultManual.id],
    },
  );
  const reviewedResource = registerLinkedAnchor(
    SYNTHETIC_SCENARIO_BLUEPRINT.resources.reviewed,
    {
      manual: [attributionFilterMatch.id, attributionFilterNonMatch.id],
    },
  );
  const editResource = registerLinkedAnchor(
    SYNTHETIC_SCENARIO_BLUEPRINT.resources.edit,
    {
      manual: [editAttribution.id],
    },
  );
  const signalSearchResource = registerLinkedAnchor(
    SYNTHETIC_SCENARIO_BLUEPRINT.resources.signalSearch,
    {
      external: [signalSearchMatch.id, signalSearchNonMatch.id],
      manual: [],
    },
  );
  registerLinkedAnchor(SYNTHETIC_SCENARIO_BLUEPRINT.resources.report, {
    manual: [reportAttribution.id],
  });
  const signalSortResource = registerLinkedAnchor(
    SYNTHETIC_SCENARIO_BLUEPRINT.resources.signalSort,
    {
      external: [rareSignal.id, frequentSignal.id],
    },
  );
  linkOverrides.set(expandAndSelectLayout.packageResourcePath, {
    external: external.map(({ id }) => id),
    manual: manual.map(({ id }) => id),
  });

  const denseSignalStart =
    profile.externalAttributionCount - profile.denseSignalCount;
  const denseSignals = Array.from(
    { length: profile.denseSignalCount },
    (_, offset) =>
      getSyntheticAttributionRecord(
        profile,
        'external',
        denseSignalStart + offset,
      ),
  );
  const denseResource = getDenseSignalResourceAnchor(
    profile,
    new Set(linkOverrides.keys()),
  );
  linkOverrides.set(denseResource.resourcePath, {
    external: denseSignals.map(({ id }) => id),
  });

  const highFanoutExternal = getSyntheticAttributionRecord(
    profile,
    'external',
    profile.externalAttributionCount - profile.denseSignalCount,
  );
  const highFanoutManual = getSyntheticAttributionRecord(
    profile,
    'manual',
    profile.manualAttributionCount - 1,
  );
  const replaceSourceRecord = getSyntheticAttributionRecord(
    profile,
    'manual',
    profile.manualAttributionCount,
  );
  const replaceSource: SyntheticAttributionRecord = {
    ...replaceSourceRecord,
    packageInfo: {
      ...replaceSourceRecord.packageInfo,
      packageName: 'performance-replacement-source',
      packageVersion: '1.0.0',
      preSelected: false,
      needsReview: false,
    },
  };
  const linkedResourceSignals = {
    open: getSyntheticAttributionRecord(
      profile,
      'external',
      SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
        .linkedResourcesOpenSignal,
    ),
    search: getSyntheticAttributionRecord(
      profile,
      'external',
      SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
        .linkedResourcesSearchSignal,
    ),
    expansion: getSyntheticAttributionRecord(
      profile,
      'external',
      SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
        .linkedResourcesExpansionSignal,
    ),
  };
  const splitDirectoryCount = profile.splitDirectoryCountPerPartition;
  const firstPartition = Array.from(
    { length: splitDirectoryCount },
    (_, index) => `/${getSyntheticPackageName(index + 1)}`,
  );
  const secondPartition = Array.from(
    { length: splitDirectoryCount },
    (_, index) =>
      `/${getSyntheticPackageName(index + splitDirectoryCount + 1)}`,
  );
  const sourcePackageIndex = 0;
  const highFanoutWritableResource = getSyntheticPackageFileAnchor(
    profile,
    sourcePackageIndex,
    0,
  );
  const highFanoutReadonlyResource = getSyntheticPackageFileAnchor(profile, 1);
  const targetOrdinals = [1, 2, 3].map(
    (offset) => offset * profile.highFanoutLinkCount,
  );
  const targetResources: Array<SyntheticResource> = [];
  for (const resource of iterateSyntheticResources(profile)) {
    if (
      !resource.isDirectory &&
      targetResources.length < targetOrdinals.length &&
      resource.ordinal >= targetOrdinals[targetResources.length]
    ) {
      targetResources.push(resource);
    }
    if (targetResources.length === targetOrdinals.length) {
      break;
    }
  }
  if (targetResources.length !== targetOrdinals.length) {
    throw new Error('Unable to find all linked-resource target anchors.');
  }
  const linkedResourceTargets = {
    open: targetResources[0],
    search: targetResources[1],
    expansion: targetResources[2],
  };
  const makeLinkedTarget = (
    targetResource: SyntheticResource,
    signal: SyntheticAttributionRecord,
  ) => {
    const pathSegments = targetResource.path.slice(1).split('/') as [
      string,
      string,
      string,
    ];
    const resource: SyntheticResourceAnchor = {
      resourcePath: targetResource.path,
      resourceName: pathSegments[2],
      resourceNames: pathSegments,
    };
    linkOverrides.set(resource.resourcePath, {
      external: [signal.id],
      manual: [highFanoutManual.id],
    });
    return { signal, resource };
  };
  const namedLinkedResourceTargets = {
    open: makeLinkedTarget(
      linkedResourceTargets.open,
      linkedResourceSignals.open,
    ),
    search: makeLinkedTarget(
      linkedResourceTargets.search,
      linkedResourceSignals.search,
    ),
    expansion: makeLinkedTarget(
      linkedResourceTargets.expansion,
      linkedResourceSignals.expansion,
    ),
  };
  linkOverrides.set(highFanoutWritableResource.resourcePath, {
    ...linkOverrides.get(highFanoutWritableResource.resourcePath),
    manual: [highFanoutManual.id],
  });
  linkOverrides.set(highFanoutReadonlyResource.resourcePath, {
    external: [highFanoutExternal.id],
    manual: [highFanoutManual.id],
  });
  const firstPartitionResource = getSyntheticPackageFileAnchor(profile, 1);
  const secondPartitionResource = getSyntheticPackageFileAnchor(
    profile,
    splitDirectoryCount + 1,
    0,
  );
  const sourceResource = getSyntheticPackageFileAnchor(
    profile,
    sourcePackageIndex,
  );
  const bulkSignals = denseSignals.slice(1, profile.bulkSignalCount + 1);

  const scenarios = {
    expandAndSelect: {
      anchors: {
        targetResourceName: expandAndSelectLayout.packageResourceName,
        targetResourcePath: expandAndSelectLayout.packageResourcePath,
        childResourceName: expandAndSelectLayout.firstModuleResourceName,
        childResourcePath: expandAndSelectLayout.firstModuleResourcePath,
        firstFileResourceName: expandAndSelectLayout.firstFileResourceName,
        firstFileResourcePath: expandAndSelectLayout.firstFileResourcePath,
      },
      resourceOrdinal:
        SYNTHETIC_SCENARIO_BLUEPRINT.expandAndSelectResourceOrdinal,
      linkedAttributions: { external, manual },
      expected: { attribution: manual[0], signal: external[1] },
    },
    resourceSearch: {
      anchors: {
        targetResourceName: resourceSearchLayout.packageResourceName,
        targetResourcePath: resourceSearchLayout.packageResourcePath,
        uniqueSearchPath: resourceSearchFilePath,
      },
    },
    resourceFilter: {
      unreviewedResource,
      reviewedResource,
    },
    attributionFilter: {
      resource: reviewedResource,
      licenseName: attributionFilterMatch.packageInfo.licenseName!,
      matchingAttribution: attributionFilterMatch,
      nonMatchingAttribution: attributionFilterNonMatch,
    },
    signalSearch: {
      resource: signalSearchResource,
      matchingSignal: signalSearchMatch,
      nonMatchingSignal: signalSearchNonMatch,
    },
    signalSort: {
      resource: signalSortResource,
      frequentSignal,
      rareSignal,
    },
    projectStatistics: {
      classification:
        SYNTHETIC_CLASSIFICATION_NAMES[
          frequentSignal.packageInfo.classification!
        ],
      criticality: 'Highly Critical Signals' as const,
    },
    report: {
      attribution: reportAttribution,
    },
    link: {
      resource: linkResource,
      attribution: linkAttribution,
    },
    edit: {
      resource: editResource,
      attribution: editAttribution,
    },
    denseSignals: {
      resource: denseResource,
      signals: denseSignals,
      bulkSignals,
      frequentSignal: highFanoutExternal,
      rareSignal: denseSignals.at(-1)!,
      searchSignal: denseSignals.at(-1)!,
      licenseName: PERFORMANCE_BULK_LICENSE,
    },
    highFanout: {
      external: highFanoutExternal,
      linkedResourceTargets: namedLinkedResourceTargets,
      manual: highFanoutManual,
      resource: highFanoutReadonlyResource,
      writableResource: highFanoutWritableResource,
      readonlyResource: highFanoutReadonlyResource,
    },
    replace: {
      resource: highFanoutWritableResource,
      source: replaceSource,
      replacement: defaultManual,
    },
    split: {
      firstPartition,
      secondPartition,
      sourceResource,
      firstPartitionResource,
      secondPartitionResource,
      mixedWritableResource: highFanoutWritableResource,
      mixedReadonlyResource: highFanoutReadonlyResource,
    },
  };

  return {
    profile,
    linkOverrides,
    scenarios,
  };
}

const FREQUENT_SIGNAL_LINK_COUNT = 1000;
const DEFAULT_SIGNAL_END = 10000;
const HIGH_FANOUT_START = 0;
const HIGH_FANOUT_RANGE_COUNT = 4;
const LINKED_RESOURCE_SIGNAL_INDICES = [
  SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.linkedResourcesOpenSignal,
  SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.linkedResourcesSearchSignal,
  SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions
    .linkedResourcesExpansionSignal,
];
const SORTING_SIGNAL_INDICES: number[] = [
  SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.rareSignal,
  SYNTHETIC_SCENARIO_BLUEPRINT.externalAttributions.frequentSignal,
];

export function getSyntheticLinksForResource(
  ordinal: number,
  resourcePath: string,
  profile: SyntheticFileProfile,
  model: Fixture,
  kind: SyntheticAttributionKind,
): Array<string> {
  const linkOverride = model.linkOverrides.get(resourcePath);
  const override = linkOverride?.[kind];
  const links =
    override === undefined
      ? generateSyntheticLinks(ordinal, profile, model, kind)
      : [...override];
  const includeReplaceSource =
    kind === 'manual' &&
    ordinal < profile.highFanoutLinkCount &&
    (linkOverride === undefined ||
      resourcePath === model.scenarios.replace.resource.resourcePath);
  if (includeReplaceSource) {
    links.push(model.scenarios.replace.source.id);
  }
  return links;
}

function generateSyntheticLinks(
  ordinal: number,
  profile: SyntheticFileProfile,
  model: Fixture,
  kind: SyntheticAttributionKind,
): Array<string> {
  const links: Array<string> = [];
  if (
    kind === 'external' &&
    ordinal <
      profile.externalLinkCount -
        EXTRA_EARLY_LINK_COUNT -
        profile.denseSignalCount +
        1
  ) {
    const fanoutSignalOffset = Math.floor(
      (ordinal - HIGH_FANOUT_START) / profile.highFanoutLinkCount,
    );
    const highFanoutEnd =
      HIGH_FANOUT_START + profile.highFanoutLinkCount * HIGH_FANOUT_RANGE_COUNT;
    const frequentSignalEnd = highFanoutEnd + FREQUENT_SIGNAL_LINK_COUNT;
    const externalIndex =
      ordinal >= HIGH_FANOUT_START && ordinal < highFanoutEnd
        ? fanoutSignalOffset === 0
          ? profile.externalAttributionCount - profile.denseSignalCount
          : LINKED_RESOURCE_SIGNAL_INDICES[fanoutSignalOffset - 1]
        : ordinal >= highFanoutEnd && ordinal < frequentSignalEnd
          ? model.scenarios.signalSort.frequentSignal.index
          : ordinal < DEFAULT_SIGNAL_END
            ? 0
            : (() => {
                const hashIndex =
                  syntheticHash(profile.seed, ordinal) %
                  profile.externalAttributionCount;
                const matchesReservedSignal =
                  hashIndex ===
                    profile.externalAttributionCount -
                      profile.denseSignalCount ||
                  SORTING_SIGNAL_INDICES.includes(hashIndex) ||
                  Object.values(
                    model.scenarios.highFanout.linkedResourceTargets,
                  ).some(({ signal }) => signal.index === hashIndex);
                return matchesReservedSignal ? 0 : hashIndex;
              })();
    links.push(getSyntheticAttributionId('external', externalIndex));
    if (ordinal < EXTRA_EARLY_LINK_COUNT) {
      links.push(getSyntheticAttributionId('external', externalIndex + 1));
    }
  }
  if (kind === 'manual' && ordinal < profile.manualLinkCount) {
    links.push(
      getSyntheticAttributionId(
        'manual',
        ordinal < profile.highFanoutLinkCount
          ? profile.manualAttributionCount - 1
          : syntheticHash(profile.seed + 1, ordinal) %
              (profile.manualAttributionCount - 1),
      ),
    );
  }
  return links;
}

export function getSyntheticAttributionLinkCounts(
  profile: SyntheticFileProfile,
  model: Fixture,
  kind: SyntheticAttributionKind,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const resource of iterateSyntheticResources(profile)) {
    for (const attributionId of getSyntheticLinksForResource(
      resource.ordinal,
      resource.path,
      profile,
      model,
      kind,
    )) {
      counts.set(attributionId, (counts.get(attributionId) ?? 0) + 1);
    }
  }
  return counts;
}
