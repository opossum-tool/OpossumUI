// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useId, useState } from 'react';

import {
  useDialogRegistration,
  useDialogRegistrySnapshot,
} from './dialog-provider';

export function useProgressPresentation(
  processing: boolean,
  keepOpen = false,
  ownDialogId?: string,
): boolean {
  const { registerActivity, unregisterActivity } = useDialogRegistration();
  const { referenceDialogOpen, openDialogs } = useDialogRegistrySnapshot();
  const activityId = useId();
  const otherDialogOpen = openDialogs.some(
    (openDialog) => openDialog.id !== ownDialogId,
  );
  const [presented, setPresented] = useState(false);

  useEffect(() => {
    if (processing) {
      registerActivity(activityId);
      return () => unregisterActivity(activityId);
    }
    unregisterActivity(activityId);
    return undefined;
  }, [activityId, processing, registerActivity, unregisterActivity]);

  useEffect(() => {
    if (referenceDialogOpen) {
      return;
    }
    if (processing) {
      setPresented(true);
    } else if (keepOpen && !otherDialogOpen) {
      setPresented(true);
    } else {
      setPresented(false);
    }
  }, [keepOpen, otherDialogOpen, processing, referenceDialogOpen]);

  return (processing || keepOpen) && presented;
}
