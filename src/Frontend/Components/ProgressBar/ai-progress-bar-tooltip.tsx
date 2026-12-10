// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import CircleIcon from '@mui/icons-material/Circle';
import Box from '@mui/material/Box';

import { text } from '../../../shared/text';
import { Sizing } from '../../shared-styles';
import type { AiProgressBarSteps } from './ProgressBar.util';

const aiText = text.topBar.switchableProgressBar.aiBar;

export function AiProgressBarTooltip({ steps }: { steps: AiProgressBarSteps }) {
  const pendingCount = steps.needsReview.count;
  const formatCount = (count: number) => new Intl.NumberFormat().format(count);
  const rows = Object.entries(steps) as Array<
    [keyof AiProgressBarSteps, AiProgressBarSteps[keyof AiProgressBarSteps]]
  >;

  return (
    <Box sx={{ whiteSpace: 'normal' }}>
      <Box sx={{ fontWeight: 'bold', mb: Sizing.Tiny }}>{aiText.intro}</Box>
      <Box sx={{ fontWeight: 'bold', mb: Sizing.Tiny }}>
        {aiText.needsHumanReview}: {formatCount(pendingCount)}
      </Box>
      <Box
        component="table"
        aria-label={aiText.intro}
        sx={{
          width: '100%',
          borderSpacing: 0,
          '& th, & td': {
            py: Sizing.Tiny,
            px: Sizing.Tiny,
            verticalAlign: 'middle',
            overflowWrap: 'anywhere',
          },
          '& thead th': { textAlign: 'left' },
          '& thead th:nth-of-type(2)': { textAlign: 'right' },
          '& tbody th': { textAlign: 'left', fontWeight: 'normal' },
          '& td': { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
        }}
      >
        <thead>
          <tr>
            <th scope="col">{aiText.status}</th>
            <th scope="col">{aiText.count}</th>
            <th scope="col">{aiText.explanation}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, step]) => (
            <tr key={key}>
              <th scope="row">{text.aiAttributionStates.labels[key]}</th>
              <td>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: Sizing.Tiny,
                  }}
                >
                  <CircleIcon
                    fontSize="inherit"
                    sx={{ color: step.color, flexShrink: 0 }}
                  />
                  <span>{formatCount(step.count)}</span>
                </Box>
              </td>
              <td style={{ textAlign: 'left' }}>
                {text.aiAttributionStates.descriptions[key]}
              </td>
            </tr>
          ))}
        </tbody>
      </Box>
      <Box sx={{ mt: Sizing.Tiny }}>
        {pendingCount ? aiText.navigationHint : aiText.completed}
      </Box>
    </Box>
  );
}
