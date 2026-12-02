// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { useMemo, useState } from 'react';

import {
  AI_REVIEW_FILTERS,
  type AiReviewFilter,
} from '../../../shared/ai-review';
import {
  exampleAttributions,
  exampleFields,
  setTerminologyOption,
  type TerminologyOption,
} from '../../../shared/ai-review-demo';
import type {
  AttributionResultSetCriteria,
  SortOption,
} from '../../../shared/attribution-result-set';
import { AllowedFrontendChannels } from '../../../shared/ipc-channels';
import { text } from '../../../shared/text';
import { ROOT_PATH } from '../../shared-constants';
import { Sizing } from '../../shared-styles';
import { changeSelectedAttributionOrOpenUnsavedPopup } from '../../state/actions/popup-actions/popup-actions';
import { useAppDispatch, useAppSelector } from '../../state/hooks';
import {
  getIsPackageInfoDirty,
  getSelectedAttributionId,
} from '../../state/selectors/resource-selectors';
import { backend } from '../../util/backendClient';
import { useAttributionPages } from '../../util/use-attribution-pages';
import { useDebouncedInput } from '../../util/use-debounced-input';
import { AttributionForm } from '../AttributionForm/AttributionForm';
import { AttributionsList } from '../AttributionPanels/AttributionsPanel/AttributionsList/AttributionsList';
import { SearchablePanel } from '../ResizePanels/searchable-panel';
import { useLinkedResourcesPanel } from '../ResourceBrowser/use-linked-resources-panel';
import { SortButton } from '../SortButton/SortButton';
import { WorkspaceLayout } from '../workspace-layout/workspace-layout';
import { AiReviewAttributionDetails } from './ai-review-attribution-details';
import { AiReviewAttributionFormBody } from './ai-review-attribution-form-body';
import {
  aiReviewSortButtonStyle,
  AttributionsColumn,
  EmptyState,
  FilterCount,
  FilterPill,
  FilterPills,
  LinkedResourcesColumn,
} from './AiReviewView.style';
import { ExampleAttributionButtons } from './example-attribution-buttons';
import { useAiReviewSelection } from './use-ai-review-selection';
import { useTerminology } from './use-terminology';

export const AiReviewView: React.FC = () => {
  useTerminology();
  const [selectedExampleId, setSelectedExampleId] = useState<
    string | undefined
  >('example-questions');
  const selectedExample = selectedExampleId
    ? exampleAttributions[selectedExampleId]
    : undefined;
  const dispatch = useAppDispatch();
  const selectedAttributionId = useAppSelector(getSelectedAttributionId);
  const isPackageInfoDirty = useAppSelector(getIsPackageInfoDirty);
  const [search, setSearch] = useState('');
  const [reviewFilter, setReviewFilter] = useState<AiReviewFilter>('all');
  const [sorting, setSorting] = useState<SortOption>('alphabetically');
  const [linkedResourcesSearchValue, setLinkedResourcesSearchValue] =
    useState('');
  const linkedResourcesPanel = useLinkedResourcesPanel(
    linkedResourcesSearchValue,
    setLinkedResourcesSearchValue,
  );
  const debouncedSearch = useDebouncedInput(search);
  const baseCriteria = useMemo<AttributionResultSetCriteria>(
    () => ({
      external: false,
      aiOnly: true,
      filters: [],
      search: debouncedSearch,
      valueFilters: {},
      resourcePathForRelationships: ROOT_PATH,
      showResolved: false,
      excludeUnrelated: false,
    }),
    [debouncedSearch],
  );
  const criteria = useMemo(
    () => ({ ...baseCriteria, aiReviewFilter: reviewFilter }),
    [baseCriteria, reviewFilter],
  );
  const attributionCounts = backend.getAiReviewCounts.useQuery({
    ...baseCriteria,
    includeReadonly: true,
  });
  const totalAttributionCount = attributionCounts.data?.[reviewFilter];
  const attributionPages = useAttributionPages({
    criteria,
    scope: { mode: 'all' },
    sort: sorting,
    includeReadonly: true,
    totalCount: totalAttributionCount,
    targetAttributionUuid: selectedAttributionId || undefined,
  });
  useAiReviewSelection({
    attributionPages,
    selectedAttributionId,
    isPackageInfoDirty,
  });
  const attributionIds = useMemo(
    () =>
      attributionPages.attributions
        ? Object.keys(attributionPages.attributions)
        : null,
    [attributionPages.attributions],
  );

  const resultsAreSettled =
    attributionPages.isSuccess &&
    !attributionPages.isError &&
    !attributionPages.isFetching;
  const showEmptyState =
    !selectedAttributionId &&
    !isPackageInfoDirty &&
    resultsAreSettled &&
    attributionIds?.length === 0;
  return (
    <WorkspaceLayout
      mode="ai-review"
      attributions={
        <AttributionsColumn data-testid={'attributions-panel'}>
          <SearchablePanel
            title={text.packageLists.attributionsPanelTitle}
            headerTestId={'ai-review-attributions-header'}
            headerActions={
              <SortButton
                color="inherit"
                sorting={sorting}
                onSortingChange={setSorting}
                badgeInset={Sizing.Tiny}
                buttonSx={aiReviewSortButtonStyle}
                anchorPosition="right"
              />
            }
            search={{
              value: search,
              setValue: setSearch,
              channel: AllowedFrontendChannels.SearchAttributions,
              inputLabel: text.menu.editSubmenu.searchAttributions,
            }}
          >
            <FilterPills
              role="group"
              aria-label={text.aiReviewView.statusFilters}
            >
              {AI_REVIEW_FILTERS.map((filter) => (
                <FilterPill
                  key={filter}
                  component="button"
                  type="button"
                  size="small"
                  clickable
                  aria-pressed={reviewFilter === filter}
                  color={reviewFilter === filter ? 'primary' : 'default'}
                  variant={reviewFilter === filter ? 'filled' : 'outlined'}
                  label={
                    <>
                      {text.aiReviewView.filters[filter]}
                      {attributionCounts.data && (
                        <>
                          {' '}
                          <FilterCount>
                            {attributionCounts.data[filter]}
                          </FilterCount>
                        </>
                      )}
                    </>
                  }
                  onClick={() => setReviewFilter(filter)}
                />
              ))}
            </FilterPills>
            <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
              <AttributionsList
                density="comfortable"
                showCount={false}
                activeAttributionIds={[
                  ...Object.keys(exampleAttributions),
                  ...(attributionIds ?? []),
                ]}
                attributions={{
                  ...exampleAttributions,
                  ...attributionPages.attributions,
                }}
                contentHeight={'100%'}
                loading={attributionPages.loading}
                loadingMore={attributionPages.isFetchingNextPage}
                loadMoreError={attributionPages.nextPageError}
                fetchNextPage={(index) =>
                  attributionPages.fetchNextPage(
                    index === undefined
                      ? undefined
                      : Math.max(
                          0,
                          index - Object.keys(exampleAttributions).length,
                        ),
                  )
                }
                selectedAttributionId={
                  selectedExampleId ?? selectedAttributionId
                }
                totalAttributionCount={
                  totalAttributionCount === undefined
                    ? undefined
                    : totalAttributionCount +
                      Object.keys(exampleAttributions).length
                }
                resultSetKey={attributionPages.resultSetKey}
                onSelect={(attribution) => {
                  if (exampleAttributions[attribution.id]) {
                    setSelectedExampleId(attribution.id);
                    setTerminologyOption(
                      attribution.id.replace(
                        'example-',
                        '',
                      ) as TerminologyOption,
                    );
                    return;
                  }
                  setSelectedExampleId(undefined);
                  setTerminologyOption('questions');
                  dispatch(
                    changeSelectedAttributionOrOpenUnsavedPopup(attribution),
                  );
                }}
              />
            </div>
          </SearchablePanel>
        </AttributionsColumn>
      }
      details={
        selectedExample ? (
          <>
            <AttributionForm
              key={selectedExample.id}
              packageInfo={selectedExample}
              onUpdate={() => {}}
            >
              <AiReviewAttributionFormBody
                packageInfo={selectedExample}
                aiReviewFields={exampleFields}
                onUpdate={() => {}}
              />
            </AttributionForm>
            <ExampleAttributionButtons />
          </>
        ) : showEmptyState ? (
          <EmptyState>
            {debouncedSearch || reviewFilter !== 'all'
              ? text.aiReviewView.noMatchingAttributions
              : text.aiReviewView.noAttributionsToReview}
          </EmptyState>
        ) : (
          selectedAttributionId && <AiReviewAttributionDetails />
        )
      }
      resources={
        showEmptyState ? null : (
          <LinkedResourcesColumn>
            <SearchablePanel
              title={linkedResourcesPanel.title}
              headerTestId={linkedResourcesPanel.headerTestId}
              headerDataAttributes={linkedResourcesPanel.headerDataAttributes}
              search={linkedResourcesPanel.search}
            >
              {linkedResourcesPanel.component}
            </SearchablePanel>
          </LinkedResourcesColumn>
        )
      }
    />
  );
};
