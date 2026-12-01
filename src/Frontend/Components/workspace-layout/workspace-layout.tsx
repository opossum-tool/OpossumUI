// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { styled } from '@mui/material';
import MuiBox from '@mui/material/Box';
import type { ReactNode } from 'react';

import type { PanelWidthSetting } from '../../../shared/shared-types';
import { usePanelSizes } from '../../state/variables/use-panel-sizes';
import { ResizableBox } from '../ResizableBox/ResizableBox';

const SIDE_PANEL_MIN_WIDTH = '10%';
// Two side panels at most 40% wide leave at least 20% for details.
const SIDE_PANEL_MAX_WIDTH = '40%';
const DETAILS_MIN_WIDTH = '20%';
const AUDIT_ATTRIBUTIONS_Z_INDEX = 3;

const PanelColumns = styled(MuiBox)({
  width: '100%',
  flex: 1,
  minHeight: 0,
  display: 'flex',
  overflow: 'hidden',
});

const DetailsColumn = styled(MuiBox)({
  display: 'flex',
  flexDirection: 'column',
  flex: '1 1 0',
  minWidth: DETAILS_MIN_WIDTH,
  minHeight: 0,
  overflow: 'hidden',
});

interface Props {
  mode: 'audit' | 'ai-review';
  resources?: ReactNode;
  attributions: ReactNode;
  details: ReactNode;
}

export function WorkspaceLayout({
  mode,
  resources,
  attributions,
  details,
}: Props) {
  const isAudit = mode === 'audit';
  const resourcesPanel = resources !== undefined && resources !== null && (
    <SidePanel
      widthSetting={
        isAudit ? 'resourceBrowserWidth' : 'aiReviewResourceBrowserWidth'
      }
      resizeFrom={isAudit ? 'right' : 'left'}
    >
      {resources}
    </SidePanel>
  );

  return (
    <PanelColumns>
      {isAudit && resourcesPanel}
      <SidePanel
        widthSetting={
          isAudit ? 'packageListsWidth' : 'aiReviewPackageListsWidth'
        }
        resizeFrom="right"
        zIndex={isAudit ? AUDIT_ATTRIBUTIONS_Z_INDEX : 1}
      >
        {attributions}
      </SidePanel>
      <DetailsColumn>{details}</DetailsColumn>
      {!isAudit && resourcesPanel}
    </PanelColumns>
  );
}

// Private to this layout: percentage limits and resize bounds always refer to
// PanelColumns, regardless of the containers used by the supplied content.
function SidePanel({
  children,
  widthSetting,
  resizeFrom,
  zIndex,
}: {
  children: ReactNode;
  widthSetting: PanelWidthSetting;
  resizeFrom: 'left' | 'right';
  zIndex?: number;
}) {
  const { panelSizes, setPanelSizes } = usePanelSizes();

  return (
    <ResizableBox
      enable={{ [resizeFrom]: true }}
      size={{ height: '100%', width: panelSizes[widthSetting] }}
      minWidth={SIDE_PANEL_MIN_WIDTH}
      maxWidth={SIDE_PANEL_MAX_WIDTH}
      bounds="parent"
      boundsByDirection
      onResizeStop={(_event, _direction, ref) => {
        setPanelSizes({ [widthSetting]: ref.offsetWidth });
      }}
      style={{ overflow: 'visible', zIndex }}
    >
      {children}
    </ResizableBox>
  );
}
