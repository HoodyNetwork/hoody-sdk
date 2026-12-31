import { describe, expect, it } from 'vitest';
import { failedNamed, plainMessage } from './logic';

const says = (message: string, title = 'Computer failed') => ({ title, message });
const ember = { name: 'ember', state: 'failed' };

describe('a failed notice in plain words', () => {
  it('says that the computer stopped working and keeps what follows', () => {
    expect(plainMessage(says('ember on fra-7 entered FAILED state (host reported error). Try restarting it.'))).toBe('ember on fra-7 stopped working. Try restarting it.');
    expect(plainMessage(says('ember entered FAILED state'))).toBe('ember stopped working');
  });
  it('a support reply does not ask a signed-in person to sign in', () => {
    expect(plainMessage(says('You have a new reply in a support ticket. Sign in to read it.', 'Support reply'))).toBe('You have a new reply in a support ticket.');
  });
  it('a notice about a server or an email address does not send the person to the page they are on', () => {
    expect(plainMessage(says('You received a notice about one of your servers. Open Notifications in your Hub to read it and reply.', 'Notice about one of your servers'))).toBe('You received a notice about one of your servers.');
    expect(plainMessage(says('You received a notice about your email. Open Notifications in your Hub to read it and reply.', 'Notice about your email'))).toBe('You received a notice about your email.');
  });
  it('leaves every other message as it is written', () => {
    expect(plainMessage(says('Open the logs to see why.'))).toBe('Open the logs to see why.');
    expect(plainMessage(says('ember on fra-7 entered FAILED state', 'Something else'))).toBe('ember on fra-7 entered FAILED state');
  });
});

describe('the computer a failed notice names', () => {
  it('is found by the name at the start, with and without a server', () => {
    expect(failedNamed(says('ember on fra-7 entered FAILED state (host reported error).'), [ember, { name: 'atlas', state: 'running' }])).toBe(ember);
    expect(failedNamed(says('ember entered FAILED state (host reported error).'), [ember])).toBe(ember);
  });
  it('is none when it runs again, when two fit, or when only the start of a name fits', () => {
    expect(failedNamed(says('ember on fra-7 entered FAILED state'), [{ name: 'ember', state: 'running' }])).toBeUndefined();
    expect(failedNamed(says('ember on fra-7 entered FAILED state'), [ember, { ...ember }])).toBeUndefined();
    expect(failedNamed(says('ember-2 on fra-7 entered FAILED state'), [ember])).toBeUndefined();
  });
  it('is none for another notice', () => {
    expect(failedNamed(says('ember on fra-7 entered FAILED state', 'Computers Expired'), [ember])).toBeUndefined();
  });
});
