// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { createTheme, Grid as MuiGrid, useTheme } from '@mui/material';
import MuiButton from '@mui/material/Button';
import { type Theme, ThemeProvider } from '@mui/material/styles';
import MuiTab from '@mui/material/Tab';
import MuiTabs from '@mui/material/Tabs';
import MuiTypography from '@mui/material/Typography';
import MuiBox from '@mui/system/Box';
import { type PropsWithChildren, useState } from 'react';

import type { AttributionFilterKey } from '../../../shared/attribution-filters';
import type { LicenseOption } from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import { criticalityColor, OpossumColors, Sizing } from '../../shared-styles';
import { navigateFromStatistics } from '../../state/actions/popup-actions/popup-actions';
import { useAppDispatch } from '../../state/hooks';
import {
  initialAttributionFilters,
  initialResourceTreeFilters,
} from '../../state/variables/use-filters';
import { useUserSettings } from '../../state/variables/use-user-setting';
import { backend } from '../../util/backendClient';
import { useClassifications } from '../../util/use-classifications';
import { AttributionCountPerSourcePerLicenseTable } from '../AttributionCountPerSourcePerLicenseTable/AttributionCountPerSourcePerLicenseTable';
import { BarChart } from '../BarChart/BarChart';
import { Checkbox } from '../Checkbox/Checkbox';
import {
  useCloseGlobalPopup,
  useGlobalPopupId,
} from '../GlobalPopup/popup-close-context';
import { NotificationPopup } from '../NotificationPopup/NotificationPopup';
import { PieChart } from '../PieChart/PieChart';
import { Spinner } from '../Spinner/Spinner';
import { ChartCard } from './ProjectStatisticsPopup.style';
import {
  type AiAttributionStateName,
  CRITICALITY_LABEL,
  orderAiAttributionStates,
  transformName,
} from './ProjectStatisticsPopup.util';

const criticalityLabels: Record<number, string> = CRITICALITY_LABEL;
const criticalityColors: Record<number, string> = criticalityColor;

// Only this category maps exactly to the Audit view's existing filters.
const AI_ATTRIBUTION_QUICKFILTERS: Partial<
  Record<AiAttributionStateName, Array<AttributionFilterKey>>
> = {
  needsReview: ['aiDeferred'],
};

// Popup size floor for both width and height, fixed px (not spacing-scaled);
// the viewport terms in the calc() strings stay fluid.
const POPUP_MIN_SIZE = '550px';

export const ProjectStatisticsPopup: React.FC = () => {
  const dispatch = useAppDispatch();
  const closePopup = useCloseGlobalPopup();
  const popupId = useGlobalPopupId();

  const classifications = useClassifications();

  const manualAttributionStatistics =
    backend.manualAttributionStatistics.useQuery();
  const externalAttributionStatistics =
    backend.externalAttributionStatistics.useQuery();
  const aiAttributionStatistics = backend.aiAttributionStatistics.useQuery();

  const statistics =
    manualAttributionStatistics.data &&
    externalAttributionStatistics.data &&
    aiAttributionStatistics.data
      ? {
          ...manualAttributionStatistics.data,
          ...externalAttributionStatistics.data,
          aiAttributionStates: aiAttributionStatistics.data,
        }
      : undefined;

  const licenseTable = backend.licenseTable.useQuery();

  function close(): void {
    closePopup();
  }

  function handleLicenseClick(licenseOption: LicenseOption): void {
    dispatch(
      navigateFromStatistics(popupId, {
        external: true,
        filters: {
          ...initialAttributionFilters,
          valueFilters: { license: [licenseOption] },
        },
        resourceFilters: {
          ...initialResourceTreeFilters,
          selectedLicenses: [licenseOption],
        },
      }),
    );
  }

  const [userSettings, updateUserSettings] = useUserSettings();

  const showProjectStatistics = userSettings.showProjectStatistics;
  const showClassifications = userSettings.showClassifications;
  const showCriticality = userSettings.showCriticality;

  const [selectedTab, setSelectedTab] = useState(0);
  const hasQueryError =
    manualAttributionStatistics.isError ||
    externalAttributionStatistics.isError ||
    licenseTable.isError;

  return (
    <NotificationPopup
      header={text.projectStatisticsPopup.title}
      isOpen={true}
      width={`min(95vw, max(${POPUP_MIN_SIZE}, 85vw))`}
      height={`min(95vh, max(${POPUP_MIN_SIZE}, 75vh))`}
      rightButtonConfig={{ onClick: close, buttonText: text.buttons.close }}
      onBackdropClick={close}
      onEscapeKeyDown={close}
      aria-label={'project statistics'}
      customAction={
        <>
          {hasQueryError ? (
            <MuiButton
              variant={'contained'}
              onClick={() => {
                void Promise.all([
                  manualAttributionStatistics.refetch(),
                  externalAttributionStatistics.refetch(),
                  licenseTable.refetch(),
                ]);
              }}
            >
              {text.buttons.retry}
            </MuiButton>
          ) : (
            <Checkbox
              checked={showProjectStatistics}
              onChange={(event) =>
                updateUserSettings({
                  showProjectStatistics: event.target.checked,
                })
              }
              label={text.projectStatisticsPopup.toggleStartupCheckbox}
            />
          )}
        </>
      }
    >
      {hasQueryError ? (
        <MuiBox role={'alert'}>{text.projectStatisticsPopup.loadError}</MuiBox>
      ) : !statistics || !licenseTable.data ? (
        <MuiBox
          role={'status'}
          aria-busy={true}
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '20rem',
            gap: Sizing.MediumPad,
          }}
        >
          <Spinner />
          <MuiTypography>{text.projectStatisticsPopup.loading}</MuiTypography>
        </MuiBox>
      ) : (
        <MuiBox
          sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}
        >
          <MuiTabs
            value={selectedTab}
            onChange={(_, tab) => setSelectedTab(tab)}
            sx={{
              mb: Sizing.MediumPad,
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            <MuiTab label={text.projectStatisticsPopup.tabs.overview} />
            <MuiTab label={text.projectStatisticsPopup.tabs.details} />
          </MuiTabs>
          <TabPanel tabIndex={0} selectedTab={selectedTab}>
            <ChartGrid>
              <ChartGridItem testId={'attributionBarChart'}>
                <MuiTypography variant="subtitle1" component={'h3'}>
                  {
                    text.projectStatisticsPopup.charts.attributionProperties
                      .title
                  }
                </MuiTypography>
                <BarChart
                  data={statistics.attributionsOverview.map((item) => ({
                    ...item,
                    id: item.name,
                    name: text.projectStatisticsPopup.charts
                      .attributionProperties[item.name],
                    actionDescription:
                      item.name === 'incomplete'
                        ? undefined
                        : text.projectStatisticsPopup.actions.attributions,
                    onActivate:
                      item.name === 'incomplete'
                        ? undefined
                        : () =>
                            dispatch(
                              navigateFromStatistics(popupId, {
                                external: false,
                                filters: {
                                  ...initialAttributionFilters,
                                  filters:
                                    item.name === 'total'
                                      ? []
                                      : [
                                          item.name === 'followUp'
                                            ? 'needsFollowUp'
                                            : item.name,
                                        ],
                                },
                              }),
                            ),
                  }))}
                />
              </ChartGridItem>
              <ChartGridItem
                shouldRender={statistics.mostFrequentLicenses.some(
                  (l) => l.count > 0,
                )}
                testId={'mostFrequentLicenseCountPieChart'}
              >
                <MuiTypography variant="subtitle1" component={'h3'}>
                  {
                    text.projectStatisticsPopup.charts
                      .mostFrequentLicenseCountPieChart
                  }
                </MuiTypography>
                <PieChart
                  segments={statistics.mostFrequentLicenses.map((item) => {
                    const licenseId = item.licenseId;
                    return {
                      ...item,
                      id: item.isOther
                        ? 'aggregate-other'
                        : `license:${licenseId}`,
                      actionDescription: item.isOther
                        ? undefined
                        : text.projectStatisticsPopup.actions
                            .signalsAndResources,
                      onActivate:
                        licenseId === null
                          ? undefined
                          : () =>
                              handleLicenseClick({
                                id: licenseId,
                                label: item.name,
                              }),
                    };
                  })}
                />
              </ChartGridItem>
              <ChartGridItem
                shouldRender={
                  statistics.signalsByCriticality.some((s) => s.count > 0) &&
                  showCriticality
                }
                testId={'criticalSignalsCountPieChart'}
              >
                <MuiTypography variant="subtitle1" component={'h3'}>
                  {
                    text.projectStatisticsPopup.charts
                      .criticalSignalsCountPieChart.title
                  }
                </MuiTypography>
                <PieChart
                  segments={statistics.signalsByCriticality.map((item) => ({
                    ...item,
                    id: item.name ?? 'no-license',
                    actionDescription:
                      item.name === null
                        ? undefined
                        : text.projectStatisticsPopup.actions.signals,
                    name:
                      item.name === null
                        ? text.projectStatisticsPopup.charts.noLicense
                        : criticalityLabels[item.name],
                    color:
                      item.name === null
                        ? OpossumColors.lightGrey
                        : criticalityColors[item.name],
                    onActivate:
                      item.name === null
                        ? undefined
                        : () =>
                            dispatch(
                              navigateFromStatistics(popupId, {
                                external: true,
                                filters: {
                                  ...initialAttributionFilters,
                                  valueFilters: {
                                    criticality: item.name ?? undefined,
                                  },
                                },
                              }),
                            ),
                  }))}
                />
              </ChartGridItem>
              <ChartGridItem
                shouldRender={
                  statistics.signalsByClassification.some((s) => s.count > 0) &&
                  showClassifications
                }
                testId={'signalCountByClassificationPieChart'}
              >
                <MuiTypography variant="subtitle1" component={'h3'}>
                  {
                    text.projectStatisticsPopup.charts
                      .signalCountByClassificationPieChart.title
                  }
                </MuiTypography>
                <PieChart
                  segments={statistics.signalsByClassification.map((item) => ({
                    ...item,
                    id: item.name ?? 'no-license',
                    actionDescription:
                      item.name === null
                        ? undefined
                        : text.projectStatisticsPopup.actions.signals,
                    name:
                      item.name === null
                        ? text.projectStatisticsPopup.charts.noLicense
                        : classifications[item.name].description,
                    color:
                      item.name === null
                        ? OpossumColors.lightGrey
                        : classifications[item.name].color,
                    onActivate:
                      item.name === null
                        ? undefined
                        : () =>
                            dispatch(
                              navigateFromStatistics(popupId, {
                                external: true,
                                filters: {
                                  ...initialAttributionFilters,
                                  valueFilters: {
                                    classification: item.name ?? undefined,
                                  },
                                },
                              }),
                            ),
                  }))}
                />
              </ChartGridItem>
              <ChartGridItem
                shouldRender={statistics.incompleteAttributions.some(
                  (a) => a.count > 0,
                )}
                testId={'incompleteAttributionsPieChart'}
              >
                <MuiTypography variant="subtitle1" component={'h3'}>
                  {
                    text.projectStatisticsPopup.charts
                      .incompleteAttributionsPieChart.title
                  }
                </MuiTypography>
                <PieChart
                  segments={transformName(
                    statistics.incompleteAttributions,
                    (k) =>
                      k === 'incomplete'
                        ? text.projectStatisticsPopup.charts
                            .incompleteAttributionsPieChart
                            .incompleteAttributions
                        : text.projectStatisticsPopup.charts
                            .incompleteAttributionsPieChart
                            .completeAttributions,
                  )}
                />
              </ChartGridItem>
              <ChartGridItem
                shouldRender={statistics.aiAttributionStates
                  .filter((item) => item.name !== 'nonAi')
                  .some((item) => item.count > 0)}
                testId={'aiAttributionStatesBarChart'}
              >
                <MuiTypography variant="subtitle1">
                  {text.projectStatisticsPopup.charts.aiAttributionStates.title}
                </MuiTypography>
                <BarChart
                  axisLabel={
                    text.projectStatisticsPopup.charts.aiAttributionStates.count
                  }
                  data={orderAiAttributionStates(
                    statistics.aiAttributionStates,
                  ).map((item) => {
                    const quickfilter = AI_ATTRIBUTION_QUICKFILTERS[item.name];
                    return {
                      id: item.name,
                      name:
                        item.name === 'nonAi'
                          ? text.projectStatisticsPopup.charts
                              .aiAttributionStates.nonAi
                          : text.aiAttributionStates.labels[item.name],
                      description:
                        item.name === 'nonAi'
                          ? undefined
                          : text.aiAttributionStates.descriptions[item.name],
                      count: item.count,
                      actionDescription: quickfilter
                        ? text.projectStatisticsPopup.actions.attributions
                        : undefined,
                      onActivate: quickfilter
                        ? () =>
                            dispatch(
                              navigateFromStatistics(popupId, {
                                external: false,
                                filters: {
                                  ...initialAttributionFilters,
                                  filters: quickfilter,
                                },
                              }),
                            )
                        : undefined,
                    };
                  })}
                />
              </ChartGridItem>
            </ChartGrid>
          </TabPanel>
          <TabPanel tabIndex={1} selectedTab={selectedTab}>
            <AttributionCountPerSourcePerLicenseTable
              tableData={licenseTable.data}
              setSelectedLicense={handleLicenseClick}
            />
          </TabPanel>
        </MuiBox>
      )}
    </NotificationPopup>
  );
};

interface TabPanelProps extends React.PropsWithChildren {
  tabIndex: number;
  selectedTab: number;
}

const TabPanel: React.FC<TabPanelProps> = (props) => {
  const isSelected = props.selectedTab === props.tabIndex;
  if (!isSelected) {
    return null;
  }
  return (
    <MuiBox sx={{ flexGrow: 1, overflowY: 'auto' }}>{props.children}</MuiBox>
  );
};

const ChartGrid: React.FC<PropsWithChildren> = (props) => {
  return (
    <ThemeProvider
      theme={createTheme({
        ...useTheme(),
        breakpoints: { values: { xs: 0, sm: 0, md: 1200, lg: 1725, xl: 2000 } },
      })}
    >
      <MuiGrid
        container
        columns={{ sm: 1, md: 2, lg: 3 }}
        spacing={Sizing.Section}
        sx={{
          height: '100%',
          minHeight: 'fit-content',
          p: Sizing.MediumPad,
          pt: 0,
          alignContent: 'flex-start',
        }}
      >
        {props.children}
      </MuiGrid>
    </ThemeProvider>
  );
};

interface ChartGridItemProps extends PropsWithChildren {
  shouldRender?: boolean;
  testId?: string;
}

const ChartGridItem: React.FC<ChartGridItemProps> = (props) => {
  return (props.shouldRender ?? true) ? (
    <MuiGrid
      size={1}
      data-testid={props.testId}
      sx={{
        // 55 units = 220px minimum chart height
        // eslint-disable-next-line @typescript-eslint/no-magic-numbers
        minHeight: ({ spacing }: Theme) => spacing(55),
        // 110 units = 440px minimum chart width
        // eslint-disable-next-line @typescript-eslint/no-magic-numbers
        minWidth: ({ spacing }: Theme) => spacing(110),
        height: '47%',
        display: 'flex',
      }}
    >
      <ChartCard>{props.children}</ChartCard>
    </MuiGrid>
  ) : null;
};
