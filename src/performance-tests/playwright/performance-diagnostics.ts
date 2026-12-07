// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import type { ConsoleMessage, Page, TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';

const CAPTURE_TIMEOUT_MS = 5000;
const MAX_RENDERER_LOG_ENTRIES = 200;
const MAX_RENDERER_MESSAGE_LENGTH = 4000;

type ScenarioPhase = 'setup' | 'execute' | 'trace-finalization' | 'teardown';

export class PerformanceDiagnostics {
  private readonly rendererLogs: Array<string> = [];
  private droppedLogEntries = 0;

  constructor(
    private readonly window: Page,
    private readonly testInfo: TestInfo,
  ) {
    window.on('console', this.onConsole);
    window.on('pageerror', this.onPageError);
    window.on('crash', this.onCrash);
    window.on('close', this.onClose);
  }

  async runPhase(
    scenario: string,
    phase: ScenarioPhase,
    action: () => Promise<void>,
  ): Promise<void> {
    try {
      await action();
    } catch (error) {
      await this.captureFailure(scenario, phase, error);
      throw error;
    }
  }

  async dispose(): Promise<void> {
    this.window.off('console', this.onConsole);
    this.window.off('pageerror', this.onPageError);
    this.window.off('crash', this.onCrash);
    this.window.off('close', this.onClose);
    if (this.rendererLogs.length) {
      await this.bestEffort([
        this.writeAttachment('renderer.log', this.renderLogs(), 'text/plain'),
      ]);
    }
  }

  private readonly onConsole = (message: ConsoleMessage): void => {
    if (message.type() === 'error') {
      const { url, lineNumber, columnNumber } = message.location();
      this.record(
        'console.error',
        `${message.text()}\n${url}:${lineNumber}:${columnNumber}`,
      );
    }
  };

  private readonly onPageError = (error: Error): void => {
    this.record('pageerror', error.stack ?? error.message);
  };

  private readonly onCrash = (): void => {
    this.record('crash', 'Renderer crashed');
  };

  private readonly onClose = (): void => {
    this.record('close', 'Renderer closed');
  };

  private record(event: string, message: string): void {
    if (this.rendererLogs.length === MAX_RENDERER_LOG_ENTRIES) {
      this.rendererLogs.shift();
      this.droppedLogEntries += 1;
    }
    this.rendererLogs.push(
      `${new Date().toISOString()} [${event}] ${message.slice(0, MAX_RENDERER_MESSAGE_LENGTH)}`,
    );
  }

  private renderLogs(): string {
    return [
      `Older entries dropped: ${this.droppedLogEntries}`,
      ...this.rendererLogs,
    ].join('\n');
  }

  private async captureFailure(
    scenario: string,
    phase: ScenarioPhase,
    error: unknown,
  ): Promise<void> {
    const prefix = `failure.${scenario}.${phase}`;
    await this.bestEffort([
      this.writeAttachment(
        `${prefix}.json`,
        JSON.stringify(
          {
            scenario,
            phase,
            repeatIndex: this.testInfo.repeatEachIndex,
            capturedAt: new Date().toISOString(),
            error:
              error instanceof Error
                ? (error.stack ?? error.message)
                : String(error),
          },
          null,
          2,
        ),
        'application/json',
      ),
      this.captureScreenshot(`${prefix}.png`),
      this.captureSnapshot(`${prefix}.aria.yml`),
      this.writeAttachment(
        `${prefix}.renderer.log`,
        this.renderLogs(),
        'text/plain',
      ),
    ]);
  }

  private async captureScreenshot(name: string): Promise<void> {
    const screenshot = await this.window.screenshot({
      timeout: CAPTURE_TIMEOUT_MS,
    });
    await this.writeAttachment(name, screenshot, 'image/png');
  }

  private async captureSnapshot(name: string): Promise<void> {
    const snapshot = await this.window
      .locator('body')
      .ariaSnapshot({ timeout: CAPTURE_TIMEOUT_MS });
    await this.writeAttachment(name, snapshot, 'text/yaml');
  }

  private async writeAttachment(
    name: string,
    body: string | Buffer,
    contentType: string,
  ): Promise<void> {
    const path = this.testInfo.outputPath(name);
    await fs.writeFile(path, body);
    await this.testInfo.attach(name, { path, contentType });
  }

  private async bestEffort(captures: Array<Promise<void>>): Promise<void> {
    const results = await Promise.allSettled(captures);
    for (const result of results) {
      if (result.status === 'rejected') {
        console.warn(
          'Performance diagnostic capture failed:',
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason),
        );
      }
    }
  }
}
