/**
 * The notification protocol, spoken with the R package jupyter.notifications,
 * which documents it in its PROTOCOL.md. They are released separately: a
 * change that an older side would misunderstand gets a new version.
 */

/** The comm target R opens a comm to, one for each notification. */
export const COMM_TARGET = 'r-jupyter.notifications';

/** The versions of the protocol this extension speaks. */
export const PROTOCOL_VERSIONS = [1];

/** The types of notification of version 1. */
export const NOTIFICATION_TYPES = [
  'default',
  'info',
  'success',
  'warning',
  'error'
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** A notification, as R creates it when it opens the comm. */
export interface INotificationRequest {
  id: string;
  message: string;
  type: NotificationType;
}

/** What to do with the data of a comm_open. */
export type ParseResult =
  | { ok: true; notification: INotificationRequest }
  | { ok: false; reason: 'unsupported-version' | 'invalid' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads the data R opens the comm with. Fields this extension doesn't know
 * are ignored, and an unknown type shows as 'default'.
 */
export function parseCreate(data: unknown): ParseResult {
  if (!isRecord(data)) {
    return { ok: false, reason: 'invalid' };
  }
  const { version, id, message, type } = data;
  if (typeof version !== 'number' || !PROTOCOL_VERSIONS.includes(version)) {
    return { ok: false, reason: 'unsupported-version' };
  }
  if (typeof id !== 'string' || id === '' || typeof message !== 'string') {
    return { ok: false, reason: 'invalid' };
  }
  return {
    ok: true,
    notification: {
      id,
      message,
      type: NOTIFICATION_TYPES.includes(type as NotificationType)
        ? (type as NotificationType)
        : 'default'
    }
  };
}
