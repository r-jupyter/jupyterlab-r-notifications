import type { Notification } from '@jupyterlab/apputils';

import type { NotificationType } from './protocol';

/**
 * How long a notification shows as a toast, in milliseconds. JupyterLab's
 * own default is not to show a toast at all, only to add the notification
 * to the notification centre.
 */
export const AUTO_CLOSE = 5000;

/** The prefix of a peacock's message: JupyterLab has no peacock of its own. */
export const PEACOCK = '\u{1F99A}';

/** JupyterLab's type for a type of the protocol. */
export function jupyterLabType(
  type: NotificationType
): Notification.TypeOptions {
  return type === 'peacock' ? 'default' : type;
}

/**
 * The message JupyterLab shows for a notification. JupyterLab 4.7 keeps the
 * progress of a notification but doesn't draw it on the toast, so the
 * message carries it while the notification is in progress.
 */
export function jupyterLabMessage(
  message: string,
  type: NotificationType,
  progress?: number
): string {
  if (type === 'peacock') {
    return `${PEACOCK} ${message}`;
  }
  if (type === 'in-progress' && progress !== undefined) {
    return `${message} (${Math.round(progress * 100)}%)`;
  }
  return message;
}

/**
 * How long a notification of a type shows as a toast: errors and progress
 * stay until they are dismissed or updated.
 */
export function autoClose(type: NotificationType): number | false {
  return type === 'error' || type === 'in-progress' ? false : AUTO_CLOSE;
}
