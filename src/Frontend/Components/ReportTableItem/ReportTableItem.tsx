// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import EditorIcon from '@mui/icons-material/Edit';
import { type SxProps, TableCell } from '@mui/material';
import MuiBox from '@mui/material/Box';
import MuiLink from '@mui/material/Link';
import { type Theme, useTheme } from '@mui/material/styles';
import MuiTypography from '@mui/material/Typography';
import { skipToken } from '@tanstack/react-query';
import { Fragment, type ReactNode } from 'react';

import type { PackageInfo } from '../../../shared/shared-types';
import { text } from '../../../shared/text';
import { View } from '../../enums/enums';
import { ROOT_PATH } from '../../shared-constants';
import {
  baseIconPadding,
  baseIconSize,
  borderMedium,
  borderThin,
  OpossumColors,
  Sizing,
} from '../../shared-styles';
import { changeSelectedAttributionOrOpenUnsavedPopup } from '../../state/actions/popup-actions/popup-actions';
import { setPendingAttributionNavigation } from '../../state/actions/resource-actions/audit-view-simple-actions';
import { resetManualAuditFiltersPreservingSort } from '../../state/actions/resource-actions/navigation-actions';
import { navigateToView } from '../../state/actions/view-actions/view-actions';
import { useAppDispatch } from '../../state/hooks';
import { backend } from '../../util/backendClient';
import {
  isPackageAttributeIncomplete,
  isPackageIncomplete,
} from '../../util/input-validation';
import { openUrl } from '../../util/open-url';
import { IconButton } from '../IconButton/IconButton';
import {
  AiGeneratedIcon,
  DeferredIcon,
  ExcludeFromNoticeIcon,
  FirstPartyIcon,
  FollowUpIcon,
  HumanModifiedIcon,
  NeedsReviewIcon,
  PreferredIcon,
  PreSelectedIcon,
} from '../Icons/Icons';
import { type TableConfig, tableConfigs } from '../ReportView/TableConfig';
import { getFormattedCellData } from './ReportTableItem.util';

export const REPORT_VIEW_ROW_HEIGHT = 150;
const PADDING = Sizing.SmallGap;

const ICON_SLOT_KEYS = [
  'edit',
  'needs-review',
  'follow-up',
  'first-party',
  'exclude-from-notice',
  'pre-selected',
  'preferred',
  'ai-status',
  'human-modified',
] as const;
type IconSlotKey = (typeof ICON_SLOT_KEYS)[number];

function toPx(value: string): number {
  return parseFloat(value);
}

interface IconGeometry {
  iconOuterSize: number;
  columnWidth: number;
}

// The icons grid wraps into rows of `repeat(auto-fill, iconOuterSize)` within
// the row height. Mirroring that geometry and reserving it as min/max width on
// the icons cells lets the table column keep its final width before any row
// renders, preventing a layout jump. The width must also act as a minimum and
// maximum: with `table-layout: auto`, the specified `width` alone neither
// prevents the column from starting narrower nor from growing once rows with
// icons render.
function getIconGeometry(theme: Theme): IconGeometry {
  const iconPaddingPx = toPx(theme.spacing(baseIconPadding));
  const iconGapPx = toPx(theme.spacing(Sizing.Tiny));
  const cellPaddingPx = toPx(theme.spacing(PADDING));
  const iconOuterSizePx =
    toPx(baseIconSize) + 2 * iconPaddingPx + 2 * toPx(borderMedium);

  const gridHeightPx = REPORT_VIEW_ROW_HEIGHT - 2 * cellPaddingPx;
  const slotRows = Math.max(
    1,
    Math.floor((gridHeightPx + iconGapPx) / (iconOuterSizePx + iconGapPx)),
  );
  const slotColumns = Math.ceil(ICON_SLOT_KEYS.length / slotRows);

  const columnWidth =
    slotColumns * iconOuterSizePx +
    (slotColumns - 1) * iconGapPx +
    2 * cellPaddingPx;

  return { iconOuterSize: iconOuterSizePx, columnWidth };
}

export function getIconColumnWidth(theme: Theme): number {
  return getIconGeometry(theme).columnWidth;
}

function getStyles(theme: Theme) {
  const geometry = getIconGeometry(theme);
  const glyphSize = baseIconSize;
  const iconPadding = theme.spacing(baseIconPadding);
  const iconBorderWidth = borderMedium;
  const iconOuterSize = `${geometry.iconOuterSize}px`;

  return {
    tableData: {
      overflow: 'auto',
      whiteSpace: 'pre-line',
      padding: PADDING,
      boxSizing: 'border-box',
      height: '100%',
    },
    bold: {
      fontWeight: 'bold',
    },
    iconTableData: {
      py: PADDING,
      px: PADDING,
      boxSizing: 'border-box',
      height: '100%',
      display: 'grid',
      gridAutoFlow: 'column',
      gridTemplateRows: `repeat(auto-fill, ${iconOuterSize})`,
      gridAutoColumns: iconOuterSize,
      width: 'max-content',
      alignContent: 'start',
      justifyContent: 'start',
      gap: Sizing.Tiny,
    },
    iconSlot: {
      width: iconOuterSize,
      height: iconOuterSize,
      display: 'flex',
    },
    emptyIconSlot: {
      // Pack visible icons first, keeping unused capacity as trailing space.
      order: 1,
      visibility: 'hidden',
    },
    editButton: {
      '&:hover svg, &.Mui-focusVisible svg': {
        background: OpossumColors.middleBlue,
      },
    },
    tableCell: {
      wordBreak: 'break-all',
      boxSizing: 'border-box',
      height: REPORT_VIEW_ROW_HEIGHT,
    },
    iconsCell: {
      position: 'sticky',
      left: 0,
      background: '#e3e3e3',
      minWidth: geometry.columnWidth,
      maxWidth: geometry.columnWidth,
      width: geometry.columnWidth,
    },
    borders: {
      borderRight: `${borderThin} solid ${OpossumColors.mediumGrey}`,
      borderBottom: `${borderThin} solid ${OpossumColors.mediumGrey}`,
    },
    icon: {
      boxSizing: 'content-box',
      width: glyphSize,
      height: glyphSize,
      padding: iconPadding,
      border: `${iconBorderWidth} solid currentColor`,
      m: 0,
    },
    editIcon: {
      backgroundColor: OpossumColors.white,
      color: OpossumColors.brown,
    },
    markedTableCell: {
      backgroundColor: OpossumColors.lightOrange,
    },
  } as const satisfies SxProps<Theme>;
}

interface ReportTableItemProps {
  packageInfo: PackageInfo;
}

export function ReportTableItem({ packageInfo }: ReportTableItemProps) {
  const classes = getStyles(useTheme());
  const dispatch = useAppDispatch();
  const frequentLicenseTextResult = backend.getFrequentLicenseText.useQuery(
    packageInfo.licenseName
      ? { licenseName: packageInfo.licenseName }
      : skipToken,
  );

  return (
    <Fragment key={`table-row-${packageInfo.id}`}>
      {tableConfigs.map((config, index) =>
        renderTableCell(packageInfo, config, index),
      )}
    </Fragment>
  );

  function renderTableCell(
    packageInfo: PackageInfo,
    config: TableConfig,
    index: number,
  ) {
    const frequentLicenseText = frequentLicenseTextResult.data;
    const hasFrequentLicenseName =
      !!packageInfo.licenseName && !!frequentLicenseText;
    const isFrequentLicenseAndHasNoText =
      hasFrequentLicenseName && !packageInfo.licenseText;
    const displayAttributionInfo =
      packageInfo.licenseName && isFrequentLicenseAndHasNoText
        ? {
            ...packageInfo,
            licenseText: frequentLicenseText,
          }
        : packageInfo;

    const cellData = getFormattedCellData(config, displayAttributionInfo);

    return (
      <TableCell
        data-testid={
          config.attributionProperty === 'id' ? packageInfo.id : undefined
        }
        sx={{
          minWidth: ({ spacing }) => spacing(config.width),
          ...classes.borders,
          ...classes.tableCell,
          ...(config.attributionProperty === 'id'
            ? {
                ...classes.iconsCell,
                ...(isPackageIncomplete(packageInfo) &&
                  classes.markedTableCell),
              }
            : {
                maxWidth: ({ spacing }) => spacing(config.width),
                ...(isPackageAttributeIncomplete(
                  config.attributionProperty,
                  packageInfo,
                ) && classes.markedTableCell),
              }),
        }}
        key={`table-row-${config.attributionProperty}-${index}`}
      >
        {config.attributionProperty === 'id' ? (
          getIcons(packageInfo)
        ) : (
          <MuiTypography
            sx={{
              ...classes.tableData,
              ...(config.attributionProperty === 'licenseName' &&
                hasFrequentLicenseName &&
                classes.bold),
            }}
            component={'div'}
          >
            {config.attributionProperty === 'url' ? (
              <MuiLink href={'#'} onClick={() => openUrl(cellData.toString())}>
                {cellData}
              </MuiLink>
            ) : (
              cellData
            )}
          </MuiTypography>
        )}
      </TableCell>
    );
  }

  function getIcons(packageInfo: PackageInfo) {
    const aiStatus = packageInfo.aiStatus;
    const slots: Record<IconSlotKey, ReactNode> = {
      edit: (
        <IconButton
          wrapperSx={classes.iconSlot}
          sx={{
            ...classes.iconSlot,
            ...classes.editButton,
          }}
          tooltipTitle={text.reportView.openInAuditView}
          tooltipPlacement={'right'}
          onClick={() => {
            dispatch(
              setPendingAttributionNavigation({
                attributionUuid: packageInfo.id,
                fallbackResourcePath: ROOT_PATH,
              }),
            );
            dispatch(resetManualAuditFiltersPreservingSort());
            dispatch(changeSelectedAttributionOrOpenUnsavedPopup(packageInfo));
            dispatch(navigateToView(View.Audit));
          }}
          icon={<EditorIcon sx={{ ...classes.icon, ...classes.editIcon }} />}
        />
      ),
      'needs-review': packageInfo.needsReview && (
        <NeedsReviewIcon tooltipPlacement="right" sx={classes.icon} />
      ),
      'follow-up': packageInfo.followUp && (
        <FollowUpIcon tooltipPlacement="right" sx={classes.icon} />
      ),
      'first-party': packageInfo.firstParty && (
        <FirstPartyIcon tooltipPlacement="right" sx={classes.icon} />
      ),
      'exclude-from-notice': packageInfo.excludeFromNotice && (
        <ExcludeFromNoticeIcon tooltipPlacement="right" sx={classes.icon} />
      ),
      'pre-selected': packageInfo.preSelected && (
        <PreSelectedIcon tooltipPlacement="right" sx={classes.icon} />
      ),
      preferred: packageInfo.preferred && (
        <PreferredIcon tooltipPlacement="right" sx={classes.icon} />
      ),
      'ai-status':
        aiStatus &&
        (aiStatus.deferred ? (
          <DeferredIcon tooltipPlacement="right" sx={classes.icon} />
        ) : (
          <AiGeneratedIcon tooltipPlacement="right" sx={classes.icon} />
        )),
      'human-modified': aiStatus?.humanModified && (
        <HumanModifiedIcon tooltipPlacement="right" sx={classes.icon} />
      ),
    };

    return (
      <MuiBox sx={classes.iconTableData}>
        {ICON_SLOT_KEYS.map((key) =>
          slots[key] ? (
            <Fragment key={key}>{slots[key]}</Fragment>
          ) : (
            <MuiBox
              key={key}
              aria-hidden
              sx={{ ...classes.iconSlot, ...classes.emptyIconSlot }}
            />
          ),
        )}
      </MuiBox>
    );
  }
}
