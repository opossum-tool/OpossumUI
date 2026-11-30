// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiChip from '@mui/material/Chip';

import { text } from '../../../shared/text';
import { OpossumColors } from '../../shared-styles';
import { AiGeneratedIcon } from '../Icons/Icons';

export function AiReviewStateChip() {
  // Placeholder state, to be replaced with the field's actual review state.
  return (
    <MuiChip
      label={text.auditingOptions.aiGenerated}
      size="small"
      icon={<AiGeneratedIcon noTooltip />}
      sx={{ backgroundColor: OpossumColors.lightBlue }}
    />
  );
}
