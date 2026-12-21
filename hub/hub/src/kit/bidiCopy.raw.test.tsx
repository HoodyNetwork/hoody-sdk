// Vitest: a value a person stored (a revealed Vault value, a key, anything raw) is copied byte for byte, its own
// directional marks included, on any page; and an English page, which isolates nothing, copies every text as it is.
// Only shown text on an RTL page loses the page's own isolates (bidiCopy.test.ts).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeBlock, CopyButton, copyText } from './data/Ids';
import idStrings from './data/Ids.strings.en.json';
import { installLanguage } from './lang';

const LRI = String.fromCharCode(0x2066);
const RLI = String.fromCharCode(0x2067);
const PDI = String.fromCharCode(0x2069);
// A stored value with its own marks, one of them around a run an RTL page could have isolated.
const STORED = `${RLI}שלום${PDI} ${LRI}--port${PDI} ${LRI}two words${PDI}`;

let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  installLanguage('en', null, []);
});

describe('raw values are copied byte for byte', () => {
  it('on an English page, any text is written as it is', async () => {
    expect(await copyText(STORED)).toBe(true);
    expect(writeText).toHaveBeenCalledWith(STORED);
  });
  it('a secret CopyButton (a revealed value read at the press) writes it exactly, also on an Arabic page', async () => {
    installLanguage('ar', {}, ['ar']);
    render(<CopyButton label="Copy value" getValue={() => STORED} secret />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy value' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(STORED));
  });
  it('a CopyButton the caller marks `exact` (stored text: a script, a note) writes it exactly on an Arabic page; an unmarked one cleans shown text', async () => {
    installLanguage('ar', {}, ['ar']);
    render(
      <>
        <CopyButton label="Copy code" text={STORED} exact />
        <CopyButton label="Copy command" text={`npm install ${LRI}-g${PDI} hoody-sdk`} />
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(STORED));
    await userEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenLastCalledWith('npm install -g hoody-sdk'));
  });
  it('a CodeBlock of steps marked `exact` writes each step and Copy all exactly on an Arabic page; unmarked steps are cleaned', async () => {
    installLanguage('ar', {}, ['ar']);
    const shown = `npm install ${LRI}-g${PDI} hoody-sdk`;
    const { unmount } = render(
      <CodeBlock label="Stored" exact lang="plain" lines={[{ code: STORED, copyLabel: 'Copy first' }, { code: 'echo two', copyLabel: 'Copy second' }]} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Copy first' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenLastCalledWith(STORED));
    await userEvent.click(screen.getByRole('button', { name: idStrings['code.copyAll'] }));
    await vi.waitFor(() => expect(writeText).toHaveBeenLastCalledWith(`${STORED}\necho two`));
    expect(screen.getByRole('figure', { name: 'Stored' }).hasAttribute('data-raw')).toBe(true);
    unmount();
    render(<CodeBlock label="Shown" lang="plain" lines={[{ code: shown, copyLabel: 'Copy shown' }, { code: 'echo two', copyLabel: 'Copy other' }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy shown' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenLastCalledWith('npm install -g hoody-sdk'));
    await userEvent.click(screen.getByRole('button', { name: idStrings['code.copyAll'] }));
    await vi.waitFor(() => expect(writeText).toHaveBeenLastCalledWith('npm install -g hoody-sdk\necho two'));
  });
});
