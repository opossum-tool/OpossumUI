// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0

export async function runWithCleanup(
  title: string,
  run: () => Promise<void>,
  cleanups: Array<() => Promise<void>>,
): Promise<void> {
  const errors: Array<unknown> = [];
  for (const action of [run, ...cleanups]) {
    try {
      await action();
    } catch (error) {
      errors.push(error);
    }
  }

  if (errors.length === 1) {
    throw errors[0];
  }
  if (errors.length > 1) {
    // Playwright serializes an Error's message and stack, not AggregateError.errors.
    const details = errors
      .map((error) =>
        error instanceof Error ? (error.stack ?? error.message) : String(error),
      )
      .join('\n\n');
    throw new AggregateError(
      errors,
      `Scenario "${title}" failed:\n\n${details}`,
    );
  }
}
