import type { INotificationRequest, NotificationType } from './protocol';

/**
 * How long a notification shows as a toast, in milliseconds. JupyterLab's
 * own default is not to show a toast at all, only to add the notification
 * to the notification centre.
 */
export const AUTO_CLOSE = 5000;

/**
 * The message JupyterLab shows for a notification: its emoji first.
 * The message also carries the progress while the notification is in
 * progress: the notification centre shows no bar, and screen readers read it.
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
 * The selector of a notification's toast. JupyterLab gives the toast the
 * notification's id as its element id, and nothing else of the extension's
 * own to select it by. Should that change, its emoji shows at the size of the
 * text, and its progress in the text only.
 */
function toastSelector(notifierId: string): string {
  const id = notifierId.replace(/["\\]/g, '\\$&');
  return `.Toastify__toast[id="${id}"]`;
}

/** The style rule that shows the emoji of a notification larger. */
export function emojiRule(notifierId: string): string {
  return (
    `${toastSelector(notifierId)} .jp-toast-message::first-letter ` +
    '{ font-size: 1.75em; line-height: 1; }'
  );
}

/**
 * The style rules that draw the progress of a notification, between 0 and 1,
 * as a bar along the bottom of its toast, over a faint track.
 * JupyterLab 4.7 keeps the progress of a notification, but doesn't draw it.
 */
export function progressRule(notifierId: string, progress: number): string {
  const toast = toastSelector(notifierId);
  const bar =
    "content: ''; position: absolute; left: 0; right: 0; bottom: 0; " +
    'height: 3px; background: var(--jp-brand-color1);';
  return (
    `${toast}::before { ${bar} opacity: 0.15; }\n` +
    `${toast}::after { ${bar} transform: scaleX(${progress}); ` +
    'transform-origin: left; transition: transform 200ms linear; }'
  );
}

/** Style rules for the toasts of notifications, in one style element. */
export class ToastStyles {
  /** Sets what a notification shows that JupyterLab doesn't. */
  set(
    notifierId: string,
    {
      type,
      progress,
      emoji
    }: Pick<INotificationRequest, 'type' | 'progress' | 'emoji'>
  ): void {
    const rules: string[] = [];
    if (emoji !== undefined) {
      rules.push(emojiRule(notifierId));
    }
    if (type === 'in-progress' && progress !== undefined) {
      rules.push(progressRule(notifierId, progress));
    }
    const rule = rules.join('\n');
    if (rule === (this._rules.get(notifierId) ?? '')) {
      return;
    }
    if (rule === '') {
      this._rules.delete(notifierId);
    } else {
      this._rules.set(notifierId, rule);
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
