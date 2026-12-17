import type { INotificationRequest, NotificationType } from './protocol';

/**
 * How long a notification shows as a toast, in milliseconds. JupyterLab's
 * own default is not to show a toast at all, only to add the notification
 * to the notification centre.
 */
export const AUTO_CLOSE = 5000;

/**
 * The message JupyterLab shows for a notification: its emoji first.
 * JupyterLab 4.7 keeps the progress of a notification but doesn't draw it on
 * the toast, so the message carries it while the notification is in
 * progress.
 */
export function jupyterLabMessage({
  message,
  type,
  progress,
  emoji
}: Pick<
  INotificationRequest,
  'message' | 'type' | 'progress' | 'emoji'
>): string {
  const text =
    type === 'in-progress' && progress !== undefined
      ? `${message} (${Math.round(progress * 100)}%)`
      : message;
  return emoji === undefined ? text : `${emoji} ${text}`;
}

/**
 * How long a notification shows as a toast: errors, progress, and
 * notifications that ask the user to choose stay until they are dismissed
 * or updated.
 */
export function autoClose(
  type: NotificationType,
  hasActions = false
): number | false {
  return hasActions || type === 'error' || type === 'in-progress'
    ? false
    : AUTO_CLOSE;
}

/**
 * The style rule that shows the emoji of a notification larger, on its
 * toast. JupyterLab shows a message as plain text, with no class of the
 * extension's own; it gives the toast the notification's id as its element
 * id, so a rule can select it. Should that change, the emoji shows at the
 * size of the text.
 */
export function emojiRule(notifierId: string): string {
  const id = notifierId.replace(/["\\]/g, '\\$&');
  return (
    `.Toastify__toast[id="${id}"] .jp-toast-message::first-letter ` +
    '{ font-size: 1.75em; line-height: 1; }'
  );
}

/** Style rules for the emoji of notifications, in one style element. */
export class EmojiStyles {
  /** Sets whether a notification has an emoji to show larger. */
  set(notifierId: string, hasEmoji: boolean): void {
    if (hasEmoji) {
      this._rules.set(notifierId, emojiRule(notifierId));
    } else if (!this._rules.delete(notifierId)) {
      return;
    }
    this._render();
  }

  /** Forgets a notification. */
  delete(notifierId: string): void {
    if (this._rules.delete(notifierId)) {
      this._render();
    }
  }

  private _render(): void {
    if (this._element === null) {
      this._element = document.createElement('style');
      this._element.dataset.owner = '@r-jupyter/jupyterlab-notifications';
      document.head.appendChild(this._element);
    }
    this._element.textContent = [...this._rules.values()].join('\n');
  }

  private _element: HTMLStyleElement | null = null;
  private readonly _rules = new Map<string, string>();
}
