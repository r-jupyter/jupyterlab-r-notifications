/**
 * The notification protocol, spoken with the R package jupyter.notifications,
 * which documents it in its PROTOCOL.md. They are released separately: a
 * change that an older side would misunderstand gets a new version.
 */

/** The comm target R opens a comm to, one for each notification. */
export const COMM_TARGET = 'r-jupyter.notifications';

/** The versions of the protocol this extension speaks. */
export const PROTOCOL_VERSIONS = [1];

/**
 * The target of the comms a frontend opens to answer a notification with
 * actions (PROTOCOL.md, "Answers"): the notification's own comm is shared by
 * every frontend, and one without the extension closes it.
 */
export const ANSWER_TARGET = 'r-jupyter.notifications.answer';

/** The types of notification of version 1. */
export const NOTIFICATION_TYPES = [
  'default',
  'info',
  'success',
  'warning',
  'error',
  'in-progress'
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** A button of a notification: R runs its code when the user clicks it. */
export interface INotificationAction {
  id: string;
  label: string;
}

/** A notification, as R creates it when it opens the comm. */
export interface INotificationRequest {
  id: string;
  message: string;
  type: NotificationType;
  progress?: number;
  emoji?: string;
  actions?: INotificationAction[];
}

/**
 * What the frontend answers R about a notification with actions: the action
 * the user clicked, or that the user dismissed it.
 */
export type Answer =
  { method: 'action'; action: string } | { method: 'dismissed' };

/** The fields an update changes; absent fields are unchanged. */
export interface INotificationUpdate {
  message?: string;
  type?: NotificationType;
  progress?: number;
  emoji?: string;
}

/** What to do with the data of a comm_open. */
export type ParseResult =
  | { ok: true; notification: INotificationRequest }
  | { ok: false; reason: 'unsupported-version' | 'invalid' };

/** A message R sends on a notification's comm. */
export type CommMessage =
  { method: 'update'; update: INotificationUpdate } | { method: 'dismiss' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * An emoji, or undefined. R sends the emoji itself; anything longer than a
 * short sequence (flags, skin tones, families) is ignored.
 */
function parseEmoji(emoji: unknown): string | undefined {
  return typeof emoji === 'string' && emoji !== '' && emoji.length <= 16
    ? emoji
    : undefined;
}

/** An unknown type shows as 'default'. */
function parseType(type: unknown): NotificationType {
  return NOTIFICATION_TYPES.includes(type as NotificationType)
    ? (type as NotificationType)
    : 'default';
}

/**
 * The actions of a notification, or undefined for none. An action without
 * a string id and label, or with an id already seen, is ignored.
 */
function parseActions(actions: unknown): INotificationAction[] | undefined {
  if (!Array.isArray(actions)) {
    return undefined;
  }
  const parsed: INotificationAction[] = [];
  for (const action of actions) {
    if (
      isRecord(action) &&
      typeof action.id === 'string' &&
      action.id !== '' &&
      typeof action.label === 'string' &&
      action.label !== '' &&
      !parsed.some(other => other.id === action.id)
    ) {
      parsed.push({ id: action.id, label: action.label });
    }
  }
  return parsed.length > 0 ? parsed : undefined;
}

/** A progress between 0 and 1, or undefined. */
function parseProgress(progress: unknown): number | undefined {
  return typeof progress === 'number' && progress >= 0 && progress <= 1
    ? progress
    : undefined;
}

/**
 * Reads the data R opens the comm with. Fields this extension doesn't know
 * are ignored.
 */
export function parseCreate(data: unknown): ParseResult {
  if (!isRecord(data)) {
    return { ok: false, reason: 'invalid' };
  }
  const { version, id, message, type, progress, emoji, actions } = data;
  if (typeof version !== 'number' || !PROTOCOL_VERSIONS.includes(version)) {
    return { ok: false, reason: 'unsupported-version' };
  }
  if (typeof id !== 'string' || id === '' || typeof message !== 'string') {
    return { ok: false, reason: 'invalid' };
  }
  const notification: INotificationRequest = {
    id,
    message,
    type: parseType(type)
  };
  const parsedProgress = parseProgress(progress);
  if (parsedProgress !== undefined) {
    notification.progress = parsedProgress;
  }
  const parsedEmoji = parseEmoji(emoji);
  if (parsedEmoji !== undefined) {
    notification.emoji = parsedEmoji;
  }
  const parsedActions = parseActions(actions);
  if (parsedActions !== undefined) {
    notification.actions = parsedActions;
  }
  return { ok: true, notification };
}

/**
 * Reads a message R sends on a notification's comm, or returns null for a
 * message this extension doesn't know, which it ignores.
 */
export function parseMessage(data: unknown): CommMessage | null {
  if (!isRecord(data)) {
    return null;
  }
  if (data.method === 'dismiss') {
    return { method: 'dismiss' };
  }
  if (data.method !== 'update') {
    return null;
  }
  const update: INotificationUpdate = {};
  if (typeof data.message === 'string') {
    update.message = data.message;
  }
  if (data.type !== undefined) {
    update.type = parseType(data.type);
  }
  const progress = parseProgress(data.progress);
  if (progress !== undefined) {
    update.progress = progress;
  }
  const emoji = parseEmoji(data.emoji);
  if (emoji !== undefined) {
    update.emoji = emoji;
  }
  return { method: 'update', update };
}
