// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import CompareIcon from '@mui/icons-material/Compare';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import DeleteIcon from '@mui/icons-material/Delete';
import SaveIcon from '@mui/icons-material/Save';
import UndoIcon from '@mui/icons-material/Undo';
import MuiTooltip from '@mui/material/Tooltip';

import { text } from '../../../shared/text';
import {
  Container,
  Fab,
} from '../AttributionDetails/ButtonRow/ButtonRow.style';

const buttons = [
  { label: text.attributionColumn.save, icon: <SaveIcon />, disabled: true },
  { label: text.attributionColumn.compareToOriginal, icon: <CompareIcon /> },
  { label: text.attributionColumn.compareWith, icon: <CompareArrowsIcon /> },
  { label: text.attributionColumn.delete, icon: <DeleteIcon /> },
  { label: text.attributionColumn.revert, icon: <UndoIcon />, disabled: true },
];

export function ExampleAttributionButtons() {
  return (
    <Container>
      {buttons.map(({ label, icon, disabled }) => (
        <MuiTooltip key={label} title={label} disableInteractive>
          <span>
            <Fab
              aria-label={label}
              size="small"
              color="secondary"
              disabled={disabled}
            >
              {icon}
            </Fab>
          </span>
        </MuiTooltip>
      ))}
    </Container>
  );
}
