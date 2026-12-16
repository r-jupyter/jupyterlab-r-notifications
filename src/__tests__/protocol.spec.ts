import { parseCreate } from '../protocol';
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
    const notifier: INotifier = {
      emit: ({ message }) => {
        emitted.push(message);
        return `n${emitted.length}`;
      }
    };
    return { registry: new NotificationRegistry(notifier), emitted };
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
