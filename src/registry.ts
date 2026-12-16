import type { INotificationRequest } from './protocol';

/**
 * What the registry needs of a notification system: JupyterLab's
 * Notification in the extension, a fake in tests.
 */
export interface INotifier {
  /** Shows a notification, and returns the notifier's id for it. */
  emit(notification: INotificationRequest): string;
}

/**
 * The notifications R created, by kernel and R id (PROTOCOL.md, "Ids").
 *
 * Every connection to a kernel receives its comms: a notebook and a console
 * on the same kernel, in the same page, both receive each notification.
 * The registry shows it once.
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
      return existing;
    }
    const id = this._notifier.emit(notification);
    this._shown.set(key, id);
    this._keys.set(id, key);
    return id;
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
    return this._shown.get(NotificationRegistry.key(kernelId, id));
  }

  get size(): number {
    return this._shown.size;
  }

  private static key(kernelId: string, id: string): string {
    return JSON.stringify([kernelId, id]);
  }

  private readonly _shown = new Map<string, string>();
  private readonly _keys = new Map<string, string>();
}
