import type { INotificationRequest, INotificationUpdate } from './protocol';

/**
 * What the registry needs of a notification system: JupyterLab's
 * Notification in the extension, a fake in tests.
 */
export interface INotifier {
  /** Shows a notification, and returns the notifier's id for it. */
  emit(notification: INotificationRequest): string;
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
  notifierId: string;
  notification: INotificationRequest;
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
   * the notifier's id for it.
   */
  create(kernelId: string, notification: INotificationRequest): string {
    const key = NotificationRegistry.key(kernelId, notification.id);
    const existing = this._shown.get(key);
    if (existing !== undefined) {
      return existing.notifierId;
    }
    const notifierId = this._notifier.emit(notification);
    this._shown.set(key, { notifierId, notification: { ...notification } });
    this._keys.set(notifierId, key);
    return notifierId;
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

  /** Removes a notification of a kernel, if it is shown. */
  dismiss(kernelId: string, id: string): void {
    const entry = this._shown.get(NotificationRegistry.key(kernelId, id));
    if (entry !== undefined) {
      this.forget(entry.notifierId);
      this._notifier.dismiss(entry.notifierId);
    }
  }

  /** Forgets a notification the notifier no longer has. */
  forget(notifierId: string): void {
    const key = this._keys.get(notifierId);
    if (key !== undefined) {
      this._keys.delete(notifierId);
      this._shown.delete(key);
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
