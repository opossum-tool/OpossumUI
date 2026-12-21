// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiButton from '@mui/material/Button';
import MuiDialogActions from '@mui/material/DialogActions';
import MuiDialogTitle from '@mui/material/DialogTitle';
import { useEffect, useState } from 'react';

import { text } from '../../../shared/text';
import { useProcessingStatusUpdated } from '../../util/use-processing-status-updated';
import { Dialog } from '../Dialog/dialog';
import { useProgressPresentation } from '../Dialog/use-progress-presentation';
import { DialogContent, GridLogDisplay } from './ProcessPopup.style';

const PROCESS_POPUP_DIALOG_ID = 'process-popup';

export function ProcessPopup() {
  const { processingStatusUpdatedEvents, processing } =
    useProcessingStatusUpdated();
  const hasWarningsOrErrors = processingStatusUpdatedEvents.some(
    (event) => event.level !== 'info',
  );
  const hasErrors = processingStatusUpdatedEvents.some(
    (event) => event.level === 'error',
  );
  const [dismissed, setDismissed] = useState(false);
  const [showCompleteLogs, setShowCompleteLogs] = useState(false);

  useEffect(() => {
    if (processing) {
      setDismissed(false);
      setShowCompleteLogs(false);
    }
  }, [processing]);

  const presentProgress = useProgressPresentation(
    processing,
    !processing && hasWarningsOrErrors && !dismissed,
    PROCESS_POPUP_DIALOG_ID,
  );
  const title = processing
    ? text.processPopup.title
    : hasErrors
      ? text.processPopup.finishedWithErrorsTitle
      : text.processPopup.finishedWithWarningsTitle;

  return (
    <Dialog
      open={presentProgress}
      dialogId={PROCESS_POPUP_DIALOG_ID}
      fullWidth
      aria-label={title}
      data-testid={'progress-dialog'}
    >
      <MuiDialogTitle>{title}</MuiDialogTitle>
      {renderDialogContent()}
      {renderDialogActions()}
    </Dialog>
  );

  function renderDialogContent() {
    const presentedEvents =
      processing || showCompleteLogs
        ? processingStatusUpdatedEvents
        : processingStatusUpdatedEvents.filter(
            (event) => event.level !== 'info',
          );
    return (
      <DialogContent>
        {presentedEvents.map((log, index) => (
          <GridLogDisplay
            key={index}
            log={log}
            isInProgress={processing && index === presentedEvents.length - 1}
            showDate={!processing && showCompleteLogs}
          />
        ))}
      </DialogContent>
    );
  }

  function renderDialogActions() {
    if (processing) {
      return undefined;
    }
    return (
      <MuiDialogActions>
        <MuiButton
          onClick={() => setShowCompleteLogs((show) => !show)}
          aria-label={
            showCompleteLogs
              ? text.processPopup.hideFullLog
              : text.processPopup.showFullLog
          }
          data-testid={'toggle-full-log-button'}
        >
          {showCompleteLogs
            ? text.processPopup.hideFullLog
            : text.processPopup.showFullLog}
        </MuiButton>
        <MuiButton
          onClick={() => setDismissed(true)}
          aria-label={text.processPopup.close}
          data-testid={'close-progress-dialog-button'}
        >
          {text.processPopup.close}
        </MuiButton>
      </MuiDialogActions>
    );
  }
}
