// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
// Demo copy lives here so terminology experiments need only one edit.
import {
  type AiReviewFields,
  type Attributions,
  Criticality,
} from './shared-types';

const withoutOpen = 'No outstanding concerns';

export const terminology = {
  questions: {
    edited: 'Edited',
    open: 'Unverified',
    action: 'Verify',
    completed: 'Verified',
    reopen: 'Undo verification',
    withoutOpen,
    openExplanation:
      'The AI flagged missing or uncertain information that needs verification.',
  },
  attention: {
    edited: 'Modified',
    open: 'Needs attention',
    action: 'Mark as checked',
    completed: 'Checked',
    reopen: 'Mark as needing attention',
    withoutOpen,
    openExplanation:
      'The AI flagged missing or uncertain information in this field.',
  },
  confirmation: {
    edited: 'Edited',
    open: 'AI unsure',
    action: 'Confirm',
    completed: 'Confirmed',
    reopen: 'Undo confirmation',
    withoutOpen,
    openExplanation: 'The AI could not confidently determine this field.',
  },
  humanReview: {
    edited: 'Modified',
    open: 'Needs human review',
    action: 'Mark as reviewed',
    completed: 'Reviewed',
    reopen: 'Mark as needing human review',
    withoutOpen,
    openExplanation:
      'The AI flagged missing or uncertain information for a human to review.',
  },
};

export type TerminologyOption = keyof typeof terminology;
export const exampleAttributions: Attributions = Object.fromEntries(
  Object.entries(terminology).map(([key, option]) => [
    `example-${key}`,
    {
      id: `example-${key}`,
      packageName: `Example: ${option.open}`,
      packageVersion: '1.0.0',
      licenseName: 'MIT',
      copyright: 'Copyright Example Authors',
      criticality: Criticality.None,
      aiStatus: { deferred: true, humanModified: true },
    },
  ]),
);

export const exampleFields: AiReviewFields = {
  packageVersion: { value: '1.0.0' },
  licenseName: {
    value: 'MIT',
    deferred: true,
    reason: 'Package metadata says MIT, but no license file was found.',
  },
  copyright: {
    value: '',
    reason: 'The missing copyright was checked and supplied by a human.',
  },
  url: {
    deferred: true,
    reason: 'No project URL could be determined.',
  },
};

export const exampleResolvedFields: Array<keyof AiReviewFields> = [
  'packageVersion',
  'copyright',
];

let selectedTerminology: TerminologyOption = 'questions';
const listeners = new Set<() => void>();

export function getTerminologyOption() {
  return selectedTerminology;
}

export function setTerminologyOption(option: TerminologyOption) {
  selectedTerminology = option;
  listeners.forEach((listener) => listener());
}

export function subscribeToTerminology(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const aiReviewDemo = {
  humanStateColor: '#d8c4ee',
  get open() {
    return terminology[selectedTerminology].open;
  },
  get action() {
    return terminology[selectedTerminology].action;
  },
  get completed() {
    return terminology[selectedTerminology].completed;
  },
  get reopen() {
    return terminology[selectedTerminology].reopen;
  },
  get withoutOpen() {
    return terminology[selectedTerminology].withoutOpen;
  },
  get openExplanation() {
    return terminology[selectedTerminology].openExplanation;
  },
  get aiGenerated() {
    return selectedTerminology === 'humanReview' ? 'AI generated' : 'AI';
  },
  get edited() {
    return terminology[selectedTerminology].edited;
  },
  completedUnchangedExplanation: 'AI value checked and accepted unchanged.',
  completedEditedExplanation: 'Value edited by a human and checked.',
};
