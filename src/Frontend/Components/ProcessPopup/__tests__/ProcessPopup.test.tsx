// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import type { IpcRendererEvent } from 'electron';
import { noop } from 'lodash-es';
import { useState } from 'react';

import { AllowedFrontendChannels } from '../../../../shared/ipc-channels';
import type { ElectronAPI } from '../../../../shared/shared-types';
import { text } from '../../../../shared/text';
import { faker } from '../../../../testing/Faker';
import { PopupType } from '../../../enums/enums';
import { setUserSetting } from '../../../state/actions/user-settings-actions/user-settings-actions';
import {
  closePopup,
  openPopup,
} from '../../../state/actions/view-actions/view-actions';
import { getOpenPopup } from '../../../state/selectors/view-selector';
import { getParsedInputFileEnrichedWithTestData } from '../../../test-helpers/general-test-helpers';
import { renderComponent } from '../../../test-helpers/render';
import { Dialog } from '../../Dialog/dialog';
import { GlobalPopup } from '../../GlobalPopup/GlobalPopup';
import { ProcessPopup } from '../ProcessPopup';

type Listener = (event: IpcRendererEvent, ...args: Array<unknown>) => void;

const electronAPI: {
  events: Partial<Record<AllowedFrontendChannels, Listener>>;
  on: (channel: AllowedFrontendChannels, listener: Listener) => () => void;
  send: (channel: AllowedFrontendChannels, ...args: Array<unknown>) => void;
  setFrontendDialogState: ElectronAPI['setFrontendDialogState'];
  api: ElectronAPI['api'];
} = {
  events: {},
  on(channel: AllowedFrontendChannels, listener: Listener): () => void {
    this.events[channel] = listener;
    return noop;
  },
  send(channel: AllowedFrontendChannels, ...args: Array<unknown>): void {
    this.events[channel]?.({} as IpcRendererEvent, ...args);
  },
  setFrontendDialogState: vi.fn(),
  api: window.electronAPI.api,
};

function simulateMessageFromBackend(
  message: string,
  level: 'info' | 'warn' | 'error' = 'info',
  date: Date = faker.date.recent(),
) {
  act(() =>
    electronAPI.send(AllowedFrontendChannels.ProcessingStateChanged, {
      type: 'ProcessingStateUpdated',
      date,
      message,
      level,
    }),
  );
}

function simulateBackendProcessingStarted() {
  act(() =>
    electronAPI.send(AllowedFrontendChannels.ProcessingStateChanged, {
      type: 'ProcessingStarted',
    }),
  );
}

function simulateBackendProcessingDone() {
  act(() =>
    electronAPI.send(AllowedFrontendChannels.ProcessingStateChanged, {
      type: 'ProcessingDone',
    }),
  );
}

function WorkflowDialogs() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>open workflow dialog</button>
      <button onClick={() => setOpen(false)}>close workflow dialog</button>
      <Dialog open={open} dialogId="other-workflow-dialog">
        workflow dialog
      </Dialog>
    </>
  );
}

describe('ProcessPopup', () => {
  beforeEach(() => {
    electronAPI.events = {};
    global.window.electronAPI = electronAPI as unknown as ElectronAPI;
  });

  it('renders no dialog when processing is false', async () => {
    await renderComponent(<ProcessPopup />);

    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();
  });

  it('renders on top of another popup while processing', async () => {
    const message = faker.lorem.sentence();
    await renderComponent(<ProcessPopup />, {
      actions: [openPopup(PopupType.ProjectMetadataPopup)],
    });

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(message);

    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(electronAPI.setFrontendDialogState).not.toHaveBeenLastCalledWith({
      anyDialogOpen: true,
      activityActive: false,
    });
  });

  it.each([false, true])(
    'coordinates progress presentation with notes opened first: %s',
    async (openNotesFirst) => {
      const { store } = await renderComponent(
        <>
          <GlobalPopup />
          <ProcessPopup />
        </>,
        {
          actions: openNotesFirst ? [openPopup(PopupType.WhatsNewPopup)] : [],
        },
      );

      if (!openNotesFirst) {
        simulateBackendProcessingStarted();
        await act(() => store.dispatch(openPopup(PopupType.WhatsNewPopup)));
      } else {
        simulateBackendProcessingStarted();
      }

      await waitFor(() =>
        expect(screen.getByRole('dialog')).toHaveTextContent(
          text.whatsNew.title,
        ),
      );
      expect(screen.queryByText(text.processPopup.title) !== null).toBe(
        !openNotesFirst,
      );

      simulateBackendProcessingDone();
      await waitFor(() =>
        expect(screen.getByRole('dialog')).toHaveTextContent(
          text.whatsNew.title,
        ),
      );
      expect(getOpenPopup(store.getState())?.popup).toBe(
        PopupType.WhatsNewPopup,
      );
    },
  );

  it('waits for notes to close when another popup covers it', async () => {
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      { actions: [openPopup(PopupType.WhatsNewPopup)] },
    );

    simulateBackendProcessingStarted();
    act(() => {
      store.dispatch(openPopup(PopupType.ProjectMetadataPopup));
    });

    expect(screen.getByRole('dialog')).toHaveTextContent('Project Metadata');
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });
    expect(screen.getByRole('dialog')).toHaveTextContent(text.whatsNew.title);
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });
    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();
  });

  it('clears waiting progress when processing completes under notes', async () => {
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      { actions: [openPopup(PopupType.WhatsNewPopup)] },
    );

    simulateBackendProcessingStarted();
    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: true,
        activityActive: true,
      }),
    );
    simulateBackendProcessingDone();
    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: true,
        activityActive: false,
      }),
    );

    simulateBackendProcessingStarted();
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();
    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });

    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();
  });

  it('keeps presented progress mounted underneath a new reference view', async () => {
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
    );

    simulateBackendProcessingStarted();
    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();

    act(() => {
      store.dispatch(openPopup(PopupType.WhatsNewPopup));
    });
    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();
    expect(screen.getByText(text.whatsNew.title)).toBeInTheDocument();

    simulateBackendProcessingDone();
    await waitFor(() =>
      expect(
        screen.queryByText(text.processPopup.title),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText(text.whatsNew.title)).toBeInTheDocument();
  });

  it('waits until every reference dialog closes before presenting progress', async () => {
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      {
        actions: [
          openPopup(PopupType.WhatsNewPopup),
          openPopup(PopupType.ProjectMetadataPopup),
        ],
      },
    );

    simulateBackendProcessingStarted();
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });
    expect(screen.getByRole('dialog')).toHaveTextContent(text.whatsNew.title);
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });
    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();
  });

  it('waits for project metadata before presenting progress', async () => {
    const processingMessage = faker.lorem.sentence();
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      { actions: [openPopup(PopupType.ProjectMetadataPopup)] },
    );

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(processingMessage);
    expect(screen.getByRole('dialog')).toHaveTextContent('Project Metadata');
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });
    expect(screen.getByText(text.processPopup.title)).toBeInTheDocument();
    expect(screen.getByText(processingMessage)).toBeInTheDocument();
  });

  it('shows every processing message', async () => {
    const firstMessage = faker.lorem.sentence();
    const secondMessage = faker.lorem.sentence();
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(firstMessage);
    simulateMessageFromBackend(secondMessage);

    expect(screen.getByText(firstMessage)).toBeInTheDocument();
    expect(screen.getByText(secondMessage)).toBeInTheDocument();
  });

  it('closes after processing has completed', async () => {
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateBackendProcessingDone();

    expect(
      screen.queryByText(text.processPopup.finishedWithErrorsTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();
  });

  it('closes after processing has completed without warnings or errors', async () => {
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(faker.lorem.sentence());
    simulateBackendProcessingDone();

    expect(
      screen.queryByText(text.processPopup.finishedWithErrorsTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();
  });

  it.each([
    ['warn', text.processPopup.finishedWithWarningsTitle],
    ['error', text.processPopup.finishedWithErrorsTitle],
  ] as const)(
    'stays open after processing completed with a %s entry until dismissed',
    async (level, expectedFinishedTitle) => {
      const message = faker.lorem.sentence();
      await renderComponent(<ProcessPopup />);

      simulateBackendProcessingStarted();
      simulateMessageFromBackend(message, level);
      simulateBackendProcessingDone();

      expect(screen.getByText(expectedFinishedTitle)).toBeVisible();
      expect(screen.getByText(message)).toBeVisible();

      await userEvent.click(screen.getByTestId('close-progress-dialog-button'));

      expect(screen.queryByText(expectedFinishedTitle)).not.toBeVisible();
    },
  );

  it('shows a focused list of warnings and errors once processing completed', async () => {
    const infoMessage = faker.lorem.sentence();
    const warningMessage = faker.lorem.sentence();
    const errorMessage = faker.lorem.sentence();
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(infoMessage);
    simulateMessageFromBackend(warningMessage, 'warn');
    simulateMessageFromBackend(errorMessage, 'error');
    expect(screen.getByText(infoMessage)).toBeVisible();

    simulateBackendProcessingDone();

    expect(screen.getByText(warningMessage)).toBeVisible();
    expect(screen.getByText(errorMessage)).toBeVisible();
    expect(screen.queryByText(infoMessage)).not.toBeInTheDocument();
  });

  it('shows no timestamps while processing', async () => {
    const message = faker.lorem.sentence();
    const messageDate = new Date('2026-12-17T10:11:12.345Z');
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(message, 'info', messageDate);

    expect(screen.getByText(message)).toBeVisible();
    expect(
      screen.queryByText(dayjs(messageDate).format('HH:mm:ss.SSS')),
    ).not.toBeInTheDocument();
  });

  it('shows only warnings without timestamps once processing completed', async () => {
    const infoMessage = faker.lorem.sentence();
    const warningMessage = faker.lorem.sentence();
    const infoDate = new Date('2026-12-17T10:11:12.345Z');
    const warningDate = new Date('2026-12-17T10:11:13.345Z');
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(infoMessage, 'info', infoDate);
    simulateMessageFromBackend(warningMessage, 'warn', warningDate);
    simulateBackendProcessingDone();

    expect(screen.getByText(warningMessage)).toBeVisible();
    expect(screen.queryByText(infoMessage)).not.toBeInTheDocument();
    expect(
      screen.queryByText(dayjs(warningDate).format('HH:mm:ss.SSS')),
    ).not.toBeInTheDocument();
  });

  it('shows the full log with timestamps after selecting Show full log', async () => {
    const infoMessage = faker.lorem.sentence();
    const warningMessage = faker.lorem.sentence();
    const infoDate = new Date('2026-12-17T10:11:12.345Z');
    const warningDate = new Date('2026-12-17T10:11:13.345Z');
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(infoMessage, 'info', infoDate);
    simulateMessageFromBackend(warningMessage, 'warn', warningDate);
    simulateBackendProcessingDone();

    await userEvent.click(screen.getByTestId('toggle-full-log-button'));

    expect(screen.getByText(infoMessage)).toBeVisible();
    expect(screen.getByText(warningMessage)).toBeVisible();
    expect(
      screen.getByText(dayjs(infoDate).format('HH:mm:ss.SSS')),
    ).toBeVisible();
    expect(
      screen.getByText(dayjs(warningDate).format('HH:mm:ss.SSS')),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: text.processPopup.hideFullLog }),
    ).toBeVisible();

    await userEvent.click(screen.getByTestId('toggle-full-log-button'));

    expect(screen.queryByText(infoMessage)).not.toBeInTheDocument();
    expect(
      screen.queryByText(dayjs(infoDate).format('HH:mm:ss.SSS')),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: text.processPopup.showFullLog }),
    ).toBeVisible();
  });

  it('shows a warning that occurred under a reference dialog after it closes', async () => {
    const message = faker.lorem.sentence();
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      { actions: [openPopup(PopupType.WhatsNewPopup)] },
    );

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(message, 'warn');
    expect(screen.queryByText(text.processPopup.title)).not.toBeInTheDocument();

    simulateBackendProcessingDone();
    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeInTheDocument();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });

    expect(
      screen.getByText(text.processPopup.finishedWithWarningsTitle),
    ).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();

    await userEvent.click(screen.getByTestId('close-progress-dialog-button'));

    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();
  });

  it('presents progress on top of an open workflow dialog while processing', async () => {
    const message = faker.lorem.sentence();
    await renderComponent(
      <>
        <ProcessPopup />
        <WorkflowDialogs />
      </>,
    );
    await userEvent.click(screen.getByText('open workflow dialog'));

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(message);

    expect(screen.getByText(text.processPopup.title)).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.getByText('workflow dialog')).toBeVisible();
  });

  it('yields a finished warning to an open workflow dialog and presents after it closes', async () => {
    const message = faker.lorem.sentence();
    await renderComponent(
      <>
        <ProcessPopup />
        <WorkflowDialogs />
      </>,
    );
    await userEvent.click(screen.getByText('open workflow dialog'));

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(message, 'warn');
    simulateBackendProcessingDone();
    await waitFor(() =>
      expect(screen.getByText('workflow dialog')).toBeVisible(),
    );

    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();

    await userEvent.click(screen.getByText('close workflow dialog'));

    expect(
      screen.getByText(text.processPopup.finishedWithWarningsTitle),
    ).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();

    await userEvent.click(screen.getByTestId('close-progress-dialog-button'));

    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();
  });

  it('closes a following successful run after being dismissed once', async () => {
    await renderComponent(<ProcessPopup />);

    simulateBackendProcessingStarted();
    simulateMessageFromBackend(faker.lorem.sentence(), 'warn');
    simulateBackendProcessingDone();
    expect(
      screen.getByText(text.processPopup.finishedWithWarningsTitle),
    ).toBeVisible();
    await userEvent.click(screen.getByTestId('close-progress-dialog-button'));
    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();

    simulateBackendProcessingStarted();
    simulateBackendProcessingDone();

    expect(
      screen.queryByText(text.processPopup.finishedWithWarningsTitle),
    ).not.toBeVisible();
  });

  it('does not open statistics when generic processing completes', async () => {
    const { store } = await renderComponent(<ProcessPopup />, {
      actions: [setUserSetting({ showProjectStatistics: true })],
    });

    simulateBackendProcessingStarted();
    simulateBackendProcessingDone();

    expect(getOpenPopup(store.getState())).toBeNull();
  });

  it('keeps menus disabled while statistics loads after processing', async () => {
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      { data: getParsedInputFileEnrichedWithTestData({}) },
    );

    simulateBackendProcessingStarted();
    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: true,
        activityActive: true,
      }),
    );
    vi.mocked(electronAPI.setFrontendDialogState).mockClear();

    let resolveStatisticsRequests!: () => void;
    const statisticsRequestsPending = new Promise<void>((resolve) => {
      resolveStatisticsRequests = resolve;
    });
    const api = vi.mocked(electronAPI.api);
    const originalApiImplementation = api.getMockImplementation();
    if (!originalApiImplementation) {
      throw new Error('Expected backend API integration to be initialized');
    }
    api.mockImplementation(async (command, params) => {
      if (
        command === 'manualAttributionStatistics' ||
        command === 'externalAttributionStatistics' ||
        command === 'licenseTable'
      ) {
        await statisticsRequestsPending;
      }
      return originalApiImplementation(command, params);
    });

    act(() => {
      electronAPI.send(AllowedFrontendChannels.ProcessingStateChanged, {
        type: 'ProcessingDone',
      });
      store.dispatch(openPopup(PopupType.ProjectStatisticsPopup));
    });

    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(await screen.findByRole('status')).toHaveTextContent(
      text.projectStatisticsPopup.loading,
    );
    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: true,
        activityActive: false,
      }),
    );

    resolveStatisticsRequests();
    await screen.findByText(
      text.projectStatisticsPopup.charts.attributionProperties.title,
    );
    api.mockImplementation(originalApiImplementation);
    expect(electronAPI.setFrontendDialogState).toHaveBeenCalled();

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });

    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: false,
        activityActive: false,
      }),
    );
  });

  it('resumes menu updates when a global popup closes during processing', async () => {
    const { store } = await renderComponent(
      <>
        <GlobalPopup />
        <ProcessPopup />
      </>,
      { data: getParsedInputFileEnrichedWithTestData({}) },
    );

    simulateBackendProcessingStarted();
    act(() => {
      store.dispatch(openPopup(PopupType.ProjectStatisticsPopup));
    });
    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: true,
        activityActive: true,
      }),
    );

    act(() => {
      store.dispatch(
        closePopup(store.getState().viewState.popupInfo.at(-1)!.id),
      );
    });
    expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
      anyDialogOpen: true,
      activityActive: true,
    });

    simulateBackendProcessingDone();

    await waitFor(() =>
      expect(electronAPI.setFrontendDialogState).toHaveBeenLastCalledWith({
        anyDialogOpen: false,
        activityActive: false,
      }),
    );
  });
});
