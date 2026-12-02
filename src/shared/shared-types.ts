// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
// SPDX-FileCopyrightText: Nico Carl <nicocarl@protonmail.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { IpcRendererEvent } from 'electron';
import type { ErrorInfo } from 'react';

import type {
  CommandName,
  CommandParams,
  CommandReturn,
} from '../ElectronBackend/api/commands';
import type { AttributionContent } from './attribution-comparison';
import type {
  AttributionFilterKey,
  AttributionValueFilters,
} from './attribution-filters';
import type { AllowedFrontendChannels } from './ipc-channels';

export interface Resources {
  [resourceName: string]: Resources | 1;
}

export enum Criticality {
  None,
  Medium,
  High,
}

export enum MergeOpossumFilesErrorType {
  Unknown = 'unknown',
  ReadonlyResourceOutputConflict = 'readonly-resource-output-conflict',
}

export type MergeOpossumFilesResult =
  | { status: 'success' }
  | {
      errorMessage?: string;
      errorType: MergeOpossumFilesErrorType;
      status: 'error';
    };

export const RawCriticality: Record<Criticality, string | undefined> = {
  [Criticality.None]: undefined,
  [Criticality.Medium]: 'medium',
  [Criticality.High]: 'high',
};

export type Classification = number;

export enum DiscreteConfidence {
  High = 80,
  Low = 20,
}

export interface Source {
  name: string;
  documentConfidence?: number;
  additionalName?: string;
}

export type Relation = 'resource' | 'children' | 'parents' | 'unrelated';
type AttributionResourceAccess = 'readonly' | 'writable' | 'mixed';

export type AiFieldValue<
  K extends keyof AttributionContent = AiReviewSupportedField,
> = NonNullable<CommonPackageInfo[K]>;

export interface AiReviewField<
  K extends keyof AttributionContent = AiReviewSupportedField,
> {
  value?: AiFieldValue<K>;
  reason?: string;
  details?: string;
  deferred?: boolean;
  reviewed?: boolean;
}

export type AiReviewFields = {
  [K in AiReviewSupportedField]?: AiReviewField<K>;
};

interface AiField<K extends keyof AttributionContent> extends AiReviewField<K> {
  [key: string]: unknown;
}

export interface AiAttributes {
  fields?: { [K in keyof AttributionContent]?: AiField<K> } & Record<
    string,
    unknown
  >;
  humanModified?: boolean;
  deferredFields?: Record<string, unknown>;
  [key: string]: unknown;
}

type Expand<T> = T extends unknown ? { [K in keyof T]: T[K] } : never;

type Never<T, K extends keyof T> = Expand<
  Omit<T, K> & Partial<Record<K, never>>
>;

export interface EphemeralPackageInfoProps {
  /** Reviewed fields; when supplied, replaces the existing review flags. */
  aiFieldReviews?: Partial<Record<AiReviewSupportedField, true>>;
  count?: number;
  writableLinkedResourceCount?: number;
  id: string;
  resourceAccess?: AttributionResourceAccess;
  originalAttributionId?: string;
  originalAttributionWasPreferred?: boolean;
  originalAttributionSource?: Source;
  relation?: Relation;
  resources?: Array<string>;
  suffix?: string;
  synthetic?: boolean;
}

export interface CommonPackageInfo extends EphemeralPackageInfoProps {
  attributionConfidence?: number;
  classification?: Classification;
  comment?: string;
  copyright?: string;
  count?: number;
  criticality: Criticality;
  excludeFromNotice?: boolean;
  firstParty?: boolean;
  followUp?: boolean;
  licenseName?: string;
  licenseText?: string;
  needsReview?: boolean;
  originIds?: Array<string>;
  packageName?: string;
  packageNamespace?: string;
  packagePURLAppendix?: string;
  packageType?: string;
  packageVersion?: string;
  preSelected?: boolean;
  preferred?: boolean;
  /** @deprecated Not maintained in the frontend anymore, only calculated on save */
  preferredOverOriginIds?: Array<string>;
  source?: Source;
  url?: string;
  wasPreferred?: boolean;
}

export const AI_REVIEW_SUPPORTED_FIELDS = [
  'packageName',
  'packageNamespace',
  'packageType',
  'packageVersion',
  'url',
  'licenseName',
  'copyright',
  'firstParty',
] as const satisfies ReadonlyArray<keyof CommonPackageInfo>;

export type AiReviewSupportedField =
  (typeof AI_REVIEW_SUPPORTED_FIELDS)[number];

export interface AiAttributionStatus {
  deferred: boolean;
  humanModified?: boolean;
  isLegacy?: boolean;
}

export interface PersistedPackageInfo extends CommonPackageInfo {
  aiAttributes?: AiAttributes;
}

export interface PackageInfo extends CommonPackageInfo {
  aiStatus?: AiAttributionStatus;
}

export interface PersistedAttributions {
  [uuid: string]: PersistedPackageInfo;
}

export interface RawPackageInfo extends Never<
  Omit<Omit<PersistedPackageInfo, 'followUp'>, 'criticality'>,
  keyof EphemeralPackageInfoProps
> {
  originId?: string;
  criticality?: string;
  followUp?: 'FOLLOW_UP';
}

export interface RawAttributions {
  [uuid: string]: RawPackageInfo;
}

export interface Attributions {
  [uuid: string]: PackageInfo;
}

export interface ResourcesToAttributions {
  [path: string]: Array<string>;
}

export interface AttributionsToResources {
  [uuid: string]: Array<string>;
}

export interface ResourcesWithAttributedChildren {
  paths: Array<string>;
  pathsToIndices: { [path: string]: number };
  attributedChildren: { [index: number]: Set<number> };
}

export interface InputFileAttributionData {
  attributions: PersistedAttributions;
  resourcesToAttributions: ResourcesToAttributions;
  attributionsToResources: AttributionsToResources;
}

export interface AttributionData {
  attributions: Attributions;
  resourcesToAttributions: ResourcesToAttributions;
  attributionsToResources: AttributionsToResources;
  resourcesWithAttributedChildren: ResourcesWithAttributedChildren;
}

interface FrequentLicenseName {
  shortName: string;
  fullName: string;
}

export interface FrequentLicenses {
  nameOrder: Array<FrequentLicenseName>;
  texts: LicenseTexts;
}

interface LicenseTexts {
  [licenseName: string]: string;
}

export interface ProjectMetadata {
  projectId: string;
  fileCreationDate: string;
  projectTitle?: string;
  [otherMetadata: string]: unknown;
}

export interface ClassificationEntry {
  description: string;
  color: string;
}

export type ClassificationsConfig = Record<Classification, ClassificationEntry>;

export type RawClassificationsConfig = Record<Classification, string>;

export interface ProjectConfig {
  classifications: ClassificationsConfig;
}

export interface RawProjectConfig {
  classifications: RawClassificationsConfig;
}

export interface ReadonlyRule {
  path: string;
  readonly: boolean;
}

export interface ParsedFileContent {
  metadata: ProjectMetadata;
  resources: Resources;
  config: RawProjectConfig;
  manualAttributions: InputFileAttributionData;
  externalAttributions: InputFileAttributionData;
  frequentLicenses: FrequentLicenses;
  resolvedExternalAttributions: Set<string>;
  attributionBreakpoints: Set<string>;
  filesWithChildren: Set<string>;
  baseUrlsForSources: BaseUrlsForSources;
  externalAttributionSources: ExternalAttributionSources;
  readonlyRules: Array<ReadonlyRule>;
}

export interface BaseUrlsForSources {
  [path: string]: string | null;
}

export interface SendErrorInformationArgs {
  error: Error;
  errorInfo: ErrorInfo;
}

export type SplitFileResult =
  | { status: 'success' }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export interface SaveFileArgs {
  manualAttributions: PersistedAttributions;
  resourcesToAttributions: ResourcesToAttributions;
  resolvedExternalAttributions: Set<string>;
}

export enum ExportType {
  FollowUp = 'FollowUp',
  CompactBom = 'CompactBom',
  DetailedBom = 'DetailedBom',
  SpdxDocumentYaml = 'SpdxDocumentYaml',
  SpdxDocumentJson = 'SpdxDocumentJson',
}

export interface OpenLinkArgs {
  link: string;
}

export interface ExternalAttributionSource {
  name: string;
  priority: number;
  isRelevantForPreferred?: boolean;
}

export interface ExternalAttributionSources {
  [source: string]: ExternalAttributionSource;
}

export enum FileType {
  LEGACY_OPOSSUM,
  SCANCODE_JSON,
  OWASP_JSON,
}

export interface FileFilter {
  name: string;
  extensions: Array<string>;
}

export const OPOSSUM_FILE_FORMAT: FileFilter = {
  name: 'Opossum File',
  extensions: ['opossum'],
};

export interface FileFormatInfo extends FileFilter {
  fileType: FileType;
}

export interface SelectSaveFileOptions {
  defaultPath: string;
  filter?: FileFilter;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = (event: IpcRendererEvent, ...args: Array<any>) => void;

export interface SaveFailure {
  message: string;
  fileName: string;
  id: string;
}

export type SaveResult =
  { status: 'saved' } | { status: 'failed'; failure: SaveFailure };

export type LeaveResult =
  { status: 'completed' } | { status: 'blocked'; failure: SaveFailure };

export type ImportResult = LeaveResult | { status: 'failed' };

export interface QuitOptions {
  discardUnsavedChanges: boolean;
}

export interface ElectronAPI {
  confirmQuit: (options?: QuitOptions) => Promise<LeaveResult>;
  quitRequestHandled: () => void;
  /** Resolves once pending renderer-submitted mutations and saves have settled. */
  flushPendingSaves: () => Promise<SaveResult>;
  relaunch: () => void;
  openLink: (link: string) => Promise<unknown>;
  openFile: (filePath?: string) => Promise<unknown>;
  selectFile: (fileFilter: FileFilter) => Promise<string>;
  selectFiles: (fileFilter: FileFilter) => Promise<Array<string>>;
  selectSaveFile: (options: SelectSaveFileOptions) => Promise<string>;
  importFileConvertAndLoad: (
    inputFilePath: string,
    fileType: FileType,
    opossumFilePath: string,
  ) => Promise<ImportResult>;
  mergeFileAndLoad: (
    inputFilePath: string,
    fileType: FileType,
  ) => Promise<ImportResult>;
  selectSplitDestination: (splitPaths: Array<string>) => Promise<string>;
  splitFile: (
    splitPaths: Array<string>,
    splitOpossumFilePath: string,
  ) => Promise<SplitFileResult>;
  mergeOpossumFiles: (props: {
    partitionPaths: Array<string>;
    ignoreReadonlyResourceOutputConflicts: boolean;
    deleteSplitFilesAfterMerge: boolean;
  }) => Promise<MergeOpossumFilesResult>;
  mergeOpossumFilesFromPaths: (props: {
    inputPaths: Array<string>;
    outputPath: string;
    ignoreReadonlyResourceOutputConflicts: boolean;
    deleteSplitFilesAfterMerge: boolean;
  }) => Promise<MergeOpossumFilesResult>;
  saveFile: () => Promise<SaveResult>;
  forceUnlock: () => Promise<void>;
  exportFile: (exportType: ExportType) => Promise<void>;
  /**
   * @deprecated see https://github.com/opossum-tool/OpossumUI/issues/2812
   */
  stopLoading: () => void;
  on: (channel: AllowedFrontendChannels, listener: Listener) => () => void;
  getUserSettings: () => Promise<UserSettings>;
  updateUserSettings: (userSettings: Partial<UserSettings>) => Promise<void>;
  setFrontendDialogState: (state: FrontendDialogState) => Promise<void>;
  getMacArchitectureMismatch: () => Promise<boolean>;
  getAppVersion: () => Promise<string>;
  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: (tag: string) => Promise<UpdateState>;
  restartAndUpdate: () => Promise<LeaveResult>;
  api: <C extends CommandName>(
    command: C,
    params: CommandParams<C>,
  ) => Promise<Awaited<CommandReturn<C>>>;
}

export interface FrontendDialogState {
  anyDialogOpen: boolean;
  activityActive: boolean;
}

export type UpdateState =
  | { status: 'checking' }
  | { status: 'up-to-date'; installedTag: string }
  | { status: 'available'; tag: string; url: string; canInstall?: boolean }
  | { status: 'downloading'; tag: string; percent: number }
  | { status: 'downloaded'; tag: string; error?: string }
  | { status: 'restarting'; tag: string }
  | {
      status: 'error';
      reason?: 'unsupported-installation' | 'unknown-installed-version';
      retry?: 'check' | 'download';
      message?: string;
    };

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export interface Log {
  date: Date;
  message: string;
  level: 'info' | 'warn' | 'error';
}

export type ProcessingStateUpdatedEventLevel = 'info' | 'error' | 'warn';

export type ProcessingStateChangedEvent =
  ProcessingStartedEvent | ProcessingDoneEvent | ProcessingStateUpdatedEvent;

export interface ProcessingStartedEvent {
  type: 'ProcessingStarted';
}

export interface ProcessingDoneEvent {
  type: 'ProcessingDone';
}

export interface ProcessingStateUpdatedEvent {
  type: 'ProcessingStateUpdated';
  date: Date;
  message: string;
  level: ProcessingStateUpdatedEventLevel;
}

export type Order = 'asc' | 'desc';

export type TableOrdering = {
  orderDirection: Order;
  orderedColumn: string;
};

export type QuickfilterScope = 'attribution' | 'signal' | 'resource';

// Persisted quickfilters are stored via electron-settings in the user
// settings; its typings only accept object type aliases (interfaces lack the
// implicit index signature needed to satisfy their SettingsValue type), so
// these are aliases rather than interfaces.
type SavedQuickfilterBase = {
  id: string;
  name: string;
  scope: QuickfilterScope;
};

export type SavedAttributionQuickfilter = SavedQuickfilterBase & {
  scope: 'attribution' | 'signal';
  filters: {
    filters: Array<AttributionFilterKey>;
    search: string;
    valueFilters: Omit<AttributionValueFilters, 'licenseIds'> & {
      license?: Array<LicenseOption>;
    };
  };
};

export type SavedResourceQuickfilter = SavedQuickfilterBase & {
  scope: 'resource';
  filters: {
    onlyUnreviewedFiles: boolean;
    onlyWithAiDeferredAttributions: boolean;
    selectedLicenses: Array<LicenseOption>;
    licenseSearches?: Array<string>;
  };
};

export type SavedQuickfilter =
  SavedAttributionQuickfilter | SavedResourceQuickfilter;

export function isAttributionQuickfilter(
  quickfilter: SavedQuickfilter,
): quickfilter is SavedAttributionQuickfilter {
  return quickfilter.scope !== 'resource';
}

export function isResourceQuickfilter(
  quickfilter: SavedQuickfilter,
): quickfilter is SavedResourceQuickfilter {
  return quickfilter.scope === 'resource';
}

export type UserSettings = {
  qaMode: boolean;
  showProjectStatistics: boolean;
  areHiddenSignalsVisible: boolean;
  showCriticality: boolean;
  showClassifications: boolean;
  panelSizes: PanelSizes;
  recentlyOpenedPaths: Array<string>;
  attributionTableOrdering: TableOrdering;
  savedQuickfilters: Array<SavedQuickfilter>;
  automaticallyCheckForUpdates: boolean;
  lastSeenWhatsNewRevision: number;
};

type PanelWidths = {
  resourceBrowserWidth: number;
  packageListsWidth: number;
  aiReviewResourceBrowserWidth: number;
  aiReviewPackageListsWidth: number;
};

export type PanelSizes = PanelWidths & {
  linkedResourcesPanelHeight: number | null;
  signalsPanelHeight: number | null;
};

export type PanelWidthSetting = keyof PanelWidths;

export type LicenseOption = { id: string; label: string };

export type ProgressReporter = {
  info: (message: string) => void;
  warn: (message: string) => void;
};
