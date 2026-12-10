// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
// SPDX-FileCopyrightText: Nico Carl <nicocarl@protonmail.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { FileFormatInfo, UserSettings } from '../../shared/shared-types';
import type { PopupType } from '../enums/enums';
import type { ResourceState } from '../state/reducers/resource-reducer';
import type { VariablesState } from '../state/reducers/variables-reducer';
import type { ViewState } from '../state/reducers/view-reducer';

export type State = {
  resourceState: ResourceState;
  viewState: ViewState;
  variablesState: VariablesState;
  userSettingsState: UserSettings;
  userSettingsLoaded: boolean;
};

export type SelectedProgressBar =
  'attribution' | 'criticality' | 'classification' | 'ai';

export type ClassificationStatistics = Record<number, number>;

export interface FileWithAttributionsCounts {
  fileCount: number;
  manualNonPreSelectedFileCount: number;
  manualPreSelectedFileCount: number;
  onlyExternalFileCount: number;
}

export interface ResourceCriticalityCounts {
  highlyCriticalResourceCount: number;
  mediumCriticalResourceCount: number;
  nonCriticalResourceCount: number;
}

export type PopupWithoutPayload =
  | PopupType.InvalidLinkPopup
  | PopupType.ProjectMetadataPopup
  | PopupType.ProjectStatisticsPopup
  | PopupType.WhatsNewPopup
  | PopupType.ForceUnlockPopup;

export type PopupInfo =
  | { popup: PopupWithoutPayload }
  | {
      popup: PopupType.NotSavedPopup;
      attributionId?: string;
      continuation?: 'restart-and-update';
    }
  | {
      popup: PopupType.ImportDialog;
      fileFormat: FileFormatInfo;
      canImportIntoCurrentProject: boolean;
    }
  | {
      popup: PopupType.MergeOpossumFilesDialog;
      canMergeIntoCurrentFile: boolean;
      currentFilePath?: string;
    }
  | { popup: PopupType.SplitDialog; resourcePath?: string };

export interface PopupEntry {
  id: string;
  info: PopupInfo;
}

export interface ChartDataItem extends Record<string, unknown> {
  name: string;
  count: number;
  id?: string | number;
  color?: string;
  onActivate?: () => void;
  actionDescription?: string;
  description?: string;
}
