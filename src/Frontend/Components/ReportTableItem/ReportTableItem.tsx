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

// Every potentially visible icon slot, in render order. Mutually exclusive
// AI states share a slot so the list never overcounts the grid capacity.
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

function getStyles(theme: Theme) {
  const glyphSize = baseIconSize;
  const iconPadding = theme.spacing(baseIconPadding);
  const iconBorderWidth = borderMedium;
  const iconOuterSize = `calc(${glyphSize} + 2 * ${iconPadding} + 2 * ${iconBorderWidth})`;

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
    const iconContents: Record<IconSlotKey, ReactNode> = {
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
          iconContents[key] ? (
            <Fragment key={key}>{iconContents[key]}</Fragment>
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

// Renders an invisible, zero-height structural copy of a real icons cell.
// Inside the header it occupies exactly the width that loaded rows will
// occupy, so the column is reserved from the first paint without hardcoding
// a pixel width. It is rebuilt from the same style objects as real cells:
// changing the row height, borders, icon sizes or the wrapped grid therefore
// applies to rows and sizer alike.
export function ReportTableIconsColumnSizer() {
  const classes = getStyles(useTheme());

  return (
    <MuiBox aria-hidden sx={{ height: 0, overflow: 'hidden' }}>
      <MuiBox
        sx={{
          ...classes.tableCell,
          ...classes.borders,
          // The header cell already supplies the right border; the copy only
          // reproduces the vertical box so the grid wraps like in real rows.
          borderRight: 'none',
        }}
      >
        <MuiBox sx={classes.iconTableData}>
          {ICON_SLOT_KEYS.map((key) => (
            <MuiBox
              key={key}
              aria-hidden
              sx={{ ...classes.iconSlot, ...classes.emptyIconSlot }}
            />
          ))}
        </MuiBox>
      </MuiBox>
    </MuiBox>
  );
}
