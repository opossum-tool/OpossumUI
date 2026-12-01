// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { styled } from '@mui/material';
import MuiTab from '@mui/material/Tab';
import MuiTabs from '@mui/material/Tabs';
import MuiBox from '@mui/system/Box';
import type { CSSProperties } from 'react';

import { borderThin, OpossumColors, TRANSITION } from '../../../shared-styles';
import { PanelControlBar } from '../../PanelControlBar/panel-control-bar';
import {
  SELECTION_COLUMN_LEFT_INSET,
  SELECTION_COLUMN_WIDTH,
  selectionControlCentering,
} from '../../PackageCard/PackageCard.style';

export const ALERT_CONTAINER_HEIGHT = 24;
export const TABS_CONTAINER_HEIGHT = 30;

export function getTabIndicatorStyle(
  activeTabIndex: number,
  tabCount: number,
  direction: 'ltr' | 'rtl',
): CSSProperties {
  const position = `${(activeTabIndex * 100) / tabCount}%`;

  return {
    // Percentages track resizing immediately while retaining tab-switch animations.
    width: `${100 / tabCount}%`,
    left: direction === 'rtl' ? undefined : position,
    right: direction === 'rtl' ? position : undefined,
    display: activeTabIndex === -1 ? 'none' : undefined,
  };
}

export const Panel = styled(MuiBox)({
  flex: 1,
  overflowY: 'hidden',
});

export const ActionBarContainer = styled(PanelControlBar)({
  overflow: 'auto',
});

export const ActionBar = styled(MuiBox)(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'auto 1fr auto',
  gap: theme.spacing(1),
  padding: theme.spacing(1),
  // The first column anchors the select-all checkbox; it uses the shared
  // selection-column layout (see PackageCard.style.ts).
  paddingLeft: theme.spacing(SELECTION_COLUMN_LEFT_INSET),
}));

// Uses the shared selection-column layout (see PackageCard.style.ts), so the
// select-all checkbox is centered in the same column as the package cards'
// checkboxes.
export const SelectAllCheckboxContainer = styled(MuiBox)({
  ...selectionControlCentering,
  width: SELECTION_COLUMN_WIDTH,
});

export const ButtonGroup = styled(MuiBox)(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(1),
}));

export const AlertContainer = styled(MuiBox, {
  shouldForwardProp: (name: string) => !['color', 'height'].includes(name),
})<{ color?: string; open: boolean }>(({ color, open }) => ({
  background: color,
  display: 'flex',
  height: open ? ALERT_CONTAINER_HEIGHT : 0,
  justifyContent: 'center',
  overflow: 'hidden',
  transition: TRANSITION,
}));

export const Tabs = styled(MuiTabs)(({ theme }) => ({
  minHeight: 'unset',
  boxShadow: theme.shadows[1],
  boxSizing: 'border-box',
  height: TABS_CONTAINER_HEIGHT,
  '& .MuiTabs-indicator': {
    backgroundColor: OpossumColors.darkBlue,
    height: borderThin,
  },
}));

export const Tab = styled(MuiTab)(({ theme }) => ({
  whiteSpace: 'nowrap',
  minHeight: 'unset',
  padding: theme.spacing(2),
}));
