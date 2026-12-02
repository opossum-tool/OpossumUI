// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import SentimentDissatisfiedIcon from '@mui/icons-material/SentimentDissatisfied';
import SentimentSatisfiedIcon from '@mui/icons-material/SentimentSatisfied';
import SentimentSatisfiedAltIcon from '@mui/icons-material/SentimentSatisfiedAltOutlined';
import SentimentVeryDissatisfiedIcon from '@mui/icons-material/SentimentVeryDissatisfied';
import SentimentVerySatisfiedIcon from '@mui/icons-material/SentimentVerySatisfied';
import type { SxProps } from '@mui/material';
import MuiRating from '@mui/material/Rating';
import type { Theme } from '@mui/material/styles';
import { useMemo } from 'react';

import { aiReviewDemo, terminology } from '../../../../shared/ai-review-demo';
import { Criticality, type PackageInfo } from '../../../../shared/shared-types';
import { text } from '../../../../shared/text';
import { auditingOptionIconSize, OpossumColors } from '../../../shared-styles';
import { useUserSettings } from '../../../state/variables/use-user-setting';
import { backend } from '../../../util/backendClient';
import { prettifySource } from '../../../util/prettify-source';
import { useClassifications } from '../../../util/use-classifications';
import { useCompareToOriginal } from '../../../util/use-compare-to-original';
import { useTerminology } from '../../AiReviewView/use-terminology';
import {
  AiGeneratedIcon,
  ClassificationIcon,
  CriticalityIcon,
  DeferredIcon,
  ExcludeFromNoticeIcon,
  FollowUpIcon,
  HumanModifiedIcon,
  ModifiedPreferredIcon,
  NeedsReviewIcon,
  PreferredIcon,
  PreSelectedIcon,
  SourceIcon,
  WasPreferredIcon,
} from '../../Icons/Icons';
import type { ToggleMenuOption } from '../../SelectMenu/SelectMenu';
import type { AuditingPropertiesPatch } from './AuditingOptions.types';

interface AuditingOption extends ToggleMenuOption {
  id: string;
  interactive: boolean;
  chipSx?: SxProps<Theme>;
  tooltip?: string;
}

const satisfactionIconClass = {
  width: auditingOptionIconSize,
  height: auditingOptionIconSize,
} satisfies SxProps<Theme>;

const aiAttributionChipClass = {
  backgroundColor: OpossumColors.lightBlue,
} satisfies SxProps<Theme>;

const deferredChipClass = {
  backgroundColor: OpossumColors.mediumOrange,
} satisfies SxProps<Theme>;

export function useAuditingOptions({
  packageInfo,
  isEditable,
  onUpdate,
}: {
  packageInfo: PackageInfo;
  isEditable: boolean;
  onUpdate: (patch: AuditingPropertiesPatch) => void;
}) {
  const terminologyOption = useTerminology();
  const wording = terminology[terminologyOption];
  const { data: isPreferenceFeatureEnabled } =
    backend.isPreferenceFeatureEnabled.useQuery();
  const classifications = useClassifications();
  const compareToOriginal = useCompareToOriginal(packageInfo);
  const [userSettings] = useUserSettings();
  const qaMode = userSettings.qaMode;
  const showClassifications = userSettings.showClassifications;
  const showCriticality = userSettings.showCriticality;

  const source = useMemo(() => {
    const sourceName =
      packageInfo.source?.additionalName || packageInfo.source?.name;

    if (sourceName) {
      return {
        sourceName,
        fromOrigin: false,
      };
    }

    return {
      sourceName:
        packageInfo.originalAttributionSource?.additionalName ||
        packageInfo.originalAttributionSource?.name,
      fromOrigin: true,
    };
  }, [
    packageInfo.originalAttributionSource?.additionalName,
    packageInfo.originalAttributionSource?.name,
    packageInfo.source?.additionalName,
    packageInfo.source?.name,
  ]);
  const { data: sources } = backend.getExternalAttributionSources.useQuery();
  const prettySources = useMemo(
    () => (sources ? prettifySource(source.sourceName, sources) : ''),
    [sources, source.sourceName],
  );

  return useMemo<Array<AuditingOption>>(
    () => [
      {
        kind: 'toggle',
        id: 'ai-generated',
        label: text.auditingOptions.aiGenerated,
        icon: <AiGeneratedIcon noTooltip />,
        selected: !!packageInfo.aiStatus && !packageInfo.aiStatus.deferred,
        interactive: false,
        chipSx: aiAttributionChipClass,
      },
      {
        kind: 'toggle',
        id: 'deferred',
        label: wording.open,
        tooltip: wording.openExplanation,
        icon: (
          <DeferredIcon
            noTooltip
            sx={{ color: `${OpossumColors.black} !important` }}
          />
        ),
        selected: !!packageInfo.aiStatus?.deferred,
        interactive: false,
        chipSx: deferredChipClass,
      },
      {
        kind: 'toggle',
        id: 'human-modified',
        label: wording.edited,
        icon: <HumanModifiedIcon noTooltip />,
        selected: !!packageInfo.aiStatus?.humanModified,
        interactive: false,
        chipSx: { backgroundColor: aiReviewDemo.humanStateColor },
      },
      {
        kind: 'toggle',
        id: 'preferred',
        label: text.auditingOptions.currentlyPreferred,
        icon: <PreferredIcon noTooltip />,
        selected: !!packageInfo.preferred,
        onAdd: () => onUpdate({ preferred: true }),
        onDelete: () => onUpdate({ preferred: false }),
        interactive: !!isPreferenceFeatureEnabled && qaMode && isEditable,
      },
      {
        kind: 'toggle',
        id: 'was-preferred',
        label: text.auditingOptions.previouslyPreferred,
        icon: <WasPreferredIcon noTooltip />,
        selected:
          (!compareToOriginal.hasOriginal && !!packageInfo.wasPreferred) || // preferred external attribution
          (compareToOriginal.hasOriginal &&
            compareToOriginal.isEqualToOriginal === true &&
            !!packageInfo.originalAttributionWasPreferred), // manual attribution that was created from a preferred external attribution and not modified
        interactive: false,
      },
      {
        kind: 'toggle',
        id: 'is-modified-preferred',
        label: text.auditingOptions.modifiedPreferred,
        icon: <ModifiedPreferredIcon noTooltip />,
        selected:
          compareToOriginal.hasOriginal &&
          compareToOriginal.isEqualToOriginal === false &&
          !!packageInfo.originalAttributionWasPreferred, // manual attribution that was created from a preferred external attribution and modified
        interactive: false,
      },
      {
        kind: 'toggle',
        id: 'pre-selected',
        label: text.auditingOptions.preselected,
        icon: <PreSelectedIcon noTooltip />,
        selected: !!packageInfo.preSelected,
        interactive: false,
      },
      {
        kind: 'toggle',
        id: 'follow-up',
        label: text.auditingOptions.followUp,
        icon: <FollowUpIcon noTooltip />,
        selected: !!packageInfo.followUp,
        onAdd: () => onUpdate({ followUp: true }),
        onDelete: () => onUpdate({ followUp: false }),
        interactive: isEditable,
      },
      {
        kind: 'toggle',
        id: 'needs-review',
        label: text.auditingOptions.needsReview,
        icon: <NeedsReviewIcon noTooltip />,
        selected: !!packageInfo.needsReview,
        onAdd: () => onUpdate({ needsReview: true }),
        onDelete: () => onUpdate({ needsReview: false }),
        interactive: isEditable,
      },
      {
        kind: 'toggle',
        id: 'excluded-from-notice',
        label: text.auditingOptions.excludedFromNotice,
        icon: <ExcludeFromNoticeIcon noTooltip />,
        selected: !!packageInfo.excludeFromNotice,
        onAdd: () => onUpdate({ excludeFromNotice: true }),
        onDelete: () => onUpdate({ excludeFromNotice: false }),
        interactive: isEditable,
      },
      {
        kind: 'toggle',
        id: 'source',
        label: `${source.fromOrigin ? text.attributionColumn.originallyFrom : ''}${prettySources}`,
        icon: <SourceIcon noTooltip />,
        selected: !!source.sourceName,
        interactive: false,
      },
      {
        kind: 'toggle',
        id: 'criticality',
        label:
          packageInfo.criticality === Criticality.None
            ? ''
            : text.auditingOptions[packageInfo.criticality],
        icon: (
          <CriticalityIcon noTooltip criticality={packageInfo.criticality} />
        ),
        selected:
          showCriticality && packageInfo.criticality !== Criticality.None,
        interactive: false,
      },
      {
        kind: 'toggle',
        id: 'classification',
        label:
          classifications[packageInfo.classification ?? 0]?.description || '',
        icon: packageInfo.classification ? (
          <ClassificationIcon
            noTooltip
            classification={packageInfo.classification}
          />
        ) : undefined,
        selected: !!packageInfo.classification && showClassifications,
        interactive: false,
      },
      {
        kind: 'toggle',
        id: 'confidence',
        label: text.auditingOptions.confidence,
        icon: (
          <MuiRating
            size={'small'}
            sx={{
              '& .MuiRating-iconEmpty .MuiSvgIcon-root': {
                color: OpossumColors.grey,
              },
            }}
            // 100: percent-based attribution confidence, 5: MUI rating has 5 stars
            // eslint-disable-next-line @typescript-eslint/no-magic-numbers
            value={((packageInfo.attributionConfidence || 0) / 100) * 5}
            onChange={(_, newValue) => {
              if (newValue) {
                // 20: percent per rating star
                // eslint-disable-next-line @typescript-eslint/no-magic-numbers
                onUpdate({ attributionConfidence: newValue * 20 });
              }
            }}
            slotProps={{
              icon: {
                component: ({
                  value,
                  ...rest
                }: {
                  value: number;
                } & React.HTMLAttributes<HTMLSpanElement>) => (
                  <span
                    aria-disabled={
                      Math.round(
                        // 5: MUI rating has 5 stars, 100: percent-based confidence
                        // eslint-disable-next-line @typescript-eslint/no-magic-numbers
                        ((packageInfo.attributionConfidence || 0) / 100) * 5,
                      ) !== value
                    }
                    aria-label={text.auditingOptions.confidenceOf(value)}
                    {...rest}
                  >
                    {getSatisfaction(value)}
                  </span>
                ),
              },
            }}
            readOnly={!isEditable}
            highlightSelectedOnly
          />
        ),
        selected: true,
        interactive: false,
      },
    ],
    [
      wording,
      prettySources,
      classifications,
      compareToOriginal,
      isEditable,
      isPreferenceFeatureEnabled,
      packageInfo.aiStatus,
      packageInfo.attributionConfidence,
      packageInfo.classification,
      packageInfo.criticality,
      packageInfo.excludeFromNotice,
      packageInfo.followUp,
      packageInfo.needsReview,
      packageInfo.originalAttributionWasPreferred,
      packageInfo.preSelected,
      packageInfo.preferred,
      packageInfo.wasPreferred,
      qaMode,
      showClassifications,
      showCriticality,
      source.fromOrigin,
      source.sourceName,
      onUpdate,
    ],
  );
}

function getSatisfaction(value: number): React.ReactNode {
  if (value <= 1) {
    return (
      <SentimentVeryDissatisfiedIcon
        color={'error'}
        sx={satisfactionIconClass}
      />
    );
  } else if (value === 2) {
    return (
      <SentimentDissatisfiedIcon color={'error'} sx={satisfactionIconClass} />
    );
  }
  // 3: three stars of five
  // eslint-disable-next-line @typescript-eslint/no-magic-numbers
  else if (value === 3) {
    return (
      <SentimentSatisfiedIcon color={'warning'} sx={satisfactionIconClass} />
    );
  }
  // 4: four stars of five
  // eslint-disable-next-line @typescript-eslint/no-magic-numbers
  else if (value === 4) {
    return (
      <SentimentSatisfiedAltIcon color={'success'} sx={satisfactionIconClass} />
    );
  }

  return (
    <SentimentVerySatisfiedIcon color={'success'} sx={satisfactionIconClass} />
  );
}
