import { parseCreate, parseMessage } from '../protocol';
import {
  AUTO_CLOSE,
  autoClose,
  emojiRule,
  jupyterLabMessage,
  progressRule
} from '../jupyterlab';
import { INotifier, NotificationRegistry } from '../registry';

describe('parseCreate', () => {
  it('reads a notification of version 1', () => {
    expect(
      parseCreate({
        version: 1,
        id: 'abc-1',
        message: 'Hello, JupyterLab!',
        type: 'success'
      })
    ).toEqual({
      ok: true,
      notification: {
        id: 'abc-1',
        message: 'Hello, JupyterLab!',
        type: 'success'
      }
    });
  });

  it('shows an absent or unknown type as default, and ignores unknown fields', () => {
    for (const type of [undefined, 'fireworks', 3]) {
      const result = parseCreate({
        version: 1,
        id: 'abc-1',
        message: 'm',
        type,
        future: { field: true }
      });
      expect(result).toEqual({
        ok: true,
        notification: { id: 'abc-1', message: 'm', type: 'default' }
      });
    }
  });

  it('rejects versions it does not speak', () => {
    for (const version of [undefined, 0, 2, '1']) {
      expect(parseCreate({ version, id: 'a', message: 'm' })).toEqual({
        ok: false,
        reason: 'unsupported-version'
      });
    }
  });

  it('rejects invalid data', () => {
    for (const data of [
      null,
      'text',
      [],
      { version: 1, message: 'm' },
      { version: 1, id: '', message: 'm' },
      { version: 1, id: 'a', message: 3 }
    ]) {
      expect(parseCreate(data)).toEqual({ ok: false, reason: 'invalid' });
    }
  });
});

describe('NotificationRegistry', () => {
  const makeRegistry = () => {
    const emitted: string[] = [];
    const updates: unknown[] = [];
    const dismissed: string[] = [];
    const notifier: INotifier = {
      emit: ({ message }) => {
        emitted.push(message);
        return `n${emitted.length}`;
      },
      update: (id, changes, current) => updates.push({ id, changes, current }),
      dismiss: id => dismissed.push(id)
    };
    return {
      registry: new NotificationRegistry(notifier),
      emitted,
      updates,
      dismissed
    };
  };

  it('shows a notification once per kernel and id', () => {
    const { registry, emitted } = makeRegistry();
    const notification = { id: 'a-1', message: 'hi', type: 'default' as const };

    expect(registry.create('k1', notification)).toBe('n1');
    expect(registry.create('k1', notification)).toBe('n1');
    expect(emitted).toEqual(['hi']);

    // The same R id from another kernel is another notification.
    expect(registry.create('k2', notification)).toBe('n2');
    expect(emitted).toEqual(['hi', 'hi']);
  });

  it('forgets notifications the notifier removed', () => {
    const { registry, emitted } = makeRegistry();
    const notification = { id: 'a-1', message: 'hi', type: 'default' as const };

    registry.create('k1', notification);
    registry.forget('n1');
    expect(registry.size).toBe(0);
    expect(registry.get('k1', 'a-1')).toBeUndefined();

    registry.create('k1', notification);
    expect(emitted).toEqual(['hi', 'hi']);
  });
});

describe('progress and updates', () => {
  it('reads an emoji, and ignores one that is not a short string', () => {
    const base = { version: 1, id: 'a', message: 'm' };
    expect(parseCreate({ ...base, emoji: '\u{1F99A}' })).toEqual({
      ok: true,
      notification: {
        id: 'a',
        message: 'm',
        type: 'default',
        emoji: '\u{1F99A}'
      }
    });
    for (const emoji of [1, '', 'x'.repeat(17)]) {
      expect(parseCreate({ ...base, emoji })).toEqual({
        ok: true,
        notification: { id: 'a', message: 'm', type: 'default' }
      });
    }
    expect(parseMessage({ method: 'update', emoji: '\u2705' })).toEqual({
      method: 'update',
      update: { emoji: '\u2705' }
    });
  });

  it('reads a progress, and ignores one out of range', () => {
    const base = { version: 1, id: 'a', message: 'm', type: 'in-progress' };
    expect(parseCreate({ ...base, progress: 0.5 })).toEqual({
      ok: true,
      notification: {
        id: 'a',
        message: 'm',
        type: 'in-progress',
        progress: 0.5
      }
    });
    expect(parseCreate({ ...base, progress: 2 })).toEqual({
      ok: true,
      notification: { id: 'a', message: 'm', type: 'in-progress' }
    });
  });

  it('reads updates and dismissals, and ignores other messages', () => {
    expect(
      parseMessage({ method: 'update', progress: 0.5, type: 'success' })
    ).toEqual({ method: 'update', update: { progress: 0.5, type: 'success' } });
    expect(parseMessage({ method: 'update', message: 'done' })).toEqual({
      method: 'update',
      update: { message: 'done' }
    });
    expect(parseMessage({ method: 'dismiss' })).toEqual({ method: 'dismiss' });
    expect(parseMessage({ method: 'explode' })).toBeNull();
    expect(parseMessage('dismiss')).toBeNull();
  });
});

describe('NotificationRegistry updates', () => {
  const makeRegistry = () => {
    const updates: { id: string; changes: unknown; current: unknown }[] = [];
    const dismissed: string[] = [];
    const notifier: INotifier = {
      emit: () => 'n1',
      update: (id, changes, current) => updates.push({ id, changes, current }),
      dismiss: id => dismissed.push(id)
    };
    const registry = new NotificationRegistry(notifier);
    registry.create('k1', { id: 'a', message: 'Fitting', type: 'in-progress' });
    return { registry, updates, dismissed };
  };

  it('applies an update once, even when two connections receive it', () => {
    const { registry, updates } = makeRegistry();

    registry.update('k1', 'a', { progress: 0.5 });
    registry.update('k1', 'a', { progress: 0.5 });

    expect(updates).toEqual([
      {
        id: 'n1',
        changes: { progress: 0.5 },
        current: {
          id: 'a',
          message: 'Fitting',
          type: 'in-progress',
          progress: 0.5
        }
      }
    ]);
  });

  it('ignores updates of notifications it does not show', () => {
    const { registry, updates } = makeRegistry();

    registry.update('k2', 'a', { progress: 0.5 });
    registry.update('k1', 'b', { progress: 0.5 });

    expect(updates).toEqual([]);
  });

  it('dismisses once, and forgets the notification', () => {
    const { registry, dismissed } = makeRegistry();

    registry.dismiss('k1', 'a');
    registry.dismiss('k1', 'a');

    expect(dismissed).toEqual(['n1']);
    expect(registry.size).toBe(0);
  });
});

describe('JupyterLab', () => {
  it('shows the emoji before the message', () => {
    expect(
      jupyterLabMessage({
        message: 'All tests pass',
        type: 'success',
        emoji: '\u{1F99A}'
      })
    ).toBe('\u{1F99A} All tests pass');
    expect(jupyterLabMessage({ message: 'Done', type: 'success' })).toBe(
      'Done'
    );
    expect(
      jupyterLabMessage({
        message: 'Fitting',
        type: 'in-progress',
        progress: 0.25,
        emoji: '\u23F3'
      })
    ).toBe('\u23F3 Fitting (25%)');
  });

  it('selects the toast of a notification to enlarge its emoji', () => {
    expect(emojiRule('a-b')).toContain('.Toastify__toast[id="a-b"]');
    expect(emojiRule('a"b')).toContain('[id="a\\"b"]');
  });

  it('draws the progress as a bar on the toast', () => {
    const rule = progressRule('a-b', 0.25);
    expect(rule).toContain('.Toastify__toast[id="a-b"]::after');
    expect(rule).toContain('scaleX(0.25)');
  });

  it('shows the progress in the message while in progress', () => {
    expect(
      jupyterLabMessage({
        message: 'Fitting',
        type: 'in-progress',
        progress: 0.5
      })
    ).toBe('Fitting (50%)');
    expect(jupyterLabMessage({ message: 'Fitting', type: 'in-progress' })).toBe(
      'Fitting'
    );
    expect(
      jupyterLabMessage({ message: 'Fitted', type: 'success', progress: 1 })
    ).toBe('Fitted');
  });

  it('keeps errors and progress until they are dismissed', () => {
    expect(autoClose('error')).toBe(false);
    expect(autoClose('in-progress')).toBe(false);
    expect(autoClose('success')).toBe(5000);
  });
});

describe('actions', () => {
  const create = (actions: unknown) =>
    parseCreate({ version: 1, id: 'a-1', message: 'Which?', actions });

  it('reads the actions of a notification', () => {
    const result = create([
      { id: '1', label: 'Prefer dplyr' },
      { id: '2', label: 'Prefer stats' }
    ]);
    expect(result.ok && result.notification.actions).toEqual([
      { id: '1', label: 'Prefer dplyr' },
      { id: '2', label: 'Prefer stats' }
    ]);
  });

  it('ignores actions it cannot show', () => {
    for (const actions of [
      undefined,
      'x',
      [],
      [{ id: '1' }],
      [{ label: 'a' }],
      [{ id: '', label: 'a' }],
      [{ id: '1', label: '' }]
    ]) {
      const result = create(actions);
      expect(result.ok && result.notification.actions).toBeUndefined();
    }
    const result = create([
      { id: '1', label: 'a' },
      { id: '1', label: 'b' },
      { id: 2, label: 'c' }
    ]);
    expect(result.ok && result.notification.actions).toEqual([
      { id: '1', label: 'a' }
    ]);
  });

  function setup() {
    let click: (actionId: string) => void = () => undefined;
    const notifier: INotifier = {
      emit: (_, onAction) => {
        click = onAction;
        return 'n1';
      },
      update: () => undefined,
      dismiss: () => undefined
    };
    const registry = new NotificationRegistry(notifier);
    const answers: unknown[] = [];
    const notification = {
      id: 'a-1',
      message: 'Which?',
      type: 'warning' as const,
      actions: [{ id: '1', label: 'a' }]
    };
    registry.create('k', notification, answer => answers.push(answer));
    return { registry, answers, click: (id: string) => click(id) };
  }

  it('answers R with the action clicked, once', () => {
    const { registry, answers, click } = setup();
    click('1');
    // JupyterLab then removes the notification.
    registry.forget('n1');
    expect(answers).toEqual([{ method: 'action', action: '1' }]);
  });

  it('tells R that the user dismissed it', () => {
    const { registry, answers } = setup();
    registry.forget('n1');
    registry.forget('n1');
    expect(answers).toEqual([{ method: 'dismissed' }]);
  });

  it('says nothing when R dismisses it, or for an unknown action', () => {
    const { registry, answers, click } = setup();
    click('9');
    registry.dismiss('k', 'a-1');
    registry.forget('n1');
    expect(answers).toEqual([]);
  });

  it('retires the notifications with actions of a kernel, unanswered', () => {
    const dismissed: string[] = [];
    let count = 0;
    const notifier: INotifier = {
      emit: () => `n${++count}`,
      update: () => undefined,
      dismiss: id => dismissed.push(id)
    };
    const registry = new NotificationRegistry(notifier);
    const answers: unknown[] = [];
    const actions = [{ id: '1', label: 'a' }];
    const push = (answer: unknown) => answers.push(answer);
    registry.create(
      'k',
      { id: 'a', message: 'Which?', type: 'info', actions },
      push
    );
    registry.create('k', { id: 'b', message: 'Hi', type: 'info' }, push);
    registry.create(
      'j',
      { id: 'a', message: 'Which?', type: 'info', actions },
      push
    );

    registry.retire('k');
    // JupyterLab then removes the notification.
    registry.forget('n1');

    expect(dismissed).toEqual(['n1']);
    expect(answers).toEqual([]);
    expect(registry.get('k', 'a')).toBeUndefined();
    expect(registry.get('k', 'b')).toBe('n2');
    expect(registry.get('j', 'a')).toBe('n3');
  });

  it('retires the notifications in progress of a kernel', () => {
    const dismissed: string[] = [];
    let count = 0;
    const registry = new NotificationRegistry({
      emit: () => `n${++count}`,
      update: () => undefined,
      dismiss: id => dismissed.push(id)
    });
    for (const id of ['a', 'b']) {
      registry.create('k', { id, message: 'Fitting', type: 'in-progress' });
    }
    registry.create('j', { id: 'a', message: 'Fitting', type: 'in-progress' });
    // Done: it no longer needs the kernel.
    registry.update('k', 'b', { type: 'success' });

    registry.retire('k');

    expect(dismissed).toEqual(['n1']);
    expect(registry.get('k', 'b')).toBe('n2');
    expect(registry.get('j', 'a')).toBe('n3');
  });

  it('never answers for a notification without actions', () => {
    const notifier: INotifier = {
      emit: () => 'n1',
      update: () => undefined,
      dismiss: () => undefined
    };
    const registry = new NotificationRegistry(notifier);
    const answers: unknown[] = [];
    registry.create('k', { id: 'b', message: 'Hi', type: 'info' }, answer =>
      answers.push(answer)
    );
    registry.forget('n1');
    expect(answers).toEqual([]);
  });

  it('keeps toasts that ask to choose', () => {
    expect(autoClose('info', true)).toBe(false);
    expect(autoClose('info')).toBe(AUTO_CLOSE);
  });
});
