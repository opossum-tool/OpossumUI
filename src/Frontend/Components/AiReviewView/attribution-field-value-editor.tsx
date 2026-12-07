// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MuiBox from '@mui/material/Box';
import MuiButtonBase from '@mui/material/ButtonBase';
import MuiPopover from '@mui/material/Popover';
import MuiTypography from '@mui/material/Typography';
import {
  type FocusEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { text } from '../../../shared/text';
import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import { aiReviewBodyClasses as classes } from './ai-review-attribution-form-body.style';
import { editorClasses } from './attribution-field-value-editor.style';
import {
  type ReviewFieldAttribute,
  ReviewFieldInput,
} from './review-field-input';

interface Props extends AttributionFormBodyProps {
  attribute: ReviewFieldAttribute;
  title: string;
  multiline?: boolean;
  presentation?: 'popover' | 'inline';
}

interface EditorState {
  anchorEl?: HTMLElement;
  restoreFocus: boolean;
}

export function AttributionFieldValueEditor({
  attribute,
  title,
  multiline = false,
  presentation = 'popover',
  packageInfo,
  onEdit,
  onUpdate,
}: Props) {
  const value = packageInfo[attribute] || '';
  const isEditable = Boolean(onEdit);
  const [editor, setEditor] = useState<EditorState>();
  const inputId = useId();
  const editorId = `${inputId}-editor`;
  const inlineEditorRef = useRef<HTMLElement>(null);
  const inlineTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreInlineFocusRef = useRef(false);
  const setInlineInputRef = useCallback((element: HTMLElement | null) => {
    element?.focus();
  }, []);
  const close = () => setEditor(undefined);

  useEffect(() => setEditor(undefined), [isEditable]);
  useEffect(() => {
    if (!editor && restoreInlineFocusRef.current) {
      restoreInlineFocusRef.current = false;
      inlineTriggerRef.current?.focus();
    }
  }, [editor]);
  useEffect(() => {
    if (!editor || presentation !== 'inline') {
      return;
    }
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!inlineEditorRef.current?.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () =>
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [editor, presentation]);

  if (presentation === 'inline' && onEdit) {
    return editor ? (
      <MuiBox
        ref={inlineEditorRef}
        onBlur={(event: FocusEvent<HTMLElement>) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            close();
          }
        }}
        onKeyDownCapture={(event: KeyboardEvent<HTMLElement>) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            restoreInlineFocusRef.current = true;
            close();
          }
        }}
      >
        <ReviewFieldInput
          id={inputId}
          inputRef={setInlineInputRef}
          attribute={attribute}
          title={title}
          packageInfo={packageInfo}
          onEdit={onEdit}
          onUpdate={onUpdate}
        />
      </MuiBox>
    ) : (
      <MuiButtonBase
        ref={inlineTriggerRef}
        type="button"
        aria-label={text.attributionForm.editField(title)}
        sx={editorClasses.trigger}
        onClick={() => setEditor({ restoreFocus: false })}
      >
        <MuiBox
          component="span"
          sx={[editorClasses.value, editorClasses.multiline]}
        >
          {value || text.aiReviewView.emptyValue}
        </MuiBox>
        <EditOutlinedIcon fontSize="small" sx={editorClasses.editIcon} />
      </MuiButtonBase>
    );
  }

  if (!onEdit) {
    return (
      <MuiBox
        component="span"
        sx={multiline ? classes.detailValue : classes.summaryValue}
      >
        {value || text.aiReviewView.emptyValue}
      </MuiBox>
    );
  }

  function openEditor(anchorEl: HTMLElement, restoreFocus: boolean) {
    setEditor({ anchorEl, restoreFocus });
  }

  return (
    <>
      <MuiButtonBase
        type="button"
        aria-label={text.attributionForm.editField(title)}
        aria-haspopup="dialog"
        aria-expanded={Boolean(editor)}
        aria-controls={editor ? editorId : undefined}
        sx={editorClasses.trigger}
        onClick={(event) => {
          event.stopPropagation();
          const anchorEl = event.currentTarget;
          const restoreFocus = event.detail === 0;
          openEditor(anchorEl, restoreFocus);
        }}
      >
        <MuiBox
          component="span"
          sx={[editorClasses.value, multiline ? editorClasses.multiline : {}]}
        >
          {value || text.aiReviewView.emptyValue}
        </MuiBox>
        <EditOutlinedIcon fontSize="small" sx={editorClasses.editIcon} />
      </MuiButtonBase>
      {editor && (
        <FieldPopoverEditor
          id={editorId}
          attribute={attribute}
          title={title}
          packageInfo={packageInfo}
          onEdit={onEdit}
          onUpdate={onUpdate}
          multiline={multiline}
          {...editor}
          onClose={close}
        />
      )}
    </>
  );
}

function FieldPopoverEditor({
  id,
  attribute,
  title,
  packageInfo,
  onEdit,
  onUpdate,
  anchorEl,
  restoreFocus,
  onClose,
}: Props &
  EditorState & {
    id: string;
    onClose: () => void;
  }) {
  const inputRef = useRef<HTMLElement | null>(null);
  const popoverInputId = useId();
  const setInputRef = (element: HTMLElement | null) => {
    inputRef.current = element;
  };
  const input = (
    <ReviewFieldInput
      id={popoverInputId}
      inputRef={setInputRef}
      attribute={attribute}
      title={title}
      packageInfo={packageInfo}
      onEdit={onEdit}
      onUpdate={onUpdate}
    />
  );

  return (
    <MuiPopover
      open
      disableAutoFocus
      disableEnforceFocus
      disableRestoreFocus={!restoreFocus}
      anchorEl={anchorEl}
      onClick={(event) => event.stopPropagation()}
      onKeyDownCapture={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        backdrop: () => ({
          invisible: true,
          'data-testid': 'attribution-field-editor-backdrop',
        }),
        paper: {
          id,
          role: 'dialog',
          'aria-labelledby': `${id}-title`,
          sx: editorClasses.panel,
        },
        transition: { onEntered: () => inputRef.current?.focus() },
      }}
    >
      <MuiTypography
        id={`${id}-title`}
        component="label"
        htmlFor={popoverInputId}
        variant="subtitle2"
        sx={{ display: 'block', mb: 2 }}
      >
        {title}
      </MuiTypography>
      {input}
    </MuiPopover>
  );
}
