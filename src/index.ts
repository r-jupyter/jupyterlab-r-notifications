import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { ISessionContext, Notification } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';
import type { Kernel } from '@jupyterlab/services';

import {
  ANSWER_TARGET,
  COMM_TARGET,
  PROTOCOL_VERSIONS,
  parseCreate,
  parseMessage
} from './protocol';
import { INotifier, NotificationRegistry } from './registry';
import { ToastStyles, autoClose, jupyterLabMessage } from './jupyterlab';
import { CapabilityAnnouncer } from './capabilities';

const toastStyles = new ToastStyles();

/** Shows notifications with JupyterLab's notification system. */
const notifier: INotifier = {
  emit: (notification, onAction) => {
    const id = Notification.emit(
      jupyterLabMessage(notification),
      notification.type,
      {
        autoClose: autoClose(notification.type, !!notification.actions),
        progress: notification.progress,
        // JupyterLab removes the notification after the callback.
        actions: notification.actions?.map(action => ({
          label: action.label,
          callback: () => onAction(action.id)
        }))
      }
    );
    toastStyles.set(id, notification);
    return id;
  },
  update: (id, changes, current) => {
    toastStyles.set(id, current);
    Notification.update({
      id,
      message: jupyterLabMessage(current),
      type: current.type,
      progress: current.progress,
      // A new type has its own toast duration: a finished computation's
      // notification goes away, an error stays.
      ...(changes.type !== undefined
        ? { autoClose: autoClose(current.type, !!current.actions) }
        : {})
    });
  },
  dismiss: id => {
    toastStyles.delete(id);
    Notification.dismiss(id);
  }
};

/**
 * Registers the comm target on a kernel connection. JupyterLab keeps the
 * targets of a connection across restarts, so once is enough.
 */
function registerTarget(
  kernel: Kernel.IKernelConnection,
  registry: NotificationRegistry
): void {
  // A kernel that restarts or shuts down forgets its notifications: the
  // buttons of their actions would answer no one, and those in progress
  // would never end.
  kernel.statusChanged.connect((_, status) => {
    if (
      status === 'restarting' ||
      status === 'autorestarting' ||
      status === 'dead'
    ) {
      registry.retire(kernel.id);
    }
  });
  kernel.disposed.connect(() => registry.retire(kernel.id));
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
    // The answer to a notification with actions goes on a comm of this
    // frontend's own: another frontend may have closed the notification's.
    registry.create(kernel.id, result.notification, answer => {
      try {
        // R closes the comm once it has read the answer.
        const reply = kernel.createComm(ANSWER_TARGET);
        reply
          .open({ version: 1, notification: id, ...answer })
          .done.catch(reason => {
            console.warn(`${ANSWER_TARGET}: answer not sent: ${reason}`);
            reply.dispose();
          });
      } catch (reason) {
        // A kernel gone has no one to answer.
        console.warn(`${ANSWER_TARGET}: answer not sent: ${reason}`);
      }
    });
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

    // Kernels can tell that this frontend shows them.
    const announcer = new CapabilityAnnouncer({
      [COMM_TARGET]: { protocols: PROTOCOL_VERSIONS }
    });
    const registered = new WeakSet<Kernel.IKernelConnection>();

    Notification.manager.changed.connect((_, change) => {
      if (change.type === 'removed') {
        registry.forget(change.notification.id);
        toastStyles.delete(change.notification.id);
      }
    });

    // The comm target first: the kernel may open a comm as soon as it hears.
    const follow = (sessionContext: ISessionContext) => {
      watch(sessionContext, registry, registered);
      announcer.watch(sessionContext);
    };
    for (const tracker of [notebooks, consoles]) {
      tracker?.forEach(panel => follow(panel.sessionContext));
      tracker?.widgetAdded.connect((_, panel) => follow(panel.sessionContext));
    }

    console.log(
      'JupyterLab extension @r-jupyter/jupyterlab-notifications is activated!'
    );
  }
};

export default plugin;
