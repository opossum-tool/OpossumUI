// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiBox from '@mui/material/Box';
import MuiChip from '@mui/material/Chip';
import MuiTooltip from '@mui/material/Tooltip';
import MuiTypography from '@mui/material/Typography';
import { memo, useEffect, useMemo, useRef } from 'react';

import type {
  AiAttributionStatus,
  Criticality,
  PackageInfo,
} from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import { readonlyStyle } from '../../shared-styles';
import { useUserSettings } from '../../state/variables/use-user-setting';
import { getCardLabels } from '../../util/get-card-labels';
import { maybePluralize } from '../../util/maybe-pluralize';
import { Checkbox } from '../Checkbox/Checkbox';
import { ReadonlyIcon } from '../Icons/Icons';
import { classes, densityStyles } from './PackageCard.style';
import { getRightIcons } from './PackageCard.util';

export type PackageCardDensity = keyof typeof densityStyles;

export function getPackageCardListItemHeight(
  density: PackageCardDensity = 'compact',
) {
  return densityStyles[density].height + 1;
}

// package card + divider
export const PACKAGE_CARD_LIST_ITEM_HEIGHT = getPackageCardListItemHeight();

export interface PackageCardConfig {
  aiStatus?: AiAttributionStatus;
  criticality: Criticality;
  classification?: number;
  excludeFromNotice?: boolean;
  firstParty?: boolean;
  focused?: boolean;
  followUp?: boolean;
  incomplete?: boolean;
  needsReview?: boolean;
  originalWasPreferred?: boolean;
  preSelected?: boolean;
  pickerSource?: boolean;
  preferred?: boolean;
  resolved?: boolean;
  selected?: boolean;
  wasPreferred?: boolean;
}

interface PackageCardProps {
  density?: PackageCardDensity;
  showCount?: boolean;
  countTooltip?: string;
  packageInfo: PackageInfo;
  cardConfig?: Partial<PackageCardConfig>;
  readonlyIconLabel?: string;
  readonlyTooltip?: string;
  onClick?(): void;
  checkbox?: {
    checked: boolean;
    disabled?: boolean;
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  };
}

export const PackageCard = memo(
  ({
    density = 'compact',
    showCount = true,
    packageInfo,
    countTooltip,
    cardConfig,
    checkbox,
    onClick,
    readonlyIconLabel = text.packageLists.readonlyAttributionLabel,
    readonlyTooltip = text.packageLists.readonlyAttributionCannotBeSelected,
  }: PackageCardProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const packageLabels = useMemo(
      () => getCardLabels(packageInfo),
      [packageInfo],
    );
    const effectiveCardConfig = useMemo<PackageCardConfig>(
      () => ({
        aiStatus: packageInfo.aiStatus,
        criticality: packageInfo.criticality,
        classification: packageInfo.classification,
        excludeFromNotice: packageInfo.excludeFromNotice,
        firstParty: packageInfo.firstParty,
        followUp: packageInfo.followUp,
        preSelected: packageInfo.preSelected,
        preferred: packageInfo.preferred,
        needsReview: packageInfo.needsReview,
        originalWasPreferred: packageInfo.originalAttributionWasPreferred,
        wasPreferred: packageInfo.wasPreferred,
        ...cardConfig,
      }),
      [cardConfig, packageInfo],
    );
    const [userSettings] = useUserSettings();
    const showClassifications = userSettings.showClassifications;
    const showCriticality = userSettings.showCriticality;
    const rightIcons = useMemo(
      () =>
        getRightIcons(
          effectiveCardConfig,
          showClassifications,
          showCriticality,
        ),
      [effectiveCardConfig, showClassifications, showCriticality],
    );

    useEffect(() => {
      if (effectiveCardConfig.focused) {
        ref.current?.focus({ preventScroll: true });
      }
    }, [effectiveCardConfig.focused]);

    return (
      <MuiBox
        ref={ref}
        aria-label={`package card ${packageLabels[0]}`}
        data-picker-source={cardConfig?.pickerSource ? 'true' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={
          onClick
            ? (event) => {
                if (event.code === 'Enter') {
                  onClick();
                }
              }
            : undefined
        }
        sx={{
          ...classes.root,
          ...densityStyles[density],
          ...(onClick && classes.hover),
          ...(cardConfig?.pickerSource && classes.pickerSource),
          ...(cardConfig?.resolved && classes.resolved),
          ...(packageInfo.resourceAccess === 'readonly' && readonlyStyle),
          ...(cardConfig?.selected && classes.selected),
        }}
      >
        {checkbox && (
          <MuiBox
            sx={classes.selectionControl}
            onClick={(event) => event.stopPropagation()}
          >
            {packageInfo.resourceAccess === 'readonly' ? (
              <ReadonlyIcon
                label={readonlyIconLabel}
                tooltip={readonlyTooltip}
              />
            ) : (
              <Checkbox
                checked={checkbox.checked}
                disabled={checkbox.disabled}
                onChange={checkbox.onChange}
              />
            )}
          </MuiBox>
        )}
        <MuiBox sx={classes.innerRoot}>
          {showCount && packageInfo.count !== undefined && (
            <MuiTooltip
              title={
                countTooltip ??
                maybePluralize(
                  packageInfo.count,
                  text.attributionColumn.occurrence,
                  {
                    showOne: true,
                  },
                )
              }
              enterDelay={500}
            >
              <MuiChip
                sx={classes.occurrenceChip}
                label={new Intl.NumberFormat('en-US', {
                  notation: 'compact',
                }).format(packageInfo.count)}
                size={'small'}
              />
            </MuiTooltip>
          )}
          <MuiBox sx={classes.textLines}>
            <MuiTypography sx={[classes.textLine, classes.title]}>
              {packageLabels[0]}
            </MuiTypography>
            {!!packageLabels[1] && (
              <MuiTypography sx={[classes.textLine, classes.caption]}>
                {packageLabels[1]}
              </MuiTypography>
            )}
          </MuiBox>
          <MuiBox
            sx={[
              classes.iconColumn,
              density === 'comfortable' && classes.comfortableIconColumn,
            ]}
          >
            {rightIcons}
          </MuiBox>
          {packageInfo.resourceAccess === 'readonly' && !checkbox && (
            <ReadonlyIcon
              label={readonlyIconLabel}
              tooltip={text.packageLists.readonlyAttribution}
            />
          )}
        </MuiBox>
      </MuiBox>
    );
  },
);
