import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { ISessionContext, Notification } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';
import type { Kernel } from '@jupyterlab/services';

import { COMM_TARGET, PROTOCOL_VERSIONS, parseCreate } from './protocol';
import { INotifier, NotificationRegistry } from './registry';

/**
 * How long a notification shows as a toast, in milliseconds. Errors stay
 * until they are dismissed. JupyterLab's own default is not to show a toast
 * at all, only to add the notification to the notification centre.
 */
const AUTO_CLOSE = 5000;

/** Shows notifications with JupyterLab's notification system. */
const notifier: INotifier = {
  emit: ({ message, type }) =>
    Notification.emit(message, type, {
      autoClose: type === 'error' ? false : AUTO_CLOSE
    })
};

/**
 * Registers the comm target on a kernel connection. JupyterLab keeps the
 * targets of a connection across restarts, so once is enough.
 */
function registerTarget(
  kernel: Kernel.IKernelConnection,
  registry: NotificationRegistry
): void {
  kernel.registerCommTarget(COMM_TARGET, (comm, msg) => {
    const result = parseCreate(msg.content.data);
    if (!result.ok) {
      console.warn(
        `${COMM_TARGET}: ignored notification on comm ${comm.commId}: ${result.reason}`
      );
      comm.close(
        result.reason === 'unsupported-version'
          ? { reason: result.reason, versions: PROTOCOL_VERSIONS }
          : { reason: result.reason }
      );
      return;
    }
    registry.create(kernel.id, result.notification);
  });
}

/**
 * Registers the comm target on each kernel the session connects to.
 */
function watch(
  sessionContext: ISessionContext,
  registry: NotificationRegistry,
  registered: WeakSet<Kernel.IKernelConnection>
): void {
  const connect = () => {
    const kernel = sessionContext.session?.kernel;
    if (kernel && !registered.has(kernel)) {
      registered.add(kernel);
      registerTarget(kernel, registry);
    }
  };
  sessionContext.kernelChanged.connect(connect);
  sessionContext.disposed.connect(() => {
    sessionContext.kernelChanged.disconnect(connect);
  });
  connect();
}

const plugin: JupyterFrontEndPlugin<void> = {
  id: '@r-jupyter/jupyterlab-notifications:plugin',
  description:
    "Shows notifications from R with JupyterLab's own notification system",
  autoStart: true,
  optional: [INotebookTracker, IConsoleTracker],
  activate: (
    app: JupyterFrontEnd,
    notebooks: INotebookTracker | null,
    consoles: IConsoleTracker | null
  ) => {
    const registry = new NotificationRegistry(notifier);
    const registered = new WeakSet<Kernel.IKernelConnection>();

    Notification.manager.changed.connect((_, change) => {
      if (change.type === 'removed') {
        registry.forget(change.notification.id);
      }
    });

    for (const tracker of [notebooks, consoles]) {
      tracker?.forEach(panel =>
        watch(panel.sessionContext, registry, registered)
      );
      tracker?.widgetAdded.connect((_, panel) =>
        watch(panel.sessionContext, registry, registered)
      );
    }

    console.log(
      'JupyterLab extension @r-jupyter/jupyterlab-notifications is activated!'
    );
  }
};

export default plugin;
