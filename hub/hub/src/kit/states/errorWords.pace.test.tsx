// A computer started too often, its RAM disk switched too often, or SSH keys changed too often: the API holds only that one
// change, for a while it names. The words say what is limited, when it goes on and what still works, never "Too many
// requests".
import { describe, expect, it } from 'vitest';
import { errorInfo } from '@core';
import { render, screen } from '@app/testing';
import { HUB_SOURCE_LANGUAGE, installLanguage } from '../lang';
import { ErrorState } from './States';
import { errorWords } from './errorWords';
import strings from './strings.en.json';

const START = 'COMPUTER_START_COOLDOWN', RAM = 'RAMDISK_CHANGE_COOLDOWN', KEY = 'SSH_KEY_CHANGE_COOLDOWN';
const refused = (code: string, retryAfter: number | null) => ({ status: 429, code, change: true, ...(retryAfter === null ? {} : { retryAfter }) });
const words = (code: string, retryAfter: number | null) => errorWords(errorInfo(refused(code, retryAfter)));

describe('a change of one computer that must wait', () => {
  it('says which change, and how long: seconds, or minutes for a long wait', () => {
    expect(words(START, 47)).toEqual({ key: 'err.startedTooOften', vars: { wait: '47 seconds' } });
    expect(words(START, 1)).toEqual({ key: 'err.startedTooOften', vars: { wait: '1 second' } });
    expect(words(START, 120)).toEqual({ key: 'err.startedTooOften', vars: { wait: '2 minutes' } });
    expect(words(START, 481)).toEqual({ key: 'err.startedTooOften', vars: { wait: '9 minutes' } });
    expect(words(RAM, 30)).toEqual({ key: 'err.ramdiskTooOften', vars: { wait: '30 seconds' } });
    expect(words(KEY, 240)).toEqual({ key: 'err.sshKeyTooOften', vars: { wait: '4 minutes' } });
  });

  it('in the words of the language in use', () => {
    try {
      installLanguage('ja', {}, ['ja']);
      expect(words(START, 47).vars).toEqual({ wait: '47 秒' });
      installLanguage('de', {}, ['de']);
      expect(words(START, 481).vars).toEqual({ wait: '9 Minuten' });
    } finally { installLanguage(HUB_SOURCE_LANGUAGE, null, []); }
  });

  it('without a wait in the answer it promises none', () => {
    expect(words(START, null)).toEqual({ key: 'err.rateLimited' });
    expect(words(RAM, null)).toEqual({ key: 'err.rateLimited' });
    expect(words(KEY, null)).toEqual({ key: 'err.rateLimited' });
  });

  it('any other limit keeps its words, and an unknown outcome never reads as refused', () => {
    expect(words('RATE_LIMITED', 47)).toEqual({ key: 'err.rateLimitedIn', vars: { seconds: 47 } });
    expect(errorWords(errorInfo({ ...refused(START, 47), pending: true })).key).toBe('err.pending');
  });

  it('stands on the page as one sentence', () => {
    render(<ErrorState title="Couldn't start atlas" error={refused(START, 47)} />);
    expect(screen.getByText('This computer was started too often. You can start it again in 47 seconds. Stop and pause still work.')).toBeInTheDocument();
    expect(screen.queryByText(strings['err.rateLimitedIn'].replace('{{seconds}}', '47'))).toBeNull();
  });
});
