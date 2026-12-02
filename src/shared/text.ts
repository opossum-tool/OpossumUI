// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { aiReviewDemo } from './ai-review-demo';
import {
  Criticality,
  type FileFilter,
  type FileFormatInfo,
} from './shared-types';

function menuLabelForFileFormat(fileFilter: FileFilter): string {
  return `${fileFilter.name} File (${fileFilter.extensions.map((ext) => `.${ext}`).join('/')})...`;
}

export const text = {
  saveError: {
    heading: 'Couldn’t save changes to the .opossum file',
    retry: 'Try again',
    dismiss: 'Dismiss save warning',
    retryFailed: 'Retry failed',
    stay: 'Keep project open',
    quitWithoutSaving: 'Quit without saving',
    openWithoutSaving: 'Open without saving',
  },
  whatsNew: {
    title: 'What’s new',
    viewFullSize: 'View full size',
    screenshot: 'Screenshot',
  },
  macArchitectureMismatch: {
    warning:
      'You’re running the Intel version of OpossumUI on an Apple Silicon Mac. This can reduce performance. Download the Apple Silicon (ARM64) version for your Mac.',
    download: 'Download Apple Silicon (ARM64) version',
  },
  menu: {
    file: 'File',
    fileSubmenu: {
      open: 'Open...',
      openRecent: 'Open Recent',
      clearRecent: 'Clear Recent',
      import: 'Import',
      importFileSubmenu: menuLabelForFileFormat,
      merge: 'Merge...',
      mergeIntoCurrentProject: 'Merge into current project…',
      split: 'Split…',
      forceUnlock: 'Force Unlock…',
      save: 'Save',
      projectMetadata: 'Project Metadata',
      projectStatistics: 'Project Statistics',
      setBaseURL: 'Set Path to Sources',
      quit: 'Quit',
      export: 'Export',
      exportSubmenu: {
        followUp: 'Follow-Up',
        compactComponentList: 'Compact Component List',
        detailedComponentList: 'Detailed Component List',
        spdxYAML: 'SPDX (yaml)',
        spdxJSON: 'SPDX (json)',
      },
    },
    edit: 'Edit',
    editSubmenu: {
      undo: 'Undo',
      redo: 'Redo',
      cut: 'Cut',
      copy: 'Copy',
      paste: 'Paste',
      selectAll: 'Select All',
      searchAttributions: 'Search Attributions',
      searchSignals: 'Search Signals',
      searchResourcesAll: 'Search All Resources',
      searchResourceLinked: 'Search Linked Resources',
    },
    view: 'View',
    viewSubmenu: {
      showDevTools: 'Show Developer Tools',
      toggleFullScreen: 'Full Screen',
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      qaMode: 'QA Mode',
      showCriticality: 'Show Criticality',
      showClassifications: 'Show Classifications',
    },
    about: 'About',
    aboutSubmenu: {
      openOnGithub: 'Open on GitHub',
      opossumUINotices: 'OpossumUI Notices',
      chromiumNotices: 'Chromium Notices',
    },
    help: 'Help',
    helpSubmenu: {
      openLogFiles: 'Open Log Files Folder',
      checkForUpdates: 'Check for Updates',
      automaticallyCheckForUpdates: 'Automatically Check for Updates',
      userGuide: 'User Guide',
      whatsNew: 'What’s New',
    },
  },
  forceUnlock: {
    title: 'Force unlock file',
    confirm: 'Force Unlock',
    description: 'This will make all read-only attributions editable again.',
    warning:
      'Only proceed if the other parts of the split have gotten lost, you will not be able to merge them after this!',
    success: 'File force-unlocked successfully.',
  },
  attributionColumn: {
    commonEcosystems: 'Common Ecosystems',
    commonLicenses: 'Common Licenses',
    compareConfirm: 'Compare',
    compareToOriginal: 'Compare with original',
    compareWith: 'Compare with…',
    compared: 'Compared',
    confidence: 'Confidence',
    confirm: 'Confirm',
    copyToClipboard: 'Copy to clipboard',
    copyToClipboardSuccess: 'Copied to clipboard',
    current: 'Current',
    delete: 'Delete',
    description: 'Description',
    enrichFailure: 'No component found with these coordinates',
    enrichNoop: 'No more information found',
    enrichSuccess: 'Added information where possible',
    fromAttributions: 'From Attributions',
    fromSignals: 'From Signals',
    getUrlAndLegal:
      'Get missing upstream URL and legal information from the web',
    homepage: 'Homepage',
    invalidPurl: 'INVALID PURL',
    legalInformation: 'Legal Information',
    licenseExpression: 'License Expression / Name',
    licenseText: 'License Text',
    licenseTextDefault: 'License Text (inferred from license name)',
    link: 'Link as attribution on selected resource',
    noLinkToOpen: 'No link to open. Please enter a URL.',
    occurrence: 'occurrence',
    openLinkInBrowser: 'Open in browser',
    openSourceInsights: 'Open Source Insights',
    origin: 'Origin',
    original: 'Original',
    originallyFrom: 'Originally from ',
    packageCoordinates: 'Component Coordinates',
    packageName: 'Component Name',
    packageNamespace: 'Component Namespace',
    packageType: 'Component Type',
    packageVersion: 'Component Version',
    pasteFromClipboard: 'Paste from clipboard',
    pasteFromClipboardFailed: 'Clipboard does not contain a valid PURL',
    pasteFromClipboardSuccess: 'Pasted from clipboard',
    purl: 'PURL',
    replace: 'Use as replacement',
    upstreamAddress: 'Upstream Address',
    restore: 'Restore',
    revert: 'Revert',
    save: 'Save',
    selected: 'Selected',
    source: 'Source',
    unlink: 'Unlink',
    useAutocompleteSuggestion:
      'Adopt all coordinates and legal information from suggestion',
  },
  packageLists: {
    attribution: 'attribution',
    attributionsPanelTitle: 'Attributions',
    cancelReplace: 'Cancel replace',
    clearFilters: 'Clear filters',
    confirm: 'Confirm',
    create: 'Create new attribution',
    delete: 'Delete',
    deselectAll: 'Deselect all',
    firstParty: 'First Party',
    hideDeleted: 'Hide deleted',
    incompleteAttributions: 'This resource has incomplete attributions',
    incompleteInformation: 'Incomplete Information',
    jumpNext: 'Jump to next section',
    jumpPrevious: 'Jump to previous section',
    jumpStart: 'Jump to section start',
    linkAsAttribution: 'Link as attribution on selected resource',
    replace: 'Replace',
    readonlyAttribution: 'Readonly attribution',
    readonlyAttributionLabel: 'readonly attribution',
    readonlyAttributionCannotBeSelected: 'This attribution is readonly',
    readonlySignalLabel: 'readonly signal',
    readonlySignalCannotBeSelected: 'This signal is readonly',
    restore: 'Restore',
    scrollToBottom: 'Scroll to bottom',
    scrollToTop: 'Scroll to top',
    selectAll: 'Select all',
    selectComparisonAttribution: 'Please select an attribution to compare with',
    selectComparisonSignal: 'Please select a signal to compare with',
    selectMissingAttribute: 'Select missing attributes',
    selectReplacement: 'Please select an attribution as replacement',
    showDeleted: 'Show deleted',
    signal: 'signal',
    signalsPanelTitle: 'Signals',
    moreActions: 'More actions',
  },
  aiReviewView: {
    get modified() {
      return aiReviewDemo.edited;
    },
    get aiGenerated() {
      return aiReviewDemo.aiGenerated;
    },
    stateTooltips: {
      aiGenerated: 'This value was generated by AI.',
      modified: 'This value has been modified by a human.',
      get deferred() {
        return aiReviewDemo.openExplanation;
      },
      get deferredModified() {
        return aiReviewDemo.openExplanation;
      },
    },
    expandField: (field: string) => `Expand ${field}`,
    collapseField: (field: string) => `Collapse ${field}`,
    state: 'State',
    field: 'Field',
    value: 'Value',
    reason: 'Reason',
    details: 'Details',
    expandDetails: 'Expand field details',
    statusFilters: 'AI review status filters',
    filters: {
      all: 'All',
      get deferred() {
        return aiReviewDemo.open;
      },
      needsFollowUp: 'Needs follow-up',
      get humanModified() {
        return aiReviewDemo.edited;
      },
      get fullyResolved() {
        return aiReviewDemo.withoutOpen;
      },
    },
    noMatchingAttributions: 'No matching attributions',
    noAttributionsToReview: 'No attributions to review',
  },
  attributionForm: {
    attributionType: 'Attribution type',
    comment: 'Comment',
    copyright: 'Copyright',
    editField: (field: string) => `Edit ${field}`,
  },
  buttons: {
    cancel: 'Cancel',
    close: 'Close',
    filter: 'Filter',
    ok: 'OK',
    search: 'Search',
    sort: 'Sort',
    import: 'Import',
    merge: 'Merge',
    retry: 'Retry',
  },
  modifyWasPreferredPopup: {
    title: 'Modifying Previously Preferred Attribution',
    message:
      'You are about to modify an attribution that was preferred in the past. Are you sure you want to continue? The attribution will no longer be marked with a',
  },
  processPopup: {
    title: 'Processing…',
  },
  projectStatisticsPopup: {
    title: 'Project Statistics',
    loading: 'Loading project statistics…',
    loadError: 'Project statistics could not be loaded.',
    tabs: {
      overview: 'Overview',
      details: 'Licenses',
    },
    toggleStartupCheckbox: 'Show project statistics on startup',
    criticalLicensesSignalCountColumnName: 'Signals Count',
    actions: {
      license: (name: string) =>
        `Show resources and signals with license ${name} in the Audit view`,
      signals: 'Show these signals in the Audit view',
      signalsAndResources: 'Show these signals and resources in the Audit view',
      attributions: 'Show these attributions in the Audit view',
      clickTo: (action: string) =>
        `Click to ${action.charAt(0).toLowerCase()}${action.slice(1)}.`,
    },
    charts: {
      attributionProperties: {
        title: 'Attributions Overview',
        needsReview: 'Needs Review',
        followUp: 'Follow Up',
        firstParty: 'First Party',
        incomplete: 'Incomplete Attributions',
        total: 'Total Attributions',
      },
      count: 'Number of Attributions',
      pieChartsSectionHeader: 'Pie Charts',
      mostFrequentLicenseCountPieChart: 'Most Frequent Licenses',
      criticalSignalsCountPieChart: {
        title: 'Signals by Criticality',
        highlyCritical: 'Highly Critical Signals',
        mediumCritical: 'Medium Critical Signals',
        nonCritical: 'Non-Critical Signals',
      },
      signalCountByClassificationPieChart: {
        title: 'Signals by Classification',
      },
      incompleteAttributionsPieChart: {
        title: 'Incomplete Attributions',
        completeAttributions: 'Complete Attributions',
        incompleteAttributions: 'Incomplete Attributions',
      },
      aiAttributionStates: {
        title: 'AI Attribution States',
        count: 'Number of AI Attributions',
        get nonDeferredUnmodified() {
          return `${aiReviewDemo.withoutOpen}, unmodified`;
        },
        get nonDeferredModified() {
          return `${aiReviewDemo.withoutOpen}, human-modified`;
        },
        get deferredUnmodified() {
          return `${aiReviewDemo.open}, unmodified`;
        },
        get deferredModified() {
          return `${aiReviewDemo.open}, human-modified`;
        },
        nonAi: 'Non-AI',
      },
      noLicense: 'No License',
    },
  },
  licenseEditor: {
    contains: (value: string) => `Name contains “${value}”`,
    addContains: (value: string) => `Add filter: name contains “${value}”`,
    alreadySelected: 'Already selected',
    title: 'Licenses',
    search: 'Search licenses',
    clearSearch: 'Clear search',
    views: 'License views',
    all: 'All',
    selected: (count: number) => `Selected (${count})`,
    clearLicenses: 'Clear licenses',
    clear: 'Clear',
    remove: 'Remove',
    removeLicense: (license: string) => `Remove ${license}`,
    names: 'License names',
    noMatches: 'No licenses match your search.',
    noSelected: 'No licenses selected.',
    noAvailable: 'No licenses available.',
    loading: 'Loading licenses…',
    select: 'Select licenses',
    selectionCount: (count: number) => `${count} license filters`,
  },
  attributionCountPerSourcePerLicenseTable: {
    footerTitle: 'Total',
    columns: {
      licenseInfo: 'License Info',
      signalCountPerSource: 'Signal Count per Source',
      licenseName: 'Name',
      criticality: {
        title: 'Criticality',
        medium: 'Medium Criticality',
        high: 'High Criticality',
      },
      classification: 'Classification',
      totalSources: 'Total',
    },
    none: '-',
  },
  unsavedChangesPopup: {
    title: 'Unsaved Changes',
    message: 'You have unsaved changes. What would you like to do?',
    discard: 'Discard and Proceed',
    discardAndQuit: 'Discard and Quit',
  },
  quitSaveIndicator: {
    saving: 'Saving project…',
  },
  resourceBrowser: {
    allResources: (selectedResources: number, totalCount: number) =>
      `Resources (${new Intl.NumberFormat().format(selectedResources)} / ${new Intl.NumberFormat().format(totalCount)})`,
    splitHere: 'Split here',
    linkedResources: (selectedResources: number, totalCount: number) =>
      `Linked Resources (${new Intl.NumberFormat().format(selectedResources)} / ${new Intl.NumberFormat().format(totalCount)})`,
    linkedResourcesTotal: (totalCount: number) =>
      `Linked Resources (${new Intl.NumberFormat().format(totalCount)})`,
    linkedResourcesTitle: 'Linked Resources',
    hasHighlyCriticalSignals: 'Has highly critical signals',
    hasMediumCriticalSignals: 'Has medium critical signals',
    hasSignals: 'Has signals',
    readonlyResource: 'This resource is readonly',
    directlyLinked: 'Directly linked',
  },
  auditingOptions: {
    add: 'Add Auditing Option',
    aiGenerated: 'AI generated',
    aiGeneratedTooltip: 'The content of this attribution was generated by AI.',
    get deferred() {
      return aiReviewDemo.open;
    },
    get deferredTooltip() {
      return aiReviewDemo.openExplanation;
    },
    get humanModified() {
      return aiReviewDemo.edited;
    },
    humanModifiedTooltip:
      'The AI-generated content of this attribution was modified by a human.',
    confidence: 'Confidence',
    confidenceOf: (value: number) => `confidence of ${value}`,
    currentlyPreferred: 'Currently Preferred',
    excludedFromNotice: 'Excluded from Notice',
    followUp: 'Needs Follow-Up',
    [Criticality.High]: 'High Criticality',
    [Criticality.Medium]: 'Medium Criticality',
    modifiedPreferred: 'Modified Previously Preferred',
    needsReview: 'Needs Review by QA',
    preselected: 'Pre-selected',
    previouslyPreferred: 'Previously Preferred',
  },
  generic: {
    unknown: 'unknown',
    noResults: 'No Results',
    invalid: 'This field contains invalid characters',
    incomplete: 'This field is required',
  },
  updateApp: {
    downloading: (percent: number) =>
      `Downloading update: ${Math.floor(percent)}%`,
    restart: 'Restart and update',
    ready: 'Update ready to install',
    downloadUpdate: 'Download update',
    downloadFailed: 'Could not start the download. Please try again.',
    restarting: 'Restarting…',
    restartFailed: 'Could not restart to install the update. Please try again.',
    retry: 'Retry',

    fetchFailed: 'Could not check for updates. Please try again later.',
    unsupportedInstallation:
      'Update checks aren’t supported for this installation.',
    unknownInstalledVersion: 'Could not determine the installed version.',
    viewReleases: 'View releases',
    loading: 'Checking for updates…',
    noUpdateAvailable: 'OpossumUI is up to date.',
    title: 'Check for Updates',
    available: (tag: string) =>
      `OpossumUI ${tag.replace(/^OpossumUI-/, '')} is available`,
    dismissed: 'Dismiss update notification',
    download: 'Download',
  },
  replaceAttributionsPopup: {
    replace: 'Replace',
    removeAttributions: (attributions: string) =>
      `This action will remove the following ${attributions}:`,
    replacement: 'The replacement will be:',
    title: 'Replace Attributions',
  },
  confirmAttributionActionPopup: {
    editableLinkedResource: 'editable linked resource',
    affectedResources: 'Affected resources',
    mixedWarning: (count: number) =>
      count === 1
        ? '1 attribution is linked to both editable and read-only resources. It will be cloned and changes will affect only the new attribution.'
        : `${count} attributions are linked to both editable and read-only resources. They will be cloned and changes will affect only the new attributions.`,
  },
  saveAttributionsPopup: {
    ariaLabel: 'confirm save popup',
    titleSave: 'Save Attributions',
    titleConfirm: 'Confirm Attributions',
    saveAttributions: ({ attributions }: { attributions: string }) =>
      `This action will save the following ${attributions} on`,
    confirmAttributions: ({ attributions }: { attributions: string }) =>
      `This action will confirm the following ${attributions} on`,
    saveGlobally: 'Save on All',
    confirmGlobally: 'Confirm on All',
    saveLocally: 'Save only on Selected',
    confirmLocally: 'Confirm only on Selected',
    save: 'Save',
    confirm: 'Confirm',
    resource: 'resource',
    saveFailure: 'Unable to save attributions.',
  },
  deleteAttributionsPopup: {
    ariaLabel: 'confirm delete popup',
    title: 'Delete Attributions',
    deleteAttributions: ({ attributions }: { attributions: string }) =>
      `This action will permanently remove the following ${attributions} from`,
    deleteGlobally: 'Delete on All',
    deleteLocally: 'Delete only on Selected',
    delete: 'Delete',
    resource: 'resource',
    mixedWarning: (count: number) =>
      count === 1
        ? '1 attribution is linked to both editable and read-only resources. It will be removed from the affected editable resources but remain on the read-only resources.'
        : `${count} attributions are linked to both editable and read-only resources. They will be removed from the affected editable resources but remain on the read-only resources.`,
  },
  filters: {
    get aiDeferred() {
      return `AI: ${aiReviewDemo.open}`;
    },
    aiGenerated: 'AI-generated attributions',
    aiHumanModified: 'AI human-modified',
    any: 'Any',
    classification: 'Classification',
    criticality: 'Criticality',
    currentlyPreferred: 'Currently Preferred',
    excludedFromNotice: 'Excluded from Notice',
    firstParty: 'First Party',
    get hasAiDeferredAttribution() {
      return `Has attribution: ${aiReviewDemo.open}`;
    },
    highConfidence: 'High Confidence',
    licenses: 'Licenses',
    incompleteCoordinates: 'Incomplete Component Coordinates',
    incompleteLegal: 'Incomplete Legal Information',
    lowConfidence: 'Low Confidence',
    modifiedPreferred: 'Modified Previously Preferred',
    needsFollowUp: 'Needs Follow-Up',
    needsReview: 'Needs Review by QA',
    notExcludedFromNotice: 'Not excluded from Notice',
    notPreSelected: 'Not pre-selected',
    preSelected: 'Pre-selected',
    previouslyPreferred: 'Previously Preferred',
    thirdParty: 'Third Party',
    unreviewed: 'Unreviewed',
    missingUrl: 'URL',
    missingPackageName: 'Component Name',
    missingPackageType: 'Component Type',
    missingPackageNamespace: 'Component Namespace',
    missingCopyright: 'Copyright',
    missingLicenseInformation: 'License Information',
    selectedMissingUrl: 'Missing URL',
    selectedMissingPackageName: 'Missing Component Name',
    selectedMissingPackageType: 'Missing Component Type',
    selectedMissingPackageNamespace: 'Missing Component Namespace',
    selectedMissingCopyright: 'Missing Copyright',
    selectedMissingLicenseInformation: 'Missing License Information',
  },
  quickfilters: {
    title: 'Quickfilters',
    titleSelected: 'Quickfilters selected',
    empty: 'No quickfilters saved yet',
    save: 'Save current filters…',
    saveHint: 'Some filters are selected — save them as a quickfilter',
    nameLabel: 'Quickfilter name',
    saveAction: 'Save',
    incompatibleWithProject:
      'Quickfilter incompatible with current project/settings',
    replacesQuickfilters: (names: string) =>
      `Applying this replaces the filters of ${names}`,
    replacesConflictingFilters: 'Applying this clears conflicting filters',
    apply: (name: string) => `Apply quickfilter ${name}`,
    delete: (name: string) => `Delete quickfilter ${name}`,
    deleteIconLabel: 'Delete quickfilter',
    edit: 'Edit quickfilters',
    finishEditing: 'Finish editing quickfilters',
    rename: (name: string) => `Rename quickfilter ${name}`,
    clearAll: 'Clear all',
    clearAllLabel: 'Clear all quickfilters',
    reorder: (name: string) => `Reorder quickfilter ${name}`,
  },
  sortings: {
    criticality: 'By Criticality',
    name: 'By Name',
    occurrence: 'By Occurrence',
    classification: 'By Classification',
  },
  resourceDetails: {
    searchTooltip: 'Search',
    sortTooltip: 'Sort',
  },
  relations: {
    children: 'On Children',
    unrelated: 'Unrelated',
    parents: 'On Parents',
    resource: 'On Resource',
  },
  reportView: {
    openInAuditView: 'Open in Audit View',
  },
  diffPopup: {
    ariaLabel: 'diff popup',
    attribution: 'Attribution',
    comparisonSides: 'Comparison sides',
    derivedPurl: 'Derived PURL',
    emptyPurl: '—',
    incomplete: 'Incomplete',
    invalidType: 'Invalid type',
    title: 'Compare',
    compareWith: 'Compare with',
    saveChanges: 'Save changes',
    undoChanges: 'Undo changes',
    copyLeftToRight: 'Copy left value to right',
    copyRightToLeft: 'Copy right value to left',
    emptyField: 'Empty',
    readOnly: 'Read-only',
    signal: 'Signal',
    unsavedChanges: 'Unsaved changes',
    undoAuditingChanges: (label: string) => `Undo auditing changes on ${label}`,
    undoField: (field: string, label: string) => `Undo ${field} on ${label}`,
    restoreField: (value: string, label: string) =>
      `Restore ${value} on ${label}`,
  },
  errorBoundary: {
    outdatedAppVersion:
      'This might be caused by an outdated version of the app. Make sure you are using the newest version of the app to open the file.',
    unexpectedError: "We're sorry, an unexpected error occurred!",
    relaunch: 'Relaunch App',
    quit: 'Quit App',
  },
  importDialog: {
    title: (fileFormat: FileFormatInfo) => `Import ${fileFormat.name} file`,
    explanationText: [
      'OpossumUI will convert the selected file into a new Opossum file.',
      'All changes made to the project in OpossumUI will be saved in this Opossum file.',
    ],
    importIntoCurrentProject: 'Import into current project',
    currentProjectWarning:
      'The current project will be backed up before importing.',
    inputFilePath: {
      label: (fileFormat: FileFormatInfo) =>
        `File to import (${fileFormat.extensions.map((ext) => `.${ext}`).join('/')})`,
      selectLabel: (fileFormat: FileFormatInfo) =>
        `Select file to import (${fileFormat.extensions.map((ext) => `.${ext}`).join('/')})`,
    },
    opossumFilePath: {
      label: 'Opossum file save location',
      selectLabel: 'Select Opossum file save location',
    },
  },
  mergeOpossumFilesDialog: {
    mergeIntoCurrentProject: 'Merge into current project',
    deleteSplitFilesAfterMerge: (count: number) =>
      `Delete ${count === 0 ? '' : count} split file${count === 1 ? '' : 's'} after successful merge`,
    title: 'Merge split Opossum files',
    titleForCurrentFile: 'Merge split files into current file',
    explanationText:
      'Select split Opossum files and an output location to merge them.',
    explanationTextForCurrentFile:
      'Select the split Opossum files to merge into the currently open file.',
    filesToMerge: 'Files to merge',
    currentFile: 'Current file',
    addSplitFiles: 'Add split files…',
    removeSplitFile: (filePath: string) => `Remove ${filePath}`,
    mergeIgnoringReadonlyResourceOutputConflicts: 'Merge anyway',
    readonlyResourceOutputConflictWarning:
      'Readonly resource outputs conflict. Merging anyway uses the output from the first file for the conflicting paths.',
    noReadonlyPathsWarning:
      'The current project has not been split, so merging is not possible.',
    outputFilePath: {
      label: 'Merged Opossum file location',
      selectLabel: 'Select merged Opossum file location',
    },
  },
  splitDialog: {
    title: 'Split Opossum file',
    explanationText:
      'Create a separate Opossum file for collaborative work. Selected resources will become readonly in the currently open Opossum file.',
    resourcePicker: {
      collapse: (path: string) => `collapse ${path}`,
      expand: (path: string) => `expand ${path}`,
      explanationText:
        'Select the resources that will be editable in the new Opossum file.',
      loadingResources: 'Loading resources…',
      noResourcesSelected: 'No resources selected',
    },
    destinationPath: {
      label: 'New Opossum file location',
      selectLabel: 'Select new Opossum file save location',
    },
    create: 'Split',
    inProgress: 'Splitting Opossum file…',
    success: 'Opossum file split successfully.',
  },
  backendError: {
    inputFileDoesNotExist: 'Input file does not exist',
    inputFilePermissionError: 'Permission error: cannot read input file',
    fileConverterExecutionFailed: (fileTypeName: string) =>
      `Unable to execute the Opossum file converter for ${fileTypeName} input files`,
    inputFileInvalid: (fileTypeName: string) =>
      `Input file is not a valid ${fileTypeName} file`,
    opossumFileNotSelected: 'No .opossum save location selected',
    opossumFileWrongExtension: 'Output file name must have .opossum extension',
    opossumFileDirectoryDoesNotExist: 'Output directory does not exist',
    opossumFilePermissionError:
      'Permission error: cannot write to output directory',
    noOpenFileToMergeInto: 'No open file to merge into',
    cantCreateBackup: 'Unable to create backup of currently open Opossum file',
  },
  topBar: {
    openFile: {
      ariaLabel: 'open file icon',
      toolTipTitle: 'open file',
    },
    audit: 'Audit',
    report: 'Report',
    aiReview: 'AI Review',
    switchableProgressBar: {
      selectAriaLabel: 'ProgressBar Switcher',
      aiBar: {
        selectLabel: 'AI Review',
        ariaLabel: 'Progress bar for AI review',
        intro: 'AI attributions',
        status: 'AI status',
        get nonDeferred() {
          return aiReviewDemo.withoutOpen;
        },
        get deferred() {
          return aiReviewDemo.open;
        },
        unmodified: 'Unmodified',
        get humanModified() {
          return aiReviewDemo.edited;
        },
        needsManualInput: 'Needs manual input',
        navigationHint:
          'Click the bar to jump to the next item needing manual input.',
        completed: 'No items need manual input.',
      },
      attributionBar: {
        intro: 'Number of files',
        selectLabel: 'Attributions',
        ariaLabel: 'Progress bar for attribution progress',
        filesWithManualAttribution: 'with attributions',
        filesWithOnlyPreSelectedAttribution:
          'with only pre-selected attributions',
        filesWithOnlyExternalAttribution: 'with only signals',
        filesWithNeitherAttributionsOrSignals:
          'with neither attributions or signals',
      },
      criticalityBar: {
        intro: 'Number of resources with signals and no attributions',
        selectLabel: 'Criticalities',
        ariaLabel: 'Progress bar for to be handled critical signals',
        filesWithHighlyCriticalSignals: 'containing highly critical signals',
        filesWithMediumCriticalSignals: 'containing medium critical signals',
        filesWithOnlyNonCriticalSignals: 'containing only non-critical signals',
      },
      classificationBar: {
        intro: 'Number of resources with signals and no attributions',
        selectLabel: 'Classifications',
        ariaLabel: 'Progress bar for to be handled classifications',
        containingClassification: 'containing classification',
        withoutClassification: 'without classification',
      },
    },
  },
} as const;
