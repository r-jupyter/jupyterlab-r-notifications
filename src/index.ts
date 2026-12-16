import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { ISessionContext, Notification } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';
import type { Kernel } from '@jupyterlab/services';

import {
  COMM_TARGET,
  PROTOCOL_VERSIONS,
  parseCreate,
  parseMessage
} from './protocol';
import { INotifier, NotificationRegistry } from './registry';
import { autoClose, jupyterLabMessage, jupyterLabType } from './jupyterlab';

/** Shows notifications with JupyterLab's notification system. */
const notifier: INotifier = {
  emit: ({ message, type, progress }) =>
    Notification.emit(
      jupyterLabMessage(message, type, progress),
      jupyterLabType(type),
      {
        autoClose: autoClose(type),
        progress
      }
    ),
  update: (id, changes, current) => {
    Notification.update({
      id,
      message: jupyterLabMessage(
        current.message,
        current.type,
        current.progress
      ),
      type: jupyterLabType(current.type),
      progress: current.progress,
      // A new type has its own toast duration: a finished computation's
      // notification goes away, an error stays.
      ...(changes.type !== undefined
        ? { autoClose: autoClose(current.type) }
        : {})
    });
  },
  dismiss: id => Notification.dismiss(id)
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
    const { id } = result.notification;
    registry.create(kernel.id, result.notification);
    comm.onMsg = msg => {
      const message = parseMessage(msg.content.data);
      if (message?.method === 'update') {
        registry.update(kernel.id, id, message.update);
      } else if (message?.method === 'dismiss') {
        registry.dismiss(kernel.id, id);
      }
    };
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
