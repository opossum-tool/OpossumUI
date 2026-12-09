// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import CircleIcon from '@mui/icons-material/Circle';
import type { SxProps } from '@mui/material';
import MuiBox from '@mui/material/Box';
import MuiLinearProgress from '@mui/material/LinearProgress';
import type { Theme } from '@mui/material/styles';
import MuiTooltip from '@mui/material/Tooltip';
import Box from '@mui/system/Box';
import { useRef } from 'react';

import { text } from '../../../shared/text';
import { borderMedium, OpossumColors, Sizing } from '../../shared-styles';
import {
  navigateToAiReviewOrOpenUnsavedPopup,
  navigateToSelectedPathInAuditOrOpenUnsavedPopup,
} from '../../state/actions/popup-actions/popup-actions';
import { useAppDispatch, useAppSelector } from '../../state/hooks';
import {
  getSelectedAttributionId,
  getSelectedResourceId,
} from '../../state/selectors/resource-selectors';
import type { SelectedProgressBar } from '../../types/types';
import { backend } from '../../util/backendClient';
import { useClassifications } from '../../util/use-classifications';
import { AiProgressBarTooltip } from './ai-progress-bar-tooltip';
import {
  calculateAiBarSteps,
  calculateAttributionBarSteps,
  calculateClassificationBarSteps,
  calculateCriticalityBarSteps,
  createBackgroundFromProgressBarSteps,
  type ProgressBarStep,
} from './ProgressBar.util';

const classes = {
  bar: {
    flex: 1,
    border: `${borderMedium} solid ${OpossumColors.white}`,
    mt: 0.5,
    height: ({ spacing }: Theme) => spacing(Sizing.Row),
    display: 'grid',
    '&:hover': {
      cursor: 'pointer',
      opacity: 0.75,
    },
  },
  loadingBar: {
    flex: 1,
    border: `${borderMedium} solid ${OpossumColors.white}`,
    mt: 0.5,
    mb: 0.5,
    minHeight: 0,
    height: '100%',
    background: OpossumColors.middleBlue,
    display: 'grid',
  },
  loadingLine: {
    gridArea: '1 / 1',
    alignSelf: 'start',
  },
} satisfies SxProps<Theme>;

interface ProgressBarProps {
  sx?: SxProps;
  selectedProgressBar: SelectedProgressBar;
}

interface ProgressBarTooltipProps {
  steps: Array<ProgressBarStep>;
}

export const ProgressBar: React.FC<ProgressBarProps> = (props) => {
  const dispatch = useAppDispatch();
  const nextResourceRequestInFlightRef = useRef(false);

  function goToResource(resourcePath: string) {
    dispatch(
      navigateToSelectedPathInAuditOrOpenUnsavedPopup(resourcePath, 'auto'),
    );
  }

  async function goToNextItem<T>(
    refetch: (options: { cancelRefetch: boolean }) => Promise<{
      data: T | null | undefined;
    }>,
    navigate: (target: T) => void,
  ) {
    if (nextResourceRequestInFlightRef.current) {
      return;
    }

    nextResourceRequestInFlightRef.current = true;
    try {
      const { data } = await refetch({ cancelRefetch: false });
      if (data) {
        navigate(data);
      }
    } finally {
      nextResourceRequestInFlightRef.current = false;
    }
  }

  const selectedResourcePath = useAppSelector(getSelectedResourceId);
  const selectedAttributionUuid = useAppSelector(getSelectedAttributionId);
  const aiProgressBarData = backend.getAiProgressBarData.useQuery(undefined, {
    enabled: props.selectedProgressBar === 'ai',
  });
  const nextAiAttribution = backend.getNextAttributionToReviewForAi.useQuery(
    { selectedResourcePath, selectedAttributionUuid },
    { enabled: false },
  );

  const attributionsProgressBarData =
    backend.getAttributionProgressBarData.useQuery(undefined, {
      enabled: props.selectedProgressBar === 'attribution',
    });
  const getNextAttributionResource =
    backend.getNextFileToReviewForAttribution.useQuery(
      { selectedResourcePath },
      { enabled: false },
    );

  const criticalityProgressBarData =
    backend.getCriticalityProgressBarData.useQuery(undefined, {
      enabled: props.selectedProgressBar === 'criticality',
    });
  const getNextCriticalityResource =
    backend.getNextFileToReviewForCriticality.useQuery(
      { selectedResourcePath },
      { enabled: false },
    );

  const classificationProgressBarData =
    backend.getClassificationProgressBarData.useQuery(undefined, {
      enabled: props.selectedProgressBar === 'classification',
    });
  const getNextClassificationResource =
    backend.getNextFileToReviewForClassification.useQuery(
      { selectedResourcePath },
      { enabled: false },
    );
  const classifications = useClassifications();

  const progressBarDataQueries: Record<
    SelectedProgressBar,
    { isPending: boolean; isFetching: boolean }
  > = {
    ai: aiProgressBarData,
    attribution: attributionsProgressBarData,
    criticality: criticalityProgressBarData,
    classification: classificationProgressBarData,
  };

  const isInitialFetchInProgress =
    progressBarDataQueries[props.selectedProgressBar].isPending;
  const isRefetchInProgress =
    progressBarDataQueries[props.selectedProgressBar].isFetching &&
    !isInitialFetchInProgress;

  const aiBarSteps = aiProgressBarData.data
    ? calculateAiBarSteps(aiProgressBarData.data)
    : undefined;

  const progressBarConfigurations: Record<
    SelectedProgressBar,
    {
      renderTooltip: (steps: Array<ProgressBarStep>) => React.ReactNode;
      ariaLabel: string;
      steps: Array<ProgressBarStep> | undefined;
      onClickHandler: () => void;
    }
  > = {
    ai: {
      renderTooltip: () =>
        aiBarSteps ? <AiProgressBarTooltip steps={aiBarSteps} /> : null,
      ariaLabel: text.topBar.switchableProgressBar.aiBar.ariaLabel,
      steps: aiBarSteps
        ? Object.values(aiBarSteps).filter((step) => step.count > 0)
        : undefined,
      onClickHandler: () => {
        void goToNextItem(nextAiAttribution.refetch, (target) => {
          dispatch(navigateToAiReviewOrOpenUnsavedPopup(target));
        });
      },
    },
    attribution: {
      renderTooltip: (steps) => <AttributionBarTooltipTitle steps={steps} />,
      ariaLabel: text.topBar.switchableProgressBar.attributionBar.ariaLabel,
      steps: attributionsProgressBarData.data
        ? calculateAttributionBarSteps(attributionsProgressBarData.data)
        : undefined,
      onClickHandler: () => {
        void goToNextItem(getNextAttributionResource.refetch, goToResource);
      },
    },
    criticality: {
      renderTooltip: (steps) => <CriticalityBarTooltipTitle steps={steps} />,
      ariaLabel: text.topBar.switchableProgressBar.criticalityBar.ariaLabel,
      steps: criticalityProgressBarData.data
        ? calculateCriticalityBarSteps(criticalityProgressBarData.data)
        : undefined,
      onClickHandler: () => {
        void goToNextItem(getNextCriticalityResource.refetch, goToResource);
      },
    },
    classification: {
      renderTooltip: (steps) => <ClassificationBarTooltipTitle steps={steps} />,
      ariaLabel: text.topBar.switchableProgressBar.classificationBar.ariaLabel,
      steps: classificationProgressBarData.data
        ? calculateClassificationBarSteps(
            classificationProgressBarData.data,
            classifications,
          )
        : undefined,
      onClickHandler: () => {
        void goToNextItem(getNextClassificationResource.refetch, goToResource);
      },
    },
  };

  const { ariaLabel, steps, onClickHandler, renderTooltip } =
    progressBarConfigurations[props.selectedProgressBar];

  if (isInitialFetchInProgress) {
    return (
      <MuiBox sx={props.sx}>
        <MuiBox
          aria-busy={true}
          data-testid={'progress-bar-loading'}
          sx={classes.loadingBar}
        >
          <MuiLinearProgress
            data-testid={'progress-bar-throbber'}
            sx={classes.loadingLine}
          />
        </MuiBox>
      </MuiBox>
    );
  }

  if (!steps) {
    return <MuiBox sx={{ flex: 1 }} />;
  }

  return (
    <MuiBox sx={props.sx}>
      <MuiTooltip
        title={renderTooltip(steps)}
        followCursor
        slotProps={{
          tooltip: {
            sx:
              props.selectedProgressBar === 'ai'
                ? { maxWidth: 'min(40rem, calc(100vw - 2rem))' }
                : undefined,
          },
        }}
      >
        <MuiBox
          aria-busy={isRefetchInProgress ? true : undefined}
          aria-label={ariaLabel}
          data-testid={'progress-bar'}
          sx={{
            ...classes.bar,
            background: createBackgroundFromProgressBarSteps(steps),
          }}
          onClick={onClickHandler}
        >
          {isRefetchInProgress && (
            <MuiLinearProgress
              data-testid={'progress-bar-throbber'}
              sx={classes.loadingLine}
            />
          )}
        </MuiBox>
      </MuiTooltip>
    </MuiBox>
  );
};

const ProgressBarTooltipTitle: React.FC<{
  intro: string;
  steps: Array<ProgressBarStep>;
}> = ({ intro, steps }) => {
  return (
    <MuiBox>
      {`${intro}…`}
      {steps
        .filter((entry) => !!entry.count && !!entry.description)
        .map((entry) => (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              whiteSpace: 'nowrap',
            }}
            key={entry.description}
          >
            <>
              <CircleIcon fontSize={'inherit'} sx={{ color: entry.color }} />
              {`…${entry.description}: ${new Intl.NumberFormat().format(entry.count ?? 0)}`}
            </>
          </Box>
        ))}
    </MuiBox>
  );
};

const AttributionBarTooltipTitle: React.FC<ProgressBarTooltipProps> = ({
  steps,
}) => {
  return (
    <ProgressBarTooltipTitle
      intro={text.topBar.switchableProgressBar.attributionBar.intro}
      steps={steps}
    />
  );
};

const CriticalityBarTooltipTitle: React.FC<ProgressBarTooltipProps> = ({
  steps,
}) => {
  return (
    <ProgressBarTooltipTitle
      intro={text.topBar.switchableProgressBar.criticalityBar.intro}
      steps={steps}
    />
  );
};

const ClassificationBarTooltipTitle: React.FC<ProgressBarTooltipProps> = ({
  steps,
}) => {
  return (
    <ProgressBarTooltipTitle
      intro={text.topBar.switchableProgressBar.classificationBar.intro}
      steps={steps}
    />
  );
};
