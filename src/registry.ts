import type {
  Answer,
  INotificationRequest,
  INotificationUpdate
} from './protocol';

/**
 * What the registry needs of a notification system: JupyterLab's
 * Notification in the extension, a fake in tests.
 */
export interface INotifier {
  /**
   * Shows a notification, and returns the notifier's id for it. `onAction`
   * is called with the id of an action the user clicks; the notifier then
   * removes the notification.
   */
  emit(
    notification: INotificationRequest,
    onAction: (actionId: string) => void
  ): string;
  /** Changes a notification; `current` is it after the update. */
  update(
    notifierId: string,
    update: INotificationUpdate,
    current: INotificationRequest
  ): void;
  /** Removes a notification. */
  dismiss(notifierId: string): void;
}

interface IEntry {
  kernelId: string;
  notifierId: string;
  notification: INotificationRequest;
  /** Sends an answer to R, for a notification with actions. */
  answer?: (answer: Answer) => void;
  answered: boolean;
}

/**
 * The notifications R created, by kernel and R id (PROTOCOL.md, "Ids").
 *
 * Every connection to a kernel receives its comms: a notebook and a console
 * on the same kernel, in the same page, both receive each notification and
 * each update. The registry shows it once, and applies an update once.
 */
export class NotificationRegistry {
  constructor(private readonly _notifier: INotifier) {}

  /**
   * Shows a notification of a kernel, unless it is already shown. Returns
   * the notifier's id for it. `answer` sends the user's answer to R, once,
   * for a notification with actions (PROTOCOL.md, "Actions").
   */
  create(
    kernelId: string,
    notification: INotificationRequest,
    answer?: (answer: Answer) => void
  ): string {
    const key = NotificationRegistry.key(kernelId, notification.id);
    const existing = this._shown.get(key);
    if (existing !== undefined) {
      return existing.notifierId;
    }
    const entry: IEntry = {
      kernelId,
      notifierId: '',
      notification: { ...notification },
      answer: notification.actions ? answer : undefined,
      answered: false
    };
    entry.notifierId = this._notifier.emit(notification, actionId => {
      if (notification.actions?.some(action => action.id === actionId)) {
        this._answer(entry, { method: 'action', action: actionId });
      }
    });
    this._shown.set(key, entry);
    this._keys.set(entry.notifierId, key);
    return entry.notifierId;
  }

  /**
   * Updates a notification of a kernel. Ignored for a notification that is
   * not shown, and when nothing changes, as when a second connection
   * receives the same update.
   */
  update(kernelId: string, id: string, update: INotificationUpdate): void {
    const entry = this._shown.get(NotificationRegistry.key(kernelId, id));
    if (entry === undefined) {
      return;
    }
    const changes: INotificationUpdate = {};
    for (const field of ['message', 'type', 'progress', 'emoji'] as const) {
      const value = update[field];
      if (value !== undefined && value !== entry.notification[field]) {
        (changes as Record<string, unknown>)[field] = value;
      }
    }
    if (Object.keys(changes).length === 0) {
      return;
    }
    entry.notification = { ...entry.notification, ...changes };
    this._notifier.update(entry.notifierId, changes, entry.notification);
  }

  /** Removes a notification of a kernel, as R asks, if it is shown. */
  dismiss(kernelId: string, id: string): void {
    const entry = this._shown.get(NotificationRegistry.key(kernelId, id));
    if (entry !== undefined) {
      this._remove(entry.notifierId);
      this._notifier.dismiss(entry.notifierId);
    }
  }

  /**
   * Forgets a notification the notifier no longer has: the user dismissed
   * it. R learns it, for a notification with actions that the user didn't
   * click.
   */
  forget(notifierId: string): void {
    const entry = this._remove(notifierId);
    if (entry !== undefined) {
      this._answer(entry, { method: 'dismissed' });
    }
  }

  private _remove(notifierId: string): IEntry | undefined {
    const key = this._keys.get(notifierId);
    if (key === undefined) {
      return undefined;
    }
    const entry = this._shown.get(key);
    this._keys.delete(notifierId);
    this._shown.delete(key);
    return entry;
  }

  /** Sends R the user's first answer only. */
  private _answer(entry: IEntry, answer: Answer): void {
    if (entry.answer !== undefined && !entry.answered) {
      entry.answered = true;
      entry.answer(answer);
    }
  }

  /**
   * Removes the notifications of a kernel that restarts or shuts down that
   * only R could end: those with actions, without answering, and those in
   * progress, which would stay so forever.
   */
  retire(kernelId: string): void {
    for (const entry of [...this._shown.values()]) {
      if (
        entry.kernelId === kernelId &&
        (entry.answer !== undefined ||
          entry.notification.type === 'in-progress')
      ) {
        entry.answered = true;
        this._remove(entry.notifierId);
        this._notifier.dismiss(entry.notifierId);
      }
    }
  }

  /** The notifier's id for a notification of a kernel. */
  get(kernelId: string, id: string): string | undefined {
    return this._shown.get(NotificationRegistry.key(kernelId, id))?.notifierId;
  }

  get size(): number {
    return this._shown.size;
  }

  private static key(kernelId: string, id: string): string {
    return JSON.stringify([kernelId, id]);
  }

  private readonly _shown = new Map<string, IEntry>();
  private readonly _keys = new Map<string, string>();
}
