// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { Criticality } from '../../../shared/shared-types';
import {
  initializeDbWithTestData,
  pathsToResources,
} from '../../../testing/global-test-helpers';
import { getRawDb } from '../../db/db';
import { queries } from '../queries';

describe('getAttributionLinkStatus', () => {
  beforeEach(async () => {
    await initializeDbWithTestData({
      resources: pathsToResources([
        '/root/target/file.ts',
        '/root/target/empty-child.ts',
        '/root/sibling/file.ts',
        '/other/child.ts',
        '/other/bp/child.ts',
        '/third/child.ts',
      ]),
      attributionBreakpoints: new Set(['/other/bp']),
      externalAttributions: {
        attributions: Object.fromEntries(
          [
            'direct',
            'descendant',
            'both',
            'ancestor',
            'unrelated',
            'unlinked',
            'signal-matching-target-manual',
            'solo-signal',
          ].map((id) => [
            id,
            id === 'direct' || id === 'signal-matching-target-manual'
              ? {
                  id,
                  criticality: 0,
                  packageName: 'pkg-direct',
                  licenseName: 'MIT',
                }
              : id === 'descendant'
                ? {
                    id,
                    criticality: 0,
                    packageName: 'pkg-descendant',
                    licenseName: 'Apache-2.0',
                  }
                : id === 'solo-signal'
                  ? {
                      id,
                      criticality: 0,
                      packageName: 'pkg-solo',
                      licenseName: 'MIT',
                    }
                  : { id, criticality: 0 },
          ]),
        ),
        resourcesToAttributions: {
          '/root/target': ['direct', 'both'],
          '/root/target/file.ts': ['descendant', 'both'],
          '/root': ['ancestor'],
          '/root/sibling': ['unrelated'],
        },
        attributionsToResources: {
          direct: ['/root/target'],
          descendant: ['/root/target/file.ts'],
          both: ['/root/target', '/root/target/file.ts'],
          ancestor: ['/root'],
          unrelated: ['/root/sibling'],
        },
      },
      manualAttributions: {
        attributions: {
          'manual-matching-direct': {
            id: 'manual-matching-direct',
            criticality: 0,
            packageName: 'pkg-direct',
            licenseName: 'MIT',
          },
          'manual-matching-descendant': {
            id: 'manual-matching-descendant',
            criticality: 0,
            packageName: 'pkg-descendant',
            licenseName: 'Apache-2.0',
          },
          'manual-unrelated': {
            id: 'manual-unrelated',
            criticality: 0,
            packageName: 'pkg-unrelated',
            licenseName: 'MIT',
          },
          'manual-solo': {
            id: 'manual-solo',
            criticality: 0,
            packageName: 'pkg-solo',
            licenseName: 'MIT',
          },
          'manual-extra': {
            id: 'manual-extra',
            criticality: 0,
            packageName: 'pkg-extra',
            licenseName: 'Apache-2.0',
          },
        },
        resourcesToAttributions: {
          '/root/target': ['manual-matching-direct', 'manual-unrelated'],
          '/root/target/file.ts': ['manual-matching-descendant'],
          '/other': ['manual-solo'],
          '/third': ['manual-solo', 'manual-extra'],
          '/third/child.ts': ['manual-extra'],
        },
        attributionsToResources: {
          'manual-matching-direct': ['/root/target'],
          'manual-matching-descendant': ['/root/target/file.ts'],
          'manual-unrelated': ['/root/target'],
          'manual-solo': ['/other', '/third'],
          'manual-extra': ['/third', '/third/child.ts'],
        },
      },
    });
  });

  it.each([
    [
      'direct',
      {
        onResource: true,
        onDescendants: false,
        matchingManualOnResource: true,
        matchingManualOnDescendants: false,
        linkWouldBeRedundant: false,
      },
    ],
    [
      'descendant',
      {
        onResource: false,
        onDescendants: true,
        matchingManualOnResource: false,
        matchingManualOnDescendants: true,
        linkWouldBeRedundant: false,
      },
    ],
    [
      'both',
      {
        onResource: true,
        onDescendants: true,
        matchingManualOnResource: false,
        matchingManualOnDescendants: false,
        linkWouldBeRedundant: false,
      },
    ],
    [
      'ancestor',
      {
        onResource: false,
        onDescendants: false,
        matchingManualOnResource: false,
        matchingManualOnDescendants: false,
        linkWouldBeRedundant: false,
      },
    ],
    [
      'unrelated',
      {
        onResource: false,
        onDescendants: false,
        matchingManualOnResource: false,
        matchingManualOnDescendants: false,
        linkWouldBeRedundant: false,
      },
    ],
    [
      'unlinked',
      {
        onResource: false,
        onDescendants: false,
        matchingManualOnResource: false,
        matchingManualOnDescendants: false,
        linkWouldBeRedundant: false,
      },
    ],
    [
      'nonexistent',
      {
        onResource: false,
        onDescendants: false,
        matchingManualOnResource: false,
        matchingManualOnDescendants: false,
        linkWouldBeRedundant: false,
      },
    ],
  ])('reports relationship for %s', async (attributionUuid, expected) => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/root/target',
      attributionUuid,
    });
    expect(result).toEqual(expected);
  });

  it('reports linkWouldBeRedundant when linking would only replicate the inherited matching attribution', async () => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/other/child.ts',
      attributionUuid: 'solo-signal',
    });
    expect(result).toEqual({
      onResource: false,
      onDescendants: false,
      matchingManualOnResource: false,
      matchingManualOnDescendants: false,
      linkWouldBeRedundant: true,
    });
  });

  it('reports linkWouldBeRedundant false when the resource has own manual attributions, even if linking would collapse them', async () => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/third/child.ts',
      attributionUuid: 'solo-signal',
    });
    expect(result).toEqual({
      onResource: false,
      onDescendants: false,
      matchingManualOnResource: false,
      matchingManualOnDescendants: false,
      linkWouldBeRedundant: false,
    });
  });

  it('reports linkWouldBeRedundant false when the matching ancestor has additional manual attributions', async () => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/root/target/empty-child.ts',
      attributionUuid: 'signal-matching-target-manual',
    });
    expect(result).toEqual({
      onResource: false,
      onDescendants: false,
      matchingManualOnResource: false,
      matchingManualOnDescendants: false,
      linkWouldBeRedundant: false,
    });
  });

  it('reports linkWouldBeRedundant false below an attribution breakpoint', async () => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/other/bp/child.ts',
      attributionUuid: 'solo-signal',
    });
    expect(result).toEqual({
      onResource: false,
      onDescendants: false,
      matchingManualOnResource: false,
      matchingManualOnDescendants: false,
      linkWouldBeRedundant: false,
    });
  });

  it('reports linkWouldBeRedundant false when the matching manual attribution is on an unrelated resource', async () => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/root/sibling/file.ts',
      attributionUuid: 'solo-signal',
    });
    expect(result).toEqual({
      onResource: false,
      onDescendants: false,
      matchingManualOnResource: false,
      matchingManualOnDescendants: false,
      linkWouldBeRedundant: false,
    });
  });

  it('reports linkWouldBeRedundant false for a signal without a matching manual attribution', async () => {
    const { result } = await queries.getAttributionLinkStatus({
      resourcePath: '/other/child.ts',
      attributionUuid: 'unlinked',
    });
    expect(result).toEqual({
      onResource: false,
      onDescendants: false,
      matchingManualOnResource: false,
      matchingManualOnDescendants: false,
      linkWouldBeRedundant: false,
    });
  });
});

describe('filterProperties', () => {
  async function filterPropertiesWithOptionParity(
    props: Parameters<typeof queries.filterProperties>[0],
  ) {
    const counts = await queries.filterProperties(props);
    for (const relationship of [
      'all',
      'sameOrDescendant',
      'same',
      'descendant',
      'ancestor',
      'unrelated',
    ] as const) {
      const options = await queries.licenseOptions({ ...props, relationship });
      expect(options.result).toEqual(
        counts.result[relationship]?.licenses ?? [],
      );
    }
    return counts;
  }

  async function setupDb(options?: {
    resolved?: Array<string>;
    alternateSpelling?: boolean;
  }) {
    await initializeDbWithTestData({
      resources: pathsToResources(['/parent/target/child', '/parent/sibling']),
      manualAttributions: {
        attributions: {
          'manual-parent': { id: 'manual-parent', criticality: 0 },
        },
        resourcesToAttributions: { '/parent': ['manual-parent'] },
        attributionsToResources: { 'manual-parent': ['/parent'] },
      },
      externalAttributions: {
        attributions: {
          'ext-same': {
            id: 'ext-same',
            criticality: 0,
            firstParty: true,
            licenseName: 'MIT',
          },
          'ext-descendant': {
            id: 'ext-descendant',
            criticality: 0,
            followUp: true,
            packageName: 'search-me',
            licenseName: 'Apache-2.0',
          },
          'ext-ancestor': { id: 'ext-ancestor', criticality: 0 },
          'ext-unrelated': {
            id: 'ext-unrelated',
            criticality: 0,
            licenseName: options?.alternateSpelling ? 'M-IT' : 'MIT',
          },
        },
        resourcesToAttributions: {
          '/parent/target': ['ext-same'],
          '/parent/target/child': ['ext-descendant'],
          '/parent': ['ext-ancestor'],
          '/parent/sibling': ['ext-unrelated'],
        },
        attributionsToResources: {
          'ext-same': ['/parent/target'],
          'ext-descendant': ['/parent/target/child'],
          'ext-ancestor': ['/parent'],
          'ext-unrelated': ['/parent/sibling'],
        },
      },
      resolvedExternalAttributions: new Set(options?.resolved ?? []),
    });
  }

  it('preserves readonly access and empty results in license options', async () => {
    expect.hasAssertions();
    await initializeDbWithTestData({
      resources: pathsToResources(['/readonly/file', '/other/file']),
      readonlyRules: [{ path: '/readonly', readonly: true }],
      externalAttributions: {
        attributions: {
          readonly: { id: 'readonly', criticality: 0, licenseName: 'MIT' },
          other: { id: 'other', criticality: 0, licenseName: 'Apache-2.0' },
        },
        resourcesToAttributions: {
          '/readonly/file': ['readonly'],
          '/other/file': ['other'],
        },
        attributionsToResources: {
          readonly: ['/readonly/file'],
          other: ['/other/file'],
        },
      },
    });
    for (const includeReadonly of [true, false]) {
      for (const resourcePathForRelationships of ['/readonly/', '/other/']) {
        for (const search of [undefined, 'no-matching-license']) {
          await filterPropertiesWithOptionParity({
            external: true,
            filters: [],
            includeReadonly,
            resourcePathForRelationships,
            search,
          });
        }
      }
    }
  });

  it('classifies attributions by relationship to selected resource', async () => {
    await setupDb();

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });

    expect(result.same?.total).toBe(1);
    expect(result.descendant?.total).toBe(1);
    expect(result.ancestor?.total).toBe(1);
    expect(result.unrelated?.total).toBe(1);
    expect(result.all.total).toBe(4);
    expect(result.sameOrDescendant.total).toBe(2);

    expect(result.same?.licenses).toEqual([{ id: 'mit', label: 'MIT' }]);
    expect(result.descendant?.licenses).toEqual([
      { id: 'apache2.0', label: 'Apache-2.0' },
    ]);
    expect(result.ancestor?.licenses).toEqual([]);
    expect(result.unrelated?.licenses).toEqual([{ id: 'mit', label: 'MIT' }]);
    expect(result.all.licenses).toEqual(
      expect.arrayContaining([
        { id: 'mit', label: 'MIT' },
        { id: 'apache2.0', label: 'Apache-2.0' },
      ]),
    );
    expect(result.all.licenses).toHaveLength(2);
    expect(result.sameOrDescendant.licenses).toEqual(
      expect.arrayContaining([
        { id: 'mit', label: 'MIT' },
        { id: 'apache2.0', label: 'Apache-2.0' },
      ]),
    );
    expect(result.sameOrDescendant.licenses).toHaveLength(2);

    const withoutUnrelated = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
      excludeUnrelated: true,
    });

    expect(withoutUnrelated.result.unrelated).toBeUndefined();
    expect(withoutUnrelated.result.all.total).toBe(3);
  });

  it('offers a nonempty license label whose canonical ID is empty', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/file']),
      externalAttributions: {
        attributions: {
          punctuation: { id: 'punctuation', criticality: 0, licenseName: '-' },
          unnamed: { id: 'unnamed', criticality: 0 },
        },
        resourcesToAttributions: { '/file': ['punctuation', 'unnamed'] },
        attributionsToResources: { punctuation: ['/file'], unnamed: ['/file'] },
      },
    });

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/',
    });

    expect(result.all.licenses).toEqual([{ id: '', label: '-' }]);
  });

  it('shares canonical IDs across spellings and resource contexts', async () => {
    await setupDb({ alternateSpelling: true });
    const props = {
      external: true,
      filters: [],
      resourcePathForRelationships: '/',
    };
    const root = await filterPropertiesWithOptionParity(props);
    const left = await filterPropertiesWithOptionParity({
      ...props,
      resourcePathForRelationships: '/parent/target',
      excludeUnrelated: true,
    });
    const right = await filterPropertiesWithOptionParity({
      ...props,
      resourcePathForRelationships: '/parent/sibling',
      excludeUnrelated: true,
    });
    expect(
      root.result.all.licenses.filter((option) => option.id === 'mit'),
    ).toHaveLength(1);
    expect(left.result.all.licenses).toContainEqual({
      id: 'mit',
      label: 'MIT',
    });
    expect(right.result.all.licenses).toContainEqual({
      id: 'mit',
      label: 'M-IT',
    });
    const filtered = await filterPropertiesWithOptionParity({
      ...props,
      valueFilters: { licenseIds: ['mit'] },
    });
    expect(filtered.result.all.total).toBe(2);
  });

  it('combines selected licenses and treats an empty selection as unrestricted', async () => {
    await setupDb();
    const props = {
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    };
    const combined = await filterPropertiesWithOptionParity({
      ...props,
      valueFilters: { licenseIds: ['mit', 'apache2.0'] },
    });
    expect(combined.result.all.total).toBe(3);
    expect(combined.result.sameOrDescendant.total).toBe(2);
    expect(combined.result.all.licenses).toEqual([
      { id: 'apache2.0', label: 'Apache-2.0' },
      { id: 'mit', label: 'MIT' },
    ]);
    const unrestricted = await filterPropertiesWithOptionParity({
      ...props,
      valueFilters: { licenseIds: [] },
    });
    expect(unrestricted.result.all.total).toBe(4);
  });

  it('counts text-only and mixed license conditions together with other filters', async () => {
    await setupDb();
    const props = {
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    };
    const textOnly = await filterPropertiesWithOptionParity({
      ...props,
      valueFilters: { licenseSearches: ['pAcHe'] },
    });
    expect(textOnly.result.all.total).toBe(1);
    expect(textOnly.result.all.licenses).toEqual([
      { id: 'apache2.0', label: 'Apache-2.0' },
    ]);
    const mixed = await filterPropertiesWithOptionParity({
      ...props,
      valueFilters: { licenseIds: ['mit'], licenseSearches: ['apache'] },
    });
    expect(mixed.result.all.total).toBe(3);
    const narrowed = await filterPropertiesWithOptionParity({
      ...props,
      filters: ['firstParty'],
      valueFilters: { licenseIds: ['mit'], licenseSearches: ['apache'] },
    });
    expect(narrowed.result.all.total).toBe(1);
  });

  it('counts filter matches correctly', async () => {
    await setupDb();

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });

    expect(result.all.firstParty).toBe(1);
    expect(result.all.thirdParty).toBe(3);
    expect(result.all.needsFollowUp).toBe(1);
  });

  it('counts AI-deferred attributions correctly', async () => {
    await setupDb();

    const external = await queries.filterProperties({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });
    expect(external.result.all.aiDeferred).toBe(0);

    await initializeDbWithTestData({
      resources: pathsToResources(['/parent/target']),
      manualAttributions: {
        attributions: {
          deferred: {
            id: 'deferred',
            criticality: Criticality.None,
            aiAttributes: { deferredFields: { copyright: true } },
          },
          ordinary: { id: 'ordinary', criticality: Criticality.None },
        },
        resourcesToAttributions: {
          '/parent': ['deferred', 'ordinary'],
        },
        attributionsToResources: {},
      },
    });

    const manual = await queries.filterProperties({
      external: false,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });
    expect(manual.result.all.total).toBe(2);
    expect(manual.result.all.aiDeferred).toBe(1);
  });

  it('counts AI-generated and human-modified filters correctly', async () => {
    await setupDb();

    await initializeDbWithTestData({
      resources: pathsToResources(['/parent/target']),
      manualAttributions: {
        attributions: {
          generated: {
            id: 'generated',
            criticality: Criticality.None,
            aiAttributes: { model: 'm' },
          },
          generatedHumanModified: {
            id: 'generatedHumanModified',
            criticality: Criticality.None,
            aiAttributes: { fields: { packageName: { value: 'original' } } },
          },
          deferredModified: {
            id: 'deferredModified',
            criticality: Criticality.None,
            aiAttributes: {
              deferredFields: {},
              fields: { packageName: { value: 'original' } },
            },
          },
          deferredUnmodified: {
            id: 'deferredUnmodified',
            criticality: Criticality.None,
            aiAttributes: { deferredFields: { copyright: true } },
          },
          ordinary: { id: 'ordinary', criticality: Criticality.None },
        },
        resourcesToAttributions: {
          '/parent': [
            'generated',
            'generatedHumanModified',
            'deferredModified',
            'deferredUnmodified',
            'ordinary',
          ],
        },
        attributionsToResources: {},
      },
    });

    const manual = await queries.filterProperties({
      external: false,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });
    expect(manual.result.all.total).toBe(5);
    expect(manual.result.all.aiDeferred).toBe(2);
    // AI-generated covers every attribution with AI metadata, including
    // deferred and human-modified ones.
    expect(manual.result.all.aiGenerated).toBe(4);
    expect(manual.result.all.aiHumanModified).toBe(2);
  });

  it('applies active filters to narrow results', async () => {
    await setupDb();

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: ['firstParty'],
      resourcePathForRelationships: '/parent/target',
    });

    expect(result.all.total).toBe(1);
    expect(result.same?.total).toBe(1);
    expect(result.all.licenses).toEqual([{ id: 'mit', label: 'MIT' }]);
  });

  it('filters by license ID', async () => {
    await setupDb();

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
      valueFilters: { licenseIds: ['mit'] },
    });

    expect(result.all.total).toBe(2);
    expect(result.same?.total).toBe(1);
    expect(result.unrelated?.total).toBe(1);
    expect(result.all.licenses).toEqual([{ id: 'mit', label: 'MIT' }]);
  });

  it('filters by search term in package name', async () => {
    await setupDb();

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
      search: 'search-me',
    });

    expect(result.all.total).toBe(1);
    expect(result.descendant?.total).toBe(1);
    expect(result.all.licenses).toEqual([
      { id: 'apache2.0', label: 'Apache-2.0' },
    ]);
  });

  it('excludes resolved attributions by default', async () => {
    await setupDb({ resolved: ['ext-unrelated'] });

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });

    expect(result.all.total).toBe(3);
    expect(result.unrelated).toBeUndefined();
    expect(result.all.licenses).toEqual(
      expect.arrayContaining([
        { id: 'mit', label: 'MIT' },
        { id: 'apache2.0', label: 'Apache-2.0' },
      ]),
    );
    expect(result.all.licenses).toHaveLength(2);
  });

  it('includes resolved attributions when showResolved is true', async () => {
    await setupDb({ resolved: ['ext-unrelated'] });

    const { result } = await filterPropertiesWithOptionParity({
      external: true,
      filters: [],
      resourcePathForRelationships: '/parent/target',
      showResolved: true,
    });

    expect(result.all.total).toBe(4);
    expect(result.unrelated?.total).toBe(1);
    expect(result.all.licenses).toEqual(
      expect.arrayContaining([
        { id: 'mit', label: 'MIT' },
        { id: 'apache2.0', label: 'Apache-2.0' },
      ]),
    );
    expect(result.all.licenses).toHaveLength(2);
  });

  it('only counts attributions matching the external flag', async () => {
    await setupDb();

    const { result } = await filterPropertiesWithOptionParity({
      external: false,
      filters: [],
      resourcePathForRelationships: '/parent/target',
    });

    expect(result.all.total).toBe(1);
    expect(result.ancestor?.total).toBe(1);
    expect(result.all.licenses).toEqual([]);
  });
});

describe('getNodePathsToExpand', () => {
  it('returns only the starting node when it has multiple children', async () => {
    await initializeDbWithTestData({
      resources: { src: { 'a.ts': 1, 'b.ts': 1 } },
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/src/',
    });

    expect(result).toEqual(['/src/']);
  });

  it('follows single-child chain and stops at branching point', async () => {
    await initializeDbWithTestData({
      resources: { a: { b: { 'x.ts': 1, 'y.ts': 1 } } },
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/a/',
    });

    expect(result).toEqual(['/a/', '/a/b/']);
  });

  it('follows single-child chain and stops at leaf', async () => {
    await initializeDbWithTestData({
      resources: { a: { b: { 'file.ts': 1 } } },
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/a/',
    });

    expect(result).toEqual(['/a/', '/a/b/']);
  });

  it('uses filtering to select the only visible directory', async () => {
    await initializeDbWithTestData({
      resources: {
        a: {
          directory: { 'match.ts': 1 },
          otherDirectory: { 'other.ts': 1 },
        },
      },
    });

    const unfiltered = await queries.getNodePathsToExpand({
      fromNodePath: '/a/',
    });
    const filtered = await queries.getNodePathsToExpand({
      fromNodePath: '/a/',
      search: 'match',
    });

    expect(unfiltered.result).toEqual(['/a/']);
    expect(filtered.result).toEqual(['/a/', '/a/directory/']);
  });

  it('inherits a search match from an ancestor', async () => {
    await initializeDbWithTestData({
      resources: { a: { matched: { child: { 'file.ts': 1 } } } },
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/a/matched/child/',
      search: 'matched',
    });

    expect(result).toEqual(['/a/matched/child/']);
  });

  it('does not inherit a search match from an unrelated sibling', async () => {
    await initializeDbWithTestData({
      resources: {
        a: {
          matched: { 'file.ts': 1 },
          other: { child: { 'file.ts': 1 } },
        },
      },
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/a/other/',
      search: 'matched',
    });

    expect(result).toEqual(['/a/other/']);
  });

  it('returns no paths for a missing filtered starting path', async () => {
    await initializeDbWithTestData({ resources: { a: { 'file.ts': 1 } } });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/missing/',
      search: 'file',
    });

    expect(result).toEqual([]);
  });

  it('uses indexed starting-path and parent lookups for filtered expansion', async () => {
    await initializeDbWithTestData({
      resources: { a: { matched: { child: { 'file.ts': 1 } } } },
    });
    const prepare = vi.spyOn(getRawDb(), 'prepare');

    await queries.getNodePathsToExpand({
      fromNodePath: '/a/matched/child/',
      search: 'matched',
    });

    const expansionQuery = prepare.mock.calls
      .map(([query]) => query)
      .find((query) => query.includes('with recursive "ancestors"'));
    expect(expansionQuery).toBeDefined();
    const parameterCount = (expansionQuery!.match(/\?/g) ?? []).length;
    const queryPlan = getRawDb()
      .prepare(`EXPLAIN QUERY PLAN ${expansionQuery}`)
      .all(...Array<string>(parameterCount).fill('')) as Array<{
      detail: string;
    }>;

    expect(queryPlan.map((row) => row.detail)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/SEARCH r USING.*path/),
        expect.stringMatching(/SEARCH parent USING INTEGER PRIMARY KEY/),
      ]),
    );
  });

  it.each([
    [
      'two visible directories',
      { a: { first: { 'match.ts': 1 }, second: { 'match.ts': 1 } } },
    ],
    [
      'a visible directory and file',
      { a: { directory: { 'match.ts': 1 }, 'match.ts': 1 } },
    ],
  ] as const)('stops at %s', async (_description, resources) => {
    await initializeDbWithTestData({ resources });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/a/',
      search: 'match',
    });

    expect(result).toEqual(['/a/']);
  });

  it.each([
    [
      '/a/',
      [
        '/a/',
        '/a/matched/',
        '/a/matched/child/',
        '/a/matched/child/grandchild/',
      ],
    ],
    [
      '/a/matched/',
      ['/a/matched/', '/a/matched/child/', '/a/matched/child/grandchild/'],
    ],
    [
      '/a/matched/child/',
      ['/a/matched/child/', '/a/matched/child/grandchild/'],
    ],
  ])(
    'inherits an attribution match when starting at %s',
    async (fromNodePath, expected) => {
      await initializeDbWithTestData({
        resources: {
          a: { matched: { child: { grandchild: { 'file.ts': 1 } } } },
        },
        externalAttributions: {
          attributions: { uuid1: { id: 'uuid1', criticality: 0 } },
          resourcesToAttributions: { '/a/matched': ['uuid1'] },
          attributionsToResources: { uuid1: ['/a/matched'] },
        },
      });

      const { result } = await queries.getNodePathsToExpand({
        fromNodePath,
        onAttributionUuids: ['uuid1'],
      });

      expect(result).toEqual(expected);
    },
  );

  it('does not treat the root as a matching ancestor', async () => {
    await initializeDbWithTestData({
      resources: { a: { b: { 'file.ts': 1 } } },
      externalAttributions: {
        attributions: { uuid1: { id: 'uuid1', criticality: 0 } },
        resourcesToAttributions: { '/': ['uuid1'] },
        attributionsToResources: { uuid1: ['/'] },
      },
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/',
      onAttributionUuids: ['uuid1'],
    });

    expect(result).toEqual(['/']);
  });

  it('omits readonly children after inheriting a match when only writable is active', async () => {
    await initializeDbWithTestData({
      resources: {
        match: {
          readonly: { 'file.ts': 1 },
          writable: { child: { 'file.ts': 1 } },
        },
      },
      readonlyRules: [
        { path: '/', readonly: true },
        { path: '/match', readonly: false },
        { path: '/match/readonly', readonly: true },
        { path: '/match/writable', readonly: false },
      ],
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/match/',
      onlyWritable: true,
    });

    expect(result).toEqual([
      '/match/',
      '/match/writable/',
      '/match/writable/child/',
    ]);
  });

  it('follows a readonly parent that contains a writable descendant', async () => {
    await initializeDbWithTestData({
      resources: { match: { readonly: { 'file.ts': 1 } } },
      readonlyRules: [
        { path: '/', readonly: true },
        { path: '/match', readonly: false },
        { path: '/match/readonly', readonly: true },
        { path: '/match/readonly/file.ts', readonly: false },
      ],
    });

    const { result } = await queries.getNodePathsToExpand({
      fromNodePath: '/match/',
      onlyWritable: true,
    });

    expect(result).toEqual(['/match/', '/match/readonly/']);
  });
});

describe('getResourcePathsAndParentsForAttributions', () => {
  beforeEach(async () => {
    await initializeDbWithTestData({
      resources: pathsToResources([
        '/src/linked/file.ts',
        '/src/unlinked/other.ts',
      ]),
      externalAttributions: {
        attributions: {
          uuid1: { id: 'uuid1', criticality: 0 },
        },
        resourcesToAttributions: { '/src/linked/file.ts': ['uuid1'] },
        attributionsToResources: { uuid1: ['/src/linked/file.ts'] },
      },
    });
  });

  it('returns ancestor paths of linked resources', async () => {
    const { result } = await queries.getResourcePathsAndParentsForAttributions({
      attributionUuids: ['uuid1'],
    });

    expect(result).toContain('/');
    expect(result).toContain('/src/');
    expect(result).toContain('/src/linked/');
    expect(result).not.toContain('/src/unlinked/');
  });

  it('respects limit', async () => {
    const { result } = await queries.getResourcePathsAndParentsForAttributions({
      attributionUuids: ['uuid1'],
      limit: 2,
    });

    expect(result).toHaveLength(2);
  });

  it('prioritizes the given resource and its parents', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/alpha/file.ts', '/beta/file.ts']),
      externalAttributions: {
        attributions: { uuid1: { id: 'uuid1', criticality: 0 } },
        resourcesToAttributions: {
          '/alpha/file.ts': ['uuid1'],
          '/beta/file.ts': ['uuid1'],
        },
        attributionsToResources: {
          uuid1: ['/alpha/file.ts', '/beta/file.ts'],
        },
      },
    });

    const { result } = await queries.getResourcePathsAndParentsForAttributions({
      attributionUuids: ['uuid1'],
      limit: 3,
      prioritizedResourcePath: '/beta/file.ts',
    });

    expect(result).toContain('/beta/');
  });

  it('accepts a large attribution selection', async () => {
    const attributionUuids = [
      'uuid1',
      ...Array.from({ length: 40_000 }, (_, index) => `missing-${index}`),
    ];

    const { result } = await queries.getResourcePathsAndParentsForAttributions({
      attributionUuids,
    });

    expect(result).toContain('/src/linked/');
  });
});

describe('getProgressBarData', () => {
  it('excludes readonly files and attributions inherited from readonly ancestors', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources([
        '/readonly/hidden.ts',
        '/readonly/writable/shown.ts',
      ]),
      manualAttributions: {
        attributions: {
          'manual-on-readonly-parent': {
            id: 'manual-on-readonly-parent',
            criticality: Criticality.None,
          },
        },
        resourcesToAttributions: {
          '/readonly': ['manual-on-readonly-parent'],
        },
        attributionsToResources: {
          'manual-on-readonly-parent': ['/readonly'],
        },
      },
      readonlyRules: [
        { path: '/', readonly: true },
        { path: '/readonly/writable', readonly: false },
      ],
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result).toEqual({
      fileCount: 1,
      manualNonPreSelectedFileCount: 0,
      manualPreSelectedFileCount: 0,
      onlyExternalFileCount: 0,
    });
  });

  it('returns zero counts when there are no attributions', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/src/file.ts']),
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.fileCount).toBe(1);
    expect(result.manualNonPreSelectedFileCount).toBe(0);
    expect(result.manualPreSelectedFileCount).toBe(0);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('counts only files in fileCount, not directories', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/dir', '/dir/file1.ts', '/dir/file2.ts']),
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.fileCount).toBe(2);
  });

  it('counts files with manual attributions', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/attributed.ts', '/unattributed.ts']),
      manualAttributions: {
        attributions: {
          'manual-1': { id: 'manual-1', criticality: Criticality.None },
        },
        resourcesToAttributions: { '/attributed.ts': ['manual-1'] },
        attributionsToResources: { 'manual-1': ['/attributed.ts'] },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.fileCount).toBe(2);
    expect(result.manualNonPreSelectedFileCount).toBe(1);
    expect(result.manualPreSelectedFileCount).toBe(0);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('counts files with only preselected attributions separately from manual', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/preselected.ts', '/manual.ts']),
      manualAttributions: {
        attributions: {
          'preselected-1': {
            id: 'preselected-1',
            criticality: Criticality.None,
            preSelected: true,
          },
          'manual-1': { id: 'manual-1', criticality: Criticality.None },
        },
        resourcesToAttributions: {
          '/preselected.ts': ['preselected-1'],
          '/manual.ts': ['manual-1'],
        },
        attributionsToResources: {
          'preselected-1': ['/preselected.ts'],
          'manual-1': ['/manual.ts'],
        },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.manualPreSelectedFileCount).toBe(1);
    expect(result.manualNonPreSelectedFileCount).toBe(1);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('does not count a file as only-preselected when it also has a real manual attribution', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/mixed.ts']),
      manualAttributions: {
        attributions: {
          'preselected-1': {
            id: 'preselected-1',
            criticality: Criticality.None,
            preSelected: true,
          },
          'manual-1': { id: 'manual-1', criticality: Criticality.None },
        },
        resourcesToAttributions: {
          '/mixed.ts': ['preselected-1', 'manual-1'],
        },
        attributionsToResources: {
          'preselected-1': ['/mixed.ts'],
          'manual-1': ['/mixed.ts'],
        },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.manualNonPreSelectedFileCount).toBe(1);
    expect(result.manualPreSelectedFileCount).toBe(0);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('counts files with only external attributions', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/external.ts', '/clean.ts']),
      externalAttributions: {
        attributions: {
          'ext-1': { id: 'ext-1', criticality: Criticality.None },
        },
        resourcesToAttributions: { '/external.ts': ['ext-1'] },
        attributionsToResources: { 'ext-1': ['/external.ts'] },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.onlyExternalFileCount).toBe(1);
    expect(result.manualNonPreSelectedFileCount).toBe(0);
    expect(result.manualPreSelectedFileCount).toBe(0);
  });

  it('inherits manual attributions from parent to descendant files', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/parent/child.ts']),
      manualAttributions: {
        attributions: {
          'manual-parent': {
            id: 'manual-parent',
            criticality: Criticality.None,
          },
        },
        resourcesToAttributions: { '/parent': ['manual-parent'] },
        attributionsToResources: { 'manual-parent': ['/parent'] },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.manualNonPreSelectedFileCount).toBe(1);
  });

  it('attribution breakpoints prevent manual attribution inheritance', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources([
        '/parent/breakpoint/child.ts',
        '/parent/sibling.ts',
      ]),
      manualAttributions: {
        attributions: {
          'manual-parent': {
            id: 'manual-parent',
            criticality: Criticality.None,
          },
        },
        resourcesToAttributions: { '/parent': ['manual-parent'] },
        attributionsToResources: { 'manual-parent': ['/parent'] },
      },
      attributionBreakpoints: new Set(['/parent/breakpoint/']),
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.fileCount).toBe(2);
    expect(result.manualNonPreSelectedFileCount).toBe(1);
    expect(result.manualPreSelectedFileCount).toBe(0);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('inherits preselected attributions from parent to descendant files', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/parent/child.ts']),
      manualAttributions: {
        attributions: {
          'preselected-parent': {
            id: 'preselected-parent',
            criticality: Criticality.None,
            preSelected: true,
          },
        },
        resourcesToAttributions: { '/parent': ['preselected-parent'] },
        attributionsToResources: { 'preselected-parent': ['/parent'] },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.manualPreSelectedFileCount).toBe(1);
    expect(result.manualNonPreSelectedFileCount).toBe(0);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('attribution breakpoints prevent preselected attribution inheritance', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/parent/breakpoint/child.ts']),
      manualAttributions: {
        attributions: {
          'preselected-parent': {
            id: 'preselected-parent',
            criticality: Criticality.None,
            preSelected: true,
          },
        },
        resourcesToAttributions: { '/parent': ['preselected-parent'] },
        attributionsToResources: { 'preselected-parent': ['/parent'] },
      },
      attributionBreakpoints: new Set(['/parent/breakpoint/']),
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.manualPreSelectedFileCount).toBe(0);
    expect(result.manualNonPreSelectedFileCount).toBe(0);
    expect(result.onlyExternalFileCount).toBe(0);
  });

  it('counts medium critical external attributions', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/medium.ts', '/high.ts', '/none.ts']),
      externalAttributions: {
        attributions: {
          'ext-medium': {
            id: 'ext-medium',
            criticality: Criticality.Medium,
          },
          'ext-high': { id: 'ext-high', criticality: Criticality.High },
          'ext-none': { id: 'ext-none', criticality: Criticality.None },
        },
        resourcesToAttributions: {
          '/medium.ts': ['ext-medium'],
          '/high.ts': ['ext-high'],
          '/none.ts': ['ext-none'],
        },
        attributionsToResources: {
          'ext-medium': ['/medium.ts'],
          'ext-high': ['/high.ts'],
          'ext-none': ['/none.ts'],
        },
      },
    });

    const { result } = await queries.getAttributionProgressBarData();

    expect(result.fileCount).toBe(3);
    expect(result.onlyExternalFileCount).toBe(3);
    expect(result.manualNonPreSelectedFileCount).toBe(0);
    expect(result.manualPreSelectedFileCount).toBe(0);
  });

  it('populates path lists for resources with non-inherited critical external attributions', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/medium.ts', '/high.ts']),
      externalAttributions: {
        attributions: {
          'ext-medium': {
            id: 'ext-medium',
            criticality: Criticality.Medium,
          },
          'ext-high': { id: 'ext-high', criticality: Criticality.High },
        },
        resourcesToAttributions: {
          '/medium.ts': ['ext-medium'],
          '/high.ts': ['ext-high'],
        },
        attributionsToResources: {
          'ext-medium': ['/medium.ts'],
          'ext-high': ['/high.ts'],
        },
      },
    });

    const { result } = await queries.getCriticalityProgressBarData();

    expect(result.mediumCriticalResourceCount).toBe(1);
    expect(result.highlyCriticalResourceCount).toBe(1);
    expect(result.nonCriticalResourceCount).toBe(0);
  });

  it('does not include resources with manual attributions in non-inherited external attribution lists', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/file.ts']),
      externalAttributions: {
        attributions: {
          'ext-1': { id: 'ext-1', criticality: Criticality.High },
        },
        resourcesToAttributions: { '/file.ts': ['ext-1'] },
        attributionsToResources: { 'ext-1': ['/file.ts'] },
      },
      manualAttributions: {
        attributions: {
          'manual-1': { id: 'manual-1', criticality: Criticality.None },
        },
        resourcesToAttributions: { '/file.ts': ['manual-1'] },
        attributionsToResources: { 'manual-1': ['/file.ts'] },
      },
    });

    const { result } = await queries.getCriticalityProgressBarData();

    expect(result.highlyCriticalResourceCount).toBe(0);
    expect(result.mediumCriticalResourceCount).toBe(0);
    expect(result.nonCriticalResourceCount).toBe(0);
  });

  it('excludes resolved external attributions from all counts', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/file.ts']),
      externalAttributions: {
        attributions: {
          'ext-resolved': {
            id: 'ext-resolved',
            criticality: Criticality.High,
          },
        },
        resourcesToAttributions: { '/file.ts': ['ext-resolved'] },
        attributionsToResources: { 'ext-resolved': ['/file.ts'] },
      },
      resolvedExternalAttributions: new Set(['ext-resolved']),
    });

    const { result } = await queries.getCriticalityProgressBarData();

    expect(result.highlyCriticalResourceCount).toBe(0);
    expect(result.mediumCriticalResourceCount).toBe(0);
    expect(result.nonCriticalResourceCount).toBe(0);
  });

  it('returns classification statistics with corresponding file paths', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/classified.ts', '/unclassified.ts']),
      config: { classifications: { 2: 'Copyleft' } },
      externalAttributions: {
        attributions: {
          'ext-copyleft': {
            id: 'ext-copyleft',
            criticality: Criticality.None,
            classification: 2,
          },
          'ext-no-class': {
            id: 'ext-no-class',
            criticality: Criticality.None,
          },
        },
        resourcesToAttributions: {
          '/classified.ts': ['ext-copyleft'],
          '/unclassified.ts': ['ext-no-class'],
        },
        attributionsToResources: {
          'ext-copyleft': ['/classified.ts'],
          'ext-no-class': ['/unclassified.ts'],
        },
      },
    });

    const { result } = await queries.getClassificationProgressBarData();

    expect(result[2]).toBe(1);
  });

  it('returns zero count for configured classifications with no matches', async () => {
    await initializeDbWithTestData({
      config: { classifications: { 1: 'Permissive' } },
    });

    const { result } = await queries.getClassificationProgressBarData();

    expect(result[1]).toBe(0);
  });

  it('does not include files with manual attributions in classification statistics', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/file.ts']),
      config: { classifications: { 1: 'Permissive' } },
      externalAttributions: {
        attributions: {
          'ext-1': {
            id: 'ext-1',
            criticality: Criticality.None,
            classification: 1,
          },
        },
        resourcesToAttributions: { '/file.ts': ['ext-1'] },
        attributionsToResources: { 'ext-1': ['/file.ts'] },
      },
      manualAttributions: {
        attributions: {
          'manual-1': { id: 'manual-1', criticality: Criticality.None },
        },
        resourcesToAttributions: { '/file.ts': ['manual-1'] },
        attributionsToResources: { 'manual-1': ['/file.ts'] },
      },
    });

    const { result } = await queries.getClassificationProgressBarData();

    expect(result[1]).toBe(0);
  });

  describe('getBaseUrlForSource', () => {
    it('finds the base url for a source path', async () => {
      const sourcePath = '/file.ts';
      await initializeDbWithTestData({
        resources: pathsToResources([sourcePath]),
        baseUrlsForSources: {
          '': 'https://github.com/opossum-tool/opossumUI/{path}',
        },
      });

      const { result } = await queries.getBaseUrlForSource({ sourcePath });
      expect(result).toBe(
        `https://github.com/opossum-tool/opossumUI${sourcePath}`,
      );
    });

    it('works with absolute paths and does not substitute path', async () => {
      const sourcePath = '/file.ts';
      await initializeDbWithTestData({
        resources: pathsToResources([sourcePath]),
        baseUrlsForSources: { '': 'https://github.com/opossum-tool/opossumUI' },
      });

      const { result } = await queries.getBaseUrlForSource({ sourcePath });
      expect(result).toBe('https://github.com/opossum-tool/opossumUI');
    });

    it('returns null if no base url is set', async () => {
      const sourcePath = '/file.ts';
      await initializeDbWithTestData({
        resources: pathsToResources([sourcePath]),
      });

      const { result } = await queries.getBaseUrlForSource({ sourcePath });
      expect(result).toBe(null);
    });
  });

  it('returns the next criticality review target in deterministic resource order', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources(['/a', '/B', '/c']),
      externalAttributions: {
        attributions: {
          uuid1: { id: 'uuid1', criticality: Criticality.High },
        },
        resourcesToAttributions: {
          '/a': ['uuid1'],
          '/B': ['uuid1'],
          '/c': ['uuid1'],
        },
        attributionsToResources: {
          uuid1: ['/a', '/B', '/c'],
        },
      },
    });

    for (const [selectedResourcePath, result] of [
      ['/a', '/B'],
      ['/B', '/c'],
      ['/c', '/a'],
    ]) {
      await expect(
        queries.getNextFileToReviewForCriticality({ selectedResourcePath }),
      ).resolves.toEqual({ result });
    }
  });

  it('reports whether a manual attribution has multiple writable resources', async () => {
    await initializeDbWithTestData({
      resources: pathsToResources([
        '/readonly.ts',
        '/writable-a.ts',
        '/writable-b.ts',
      ]),
      manualAttributions: {
        attributions: {
          manual: { id: 'manual', criticality: 0 },
        },
        resourcesToAttributions: {
          '/readonly.ts': ['manual'],
          '/writable-a.ts': ['manual'],
          '/writable-b.ts': ['manual'],
        },
        attributionsToResources: {
          manual: ['/readonly.ts', '/writable-a.ts', '/writable-b.ts'],
        },
      },
      readonlyRules: [
        { path: '/', readonly: true },
        { path: '/writable-a.ts', readonly: false },
        { path: '/writable-b.ts', readonly: false },
      ],
    });

    await expect(
      queries.getResourceInfoOnAttributions({
        attributionUuids: ['manual'],
      }),
    ).resolves.toEqual({
      result: {
        manual: {
          resourceCount: 3,
          isManual: true,
        },
      },
    });
  });
});
