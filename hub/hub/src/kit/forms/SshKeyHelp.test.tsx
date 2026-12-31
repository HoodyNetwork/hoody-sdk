// SshKeyHelp: how to get an SSH key, per system. A key made in the browser is downloaded once and
// then wiped (never stored, shown or sent); its public line shows only after that download. The terminal steps name
// the key file for the computer, since a computer refuses a key another computer already uses.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '../strings';
import strings from './SshKeyHelp.strings.en.json';
import { guessKeyOs, sshKeyCommands, SshKeyFinish, SshKeyHelp } from './SshKeyHelp';
import { Form } from './more';
import type * as CoreMod from '@core';
import * as real from './sshKey';
import type * as SshKeyMod from './sshKey';
import { openSshPrivate, sshKeyFileName } from './sshKey';

// A shell line is coloured in parts (CodeBlock lang="shell"): find it by the whole line's text, on the innermost element.
// Two commands to paste together share one box: a line that is not its last ends with the line break.
const shLine = (want: string | RegExp) => (_: string, el: Element | null) => {
  const is = (t: string | null) => (typeof want === 'string' ? (t ?? '').replace(/\n$/, '') === want : want.test(t ?? ''));
  return !!el && is(el.textContent) && ![...el.children].some((c) => is(c.textContent));
};

// Every private file the component got, by reference, so a test can prove it was wiped (all zero).
const handed: Uint8Array[] = [];
let gate: Promise<void> | null = null;
let unsupported = false;
let failSave = false;
// Tags handed out in order, then 'ab12'.
const tags: string[] = [];
vi.mock('./sshKey', async (orig) => {
  const mod = await orig<typeof SshKeyMod>();
  return {
    ...mod,
    // Fixed so the names are known; the real tag is tested on its own below.
    sshKeyTag: () => tags.shift() ?? 'ab12',
    makeSshKey: async (comment?: string) => {
      if (gate) await gate;
      if (unsupported) return null;
      const pair = await mod.makeSshKey(comment);
      if (pair) handed.push(pair.privateFile);
      return pair;
    },
  };
});

// What each download got: the file name and its text, read at the moment of the download.
const saved: Array<{ name: string; text: string; type: string | undefined }> = [];
vi.mock('@core', async (orig) => {
  const mod = await orig<typeof CoreMod>();
  return {
    ...mod,
    save: (name: unknown, parts: unknown, o?: { type?: string }) => {
      if (failSave) throw new Error('blocked');
      const bytes = (parts as Uint8Array[])[0] ?? new Uint8Array(0);
      saved.push({ name: String(name), text: new TextDecoder().decode(bytes), type: o?.type });
      return { ok: true, name: String(name), bytes: bytes.length };
    },
  };
});

const open = () => userEvent.click(screen.getByRole('button', { name: strings['sshhelp.title'] }));
/** The other way, in the place of the first: its button swaps them. */
const openTerminal = () => userEvent.click(screen.getByRole('button', { name: strings['sshhelp.term.fold'] }));
/** The open step: the one with a heading, which takes the focus. */
const stepHeading = (key: 'sshhelp.step.file' | 'sshhelp.step.save' | 'sshhelp.step.finish') => screen.getByRole('heading', { name: new RegExp(strings[key]) });
/** Make a key, then download it. */
const makeAndDownload = async () => {
  await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
  await userEvent.click(await screen.findByRole('button', { name: strings['sshhelp.made.download'] }));
};
const zero = (b: Uint8Array) => b.every((x) => x === 0);

beforeEach(() => {
  handed.length = 0;
  saved.length = 0;
  gate = null;
  unsupported = false;
  failSave = false;
  tags.length = 0;
});
afterEach(() => vi.restoreAllMocks());

describe('kit SshKeyHelp: the terminal steps', () => {
  it('each system gets its own commands, all on a key file named for the computer', async () => {
    render(<SshKeyHelp computer="Atlas One" os="linux" />);
    await open();
    await openTerminal();
    expect(screen.getByText(shLine('mkdir -p ~/.ssh'))).toBeInTheDocument();
    expect(screen.getByText(shLine('ssh-keygen -t ed25519 -f ~/.ssh/hoody-atlas-one-ab12 -C hoody-atlas-one-ab12'))).toBeInTheDocument();
    expect(screen.getByText(shLine('cat ~/.ssh/hoody-atlas-one-ab12.pub'))).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['sshhelp.one'], { file: 'hoody-atlas-one-ab12' }))).toBeInTheDocument();
    const os = screen.getByRole('radiogroup', { name: strings['sshhelp.os'] });
    await userEvent.click(within(os).getByRole('radio', { name: strings['sshhelp.os.mac'] }));
    expect(screen.getByText(shLine('pbcopy < ~/.ssh/hoody-atlas-one-ab12.pub'))).toBeInTheDocument();
    await userEvent.click(within(os).getByRole('radio', { name: strings['sshhelp.os.windows'] }));
    expect(screen.getByText(shLine('New-Item -ItemType Directory -Force "$env:USERPROFILE\\.ssh" | Out-Null'))).toBeInTheDocument();
    expect(screen.getByText(shLine('ssh-keygen -t ed25519 -f "$env:USERPROFILE\\.ssh\\hoody-atlas-one-ab12" -C hoody-atlas-one-ab12'))).toBeInTheDocument();
    expect(screen.getByText(shLine('Get-Content "$env:USERPROFILE\\.ssh\\hoody-atlas-one-ab12.pub" | Set-Clipboard'))).toBeInTheDocument();
    expect(screen.getByText(strings['sshhelp.open.windows'])).toBeInTheDocument();
    expect(screen.getByText(strings['sshhelp.note.openssh'])).toBeInTheDocument();
  });

  it('one way is shown at a time: making a key here first, and a button swaps in the terminal and back', async () => {
    render(<SshKeyHelp computer="atlas" os="linux" />);
    await open();
    expect(screen.getByRole('button', { name: strings['sshhelp.make.go'] })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Copy the command/ })).toBeNull();
    await openTerminal();
    expect(screen.getByRole('region', { name: strings['sshhelp.term.title'] })).toHaveFocus();
    expect(screen.queryByRole('button', { name: strings['sshhelp.make.go'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.title'] }));
    expect(screen.getByRole('button', { name: strings['sshhelp.make.go'] })).toHaveFocus();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    await openTerminal();
    // The system first, since the commands follow it; then make, copy and paste.
    expect(screen.getByRole('radiogroup', { name: strings['sshhelp.os'] })).toBeInTheDocument();
    const steps = within(screen.getByRole('list', { name: strings['sshhelp.steps'] })).getAllByRole('listitem');
    expect(steps.map((x) => x.getAttribute('data-step'))).toEqual(['term-make', 'term-copy', 'term-paste']);
  });

  it('each step\'s Copy button names the command, never "Copy Copy …"', async () => {
    render(<SshKeyHelp computer="Atlas One" host="atlas.n12.fixture.invalid" os="mac" />);
    await open();
    await openTerminal();
    expect(screen.getByRole('button', { name: 'Copy the command: Copy the public key' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy the command: Make the key' })).toBeInTheDocument();
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    expect(names.filter((n) => /^copy\s+copy\b/i.test(n))).toEqual([]);
  });

  it('Windows paths are quoted (a profile folder may hold a space); the ssh config keeps ~/', () => {
    const c = sshKeyCommands('windows', 'hoody-k', 'h.example');
    expect(c.move).toBe('Move-Item -LiteralPath "$env:USERPROFILE\\Downloads\\hoody-k" -Destination "$env:USERPROFILE\\.ssh\\hoody-k"');
    expect(c.connect).toBe('ssh -i "$env:USERPROFILE\\.ssh\\hoody-k" -o IdentitiesOnly=yes h.example');
    expect(c.config).toBe('Host h.example\n  IdentityFile ~/.ssh/hoody-k\n  IdentitiesOnly yes');
    const l = sshKeyCommands('linux', 'hoody-k', 'h.example');
    expect(l.move).toBe('mv -n ~/Downloads/"hoody-k" ~/.ssh/hoody-k && chmod 600 ~/.ssh/hoody-k');
    expect(l.connect).toBe('ssh -i ~/.ssh/hoody-k -o IdentitiesOnly=yes h.example');
  });

  it('with an address: connect with that key file, and the config lines for plain ssh; without: the later note', async () => {
    const { unmount } = render(<SshKeyHelp computer="atlas" host="atlas.n12.fixture.invalid" os="mac" />);
    await open();
    await openTerminal();
    expect(screen.getByText(shLine('ssh -i ~/.ssh/hoody-atlas-ab12 -o IdentitiesOnly=yes atlas.n12.fixture.invalid'))).toBeInTheDocument();
    expect(screen.getByText(shLine(/Host atlas\.n12\.fixture\.invalid/))).toBeInTheDocument();
    expect(screen.getByText(shLine(/IdentityFile ~\/\.ssh\/hoody-atlas-ab12\s*$/))).toBeInTheDocument();
    // Only this key is offered: the proxy picks the computer from the first key it accepts.
    expect(screen.getByText(shLine(/^\s*IdentitiesOnly yes\s*$/))).toBeInTheDocument();
    expect(screen.queryByText(strings['sshhelp.connectLater'])).toBeNull();
    unmount();
    render(<SshKeyHelp os="mac" />);
    await open();
    await openTerminal();
    expect(screen.queryByText(shLine(/^ssh -i /))).toBeNull();
    expect(screen.getByText(strings['sshhelp.connectLater'])).toBeInTheDocument();
    expect(screen.getByText(shLine('ssh-keygen -t ed25519 -f ~/.ssh/hoody-key-ab12 -C hoody-key-ab12'))).toBeInTheDocument();
  });

  it('each warning stands at its step: the passphrase and file-exists questions at Make, which half to paste at Copy', async () => {
    render(<SshKeyHelp computer="atlas" os="linux" />);
    await open();
    await openTerminal();
    const step = (id: string) => within(document.querySelector<HTMLElement>(`[data-step="${id}"]`) as HTMLElement);
    expect(step('term-make').getByText(strings['sshhelp.note.folder'])).toBeInTheDocument();
    expect(step('term-make').getByText(strings['sshhelp.note.passphrase'])).toBeInTheDocument();
    expect(step('term-make').getByText(strings['sshhelp.note.exists'])).toBeInTheDocument();
    expect(step('term-copy').getByText(interpolate(strings['sshhelp.note.pub'], { file: 'hoody-atlas-ab12' }))).toBeInTheDocument();
  });

  it('guesses the system from the browser, Linux when unknown; file names keep letters, digits and dashes', () => {
    expect(guessKeyOs('Win32')).toBe('windows');
    expect(guessKeyOs('MacIntel')).toBe('mac');
    expect(guessKeyOs('Linux x86_64')).toBe('linux');
    expect(guessKeyOs('')).toBe('linux');
    expect(sshKeyFileName('Atlas One!')).toBe('hoody-atlas-one');
    expect(sshKeyFileName('Atlas One!', 'x9z0')).toBe('hoody-atlas-one-x9z0');
    expect(sshKeyFileName('--')).toBe('hoody-key');
    expect(sshKeyFileName(undefined)).toBe('hoody-key');
    expect(sshKeyFileName('a; rm -rf ~')).toBe('hoody-a-rm-rf');
    expect(sshKeyFileName('x'.repeat(60))).toBe(`hoody-${'x'.repeat(40)}`);
    expect(sshKeyCommands('linux', 'hoody-a').move).toBe('mv -n ~/Downloads/"hoody-a" ~/.ssh/hoody-a && chmod 600 ~/.ssh/hoody-a');
    // SSH reads its config itself: ~/ on every system, never PowerShell's $env:.
    expect(sshKeyCommands('windows', 'hoody-a', 'h.example').config).toBe('Host h.example\n  IdentityFile ~/.ssh/hoody-a\n  IdentitiesOnly yes');
  });
});

describe('kit SshKeyHelp: a key made in the browser', () => {
  it('downloads the private key once, wipes it, then shows the public line and its steps', async () => {
    render(<SshKeyHelp computer="atlas" host="atlas.n12.fixture.invalid" os="linux" />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    const dl = await screen.findByRole('button', { name: strings['sshhelp.made.download'] });
    // Nothing public before the download: a key whose private half was never saved cannot be set.
    expect(screen.queryByText(/^ssh-ed25519 /)).toBeNull();
    expect(handed).toHaveLength(1);
    await userEvent.click(dl);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toBe('hoody-atlas-ab12');
    // Not left to the browser to guess: Chrome reads an untyped key file as text and saves it as hoody-atlas-ab12.txt.
    expect(saved[0]?.type).toBe('application/octet-stream');
    expect(saved[0]?.text).toMatch(/^-----BEGIN OPENSSH PRIVATE(?:) KEY-----\n[A-Za-z0-9+/=\n]+\n-----END OPENSSH PRIVATE KEY-----\n$/);
    expect(zero(handed[0] as Uint8Array)).toBe(true);
    expect(screen.queryByRole('button', { name: strings['sshhelp.made.download'] })).toBeNull();
    expect(screen.getByText(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5\S+ hoody-atlas-ab12$/)).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['sshhelp.saved.body'], { file: 'hoody-atlas-ab12' }))).toBeInTheDocument();
    expect(screen.getByText(shLine('mv -n ~/Downloads/"hoody-atlas-ab12" ~/.ssh/hoody-atlas-ab12 && chmod 600 ~/.ssh/hoody-atlas-ab12'))).toBeInTheDocument();
    // The private key's text is nowhere on the page.
    expect(document.body.textContent ?? '').not.toContain('PRIVATE KEY');
  });

  it('the download puts the public line, and only that, into the form\'s field; nothing goes there before it', async () => {
    const got: Array<[string, string]> = [];
    render(<SshKeyHelp computer="atlas" os="linux" onKey={(k, file) => { got.push([k, file]); }} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    const dl = await screen.findByRole('button', { name: strings['sshhelp.made.download'] });
    expect(got).toHaveLength(0);
    await userEvent.click(dl);
    expect(got).toHaveLength(1);
    expect(got[0]?.[0]).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5\S+ hoody-atlas-ab12$/);
    expect(got[0]?.[1]).toBe('hoody-atlas-ab12');
    expect(screen.getByText(strings['sshhelp.saved.used'])).toBeInTheDocument();
    // Nothing left to press or to copy for it.
    expect(screen.queryByRole('button', { name: strings['sshhelp.saved.use'] })).toBeNull();
    expect(screen.queryByText(strings['sshhelp.saved.public'])).toBeNull();
  });

  it('"Use this key" is shown off, not hidden, while the field it fills is locked (isDisabled)', async () => {
    const got: string[] = [];
    render(<SshKeyHelp computer="atlas" os="linux" isDisabled onKey={(k) => { got.push(k); }} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['sshhelp.made.download'] }));
    const use = screen.getByRole('button', { name: strings['sshhelp.saved.use'] });
    expect(use).toBeDisabled();
    await userEvent.click(use);
    expect(got).toHaveLength(0);
  });

  // One step is open at a time; the button that was pressed goes with its step, so the focus goes to the next one.
  it('goes step by step: each press closes its step, opens the next and takes the focus there', async () => {
    render(<SshKeyHelp computer="atlas" os="linux" finishesAfterSave onKey={() => true} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    const dl = await screen.findByRole('button', { name: strings['sshhelp.made.download'] });
    expect(document.activeElement).toBe(stepHeading('sshhelp.step.file'));
    const state = (id: string) => document.querySelector(`[data-step="${id}"]`)?.getAttribute('data-state');
    expect([state('file'), state('save')]).toEqual(['now', 'later']);
    // What must be known before the press stands at the press.
    expect(screen.getByText(strings['sshhelp.step.file.why'])).toBeInTheDocument();
    // The other way is gone while a key made here is on its way.
    expect(screen.queryByRole('button', { name: strings['sshhelp.term.fold'] })).toBeNull();
    await userEvent.click(dl);
    expect(document.activeElement).toBe(stepHeading('sshhelp.step.save'));
    expect([state('file'), state('save')]).toEqual(['done', 'now']);
  });

  it('a slow key that is ready leaves the focus where the person moved to', async () => {
    let release = () => {};
    gate = new Promise<void>((r) => (release = r));
    render(
      <>
        <SshKeyHelp computer="atlas" os="linux" onKey={() => true} />
        <input aria-label="elsewhere" />
      </>,
    );
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    const elsewhere = screen.getByRole('textbox', { name: 'elsewhere' });
    await userEvent.click(elsewhere);
    await act(async () => { release(); });
    expect(await screen.findByRole('button', { name: strings['sshhelp.made.download'] })).toBeInTheDocument();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('Discard brings the other way back and gives the focus to Make a key', async () => {
    render(<SshKeyHelp computer="atlas" os="linux" />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['sshhelp.made.discard'] }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    expect(screen.getByRole('button', { name: strings['sshhelp.term.fold'] })).toBeInTheDocument();
  });

  // The order of the last step is the order of the person's hands: a form that shows the commands itself after its save
  // has only "press Save" here; a form that closes on save has the commands here, under the line that says it closes.
  it('the last step says to press the form\'s own save button, by its words; commands wait for the save', async () => {
    const connect = shLine('ssh -i ~/.ssh/hoody-atlas-ab12 -o IdentitiesOnly=yes atlas.n12.fixture.invalid');
    const first = render(<SshKeyHelp computer="atlas" host="atlas.n12.fixture.invalid" os="linux" saveLabel="Replace key" finishesAfterSave onKey={() => true} />);
    await open();
    await makeAndDownload();
    expect(screen.getByText(interpolate(strings['sshhelp.save.press'], { button: 'Replace key' }))).toBeInTheDocument();
    expect(screen.queryByText(connect)).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    first.unmount();
    render(<SshKeyHelp computer="atlas" host="atlas.n12.fixture.invalid" os="linux" saveLabel="Get computer" onKey={() => true} />);
    await open();
    await makeAndDownload();
    const closes = screen.getByText(interpolate(strings['sshhelp.save.closes'], { button: 'Get computer' }));
    expect(closes.compareDocumentPosition(screen.getByText(connect)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // The field and the help say the same thing: what the field no longer holds is offered again, never said to be there.
  describe('the key and the form\'s field', () => {
    const title = () => screen.getByRole('button', { name: strings['sshhelp.title'] });
    const Host = ({ busy = false }: { busy?: boolean }) => {
      const [text, setText] = useState('');
      return (
        <>
          <textarea aria-label="field" value={text} onChange={(e) => setText(e.target.value)} />
          <SshKeyHelp computer="atlas" os="linux" value={text} saveLabel="Save key" finishesAfterSave isDisabled={busy} onKey={setText} />
        </>
      );
    };
    const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'field' });
    const toSaved = async () => {
      await open();
      await makeAndDownload();
    };

    it('cleared by hand: "not in use yet" and "Use this key" bring the same key back, focus on the step', async () => {
      render(<Host />);
      await toSaved();
      const line = field().value;
      expect(line).toMatch(/^ssh-ed25519 /);
      await userEvent.clear(field());
      expect(screen.queryByText(strings['sshhelp.saved.used'])).toBeNull();
      expect(screen.getByText(interpolate(strings['sshhelp.saved.notYetOn'], { computer: 'atlas' }))).toBeInTheDocument();
      expect(screen.getByRole('group', { name: strings['sshhelp.saved.public'] })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.saved.use'] }));
      expect(field().value).toBe(line);
      expect(screen.getByText(strings['sshhelp.saved.used'])).toBeInTheDocument();
      expect(document.activeElement).toBe(stepHeading('sshhelp.step.save'));
    });

    it('"Didn\'t get the file?" empties the field at once and makes another key, which fills it again', async () => {
      tags.push('term', 'one1', 'two2');
      render(<Host />);
      await toSaved();
      expect(field().value).toMatch(/hoody-atlas-one1$/);
      await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.saved.again'] }));
      expect(field().value).toBe('');
      await userEvent.click(await screen.findByRole('button', { name: strings['sshhelp.made.download'] }));
      expect(field().value).toMatch(/hoody-atlas-two2$/);
      expect(title()).toHaveAttribute('aria-expanded', 'true');
    });

    it('"Didn\'t get the file?" leaves another text in the field alone', async () => {
      render(<Host />);
      await toSaved();
      await userEvent.clear(field());
      await userEvent.type(field(), 'my own key');
      await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.saved.again'] }));
      expect(field().value).toBe('my own key');
    });

    it('a field that refuses the key keeps it here, to use again or to copy', async () => {
      render(<SshKeyHelp computer="atlas" os="linux" finishesAfterSave onKey={() => false} />);
      await toSaved();
      expect(screen.queryByText(strings['sshhelp.saved.used'])).toBeNull();
      expect(screen.getByRole('button', { name: strings['sshhelp.saved.use'] })).toBeEnabled();
      expect(screen.getByText(/^ssh-ed25519 /)).toBeInTheDocument();
    });

    it('once the key was sent, neither "press Save" nor "nothing was sent" is said again', async () => {
      let line = '';
      const { rerender } = render(<SshKeyHelp computer="atlas" os="linux" saveLabel="Save key" finishesAfterSave sentKeys={[]} onKey={(k) => { line = k; }} />);
      await toSaved();
      const press = interpolate(strings['sshhelp.save.press'], { button: 'Save key' });
      expect(screen.getByText(press)).toBeInTheDocument();
      rerender(<SshKeyHelp computer="atlas" os="linux" saveLabel="Save key" finishesAfterSave sentKeys={[line]} onKey={() => {}} />);
      expect(screen.queryByText(press)).toBeNull();
      rerender(<SshKeyHelp computer="atlas" os="linux" saveLabel="Save key" finishesAfterSave sentKeys={[line]} value="" onKey={() => {}} />);
      expect(screen.queryByText(interpolate(strings['sshhelp.saved.notYetOn'], { computer: 'atlas' }))).toBeNull();
    });
  });

  it('once downloaded, the ssh config names the browser key, not the terminal steps\' file', async () => {
    tags.push('term', 'brws');
    render(<SshKeyHelp computer="atlas" host="atlas.n12.fixture.invalid" os="linux" />);
    await open();
    await openTerminal();
    expect(screen.getByText(shLine(/IdentityFile ~\/\.ssh\/hoody-atlas-term\s*$/))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.title'] }));
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['sshhelp.made.download'] }));
    expect(saved[0]?.name).toBe('hoody-atlas-brws');
    expect(screen.getByText(shLine(/IdentityFile ~\/\.ssh\/hoody-atlas-brws\s*$/))).toBeInTheDocument();
    expect(screen.queryByText(shLine(/IdentityFile ~\/\.ssh\/hoody-atlas-term\s*$/))).toBeNull();
  });

  it('Discard and unmount wipe a key not yet downloaded; nothing is downloaded', async () => {
    const { unmount } = render(<SshKeyHelp computer="atlas" os="linux" />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    await screen.findByRole('button', { name: strings['sshhelp.made.download'] });
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.made.discard'] }));
    expect(zero(handed[0] as Uint8Array)).toBe(true);
    expect(screen.getByRole('button', { name: strings['sshhelp.make.go'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    await screen.findByRole('button', { name: strings['sshhelp.made.download'] });
    expect(zero(handed[1] as Uint8Array)).toBe(false);
    unmount();
    expect(zero(handed[1] as Uint8Array)).toBe(true);
    expect(saved).toHaveLength(0);
  });

  it('a key that arrives after the place ended is wiped as it arrives, never offered', async () => {
    let release = () => {};
    gate = new Promise<void>((r) => (release = r));
    const { unmount } = render(<SshKeyHelp computer="atlas" os="linux" />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    unmount();
    await act(async () => {
      release();
      await gate;
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(handed).toHaveLength(1);
    expect(zero(handed[0] as Uint8Array)).toBe(true);
    expect(saved).toHaveLength(0);
  });

  it('a browser without Ed25519 gets the terminal steps instead', async () => {
    unsupported = true;
    render(<SshKeyHelp computer="atlas" os="linux" />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    expect(await screen.findByText(strings['sshhelp.make.unsupported'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['sshhelp.made.download'] })).toBeNull();
    // They show by themselves with the focus on them, and nothing leads back to a way that cannot work here.
    expect(screen.getByRole('region', { name: strings['sshhelp.term.title'] })).toHaveFocus();
    expect(screen.queryByRole('button', { name: strings['sshhelp.make.title'] })).toBeNull();
    expect(screen.getByText(shLine('ssh-keygen -t ed25519 -f ~/.ssh/hoody-atlas-ab12 -C hoody-atlas-ab12'))).toBeInTheDocument();
  });
});

describe('kit SshKeyHelp: a download that fails', () => {
  it('wipes the key and offers nothing public when the download throws', async () => {
    failSave = true;
    render(<SshKeyHelp computer="atlas" os="linux" onKey={() => {}} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.make.go'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['sshhelp.made.download'] }));
    expect(zero(handed[0] as Uint8Array)).toBe(true);
    expect(screen.getByText(strings['sshhelp.made.notSaved'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['sshhelp.saved.use'] })).toBeNull();
    expect(screen.queryByText(/^ssh-ed25519 /)).toBeNull();
    expect(screen.getByRole('button', { name: strings['sshhelp.make.go'] })).toBeInTheDocument();
  });
});

describe('kit sshKey: the tag', () => {
  it('is four lowercase letters or digits, and new each time', async () => {
    const actual = await vi.importActual<typeof SshKeyMod>('./sshKey');
    const tags = new Set(Array.from({ length: 50 }, () => actual.sshKeyTag()));
    for (const x of tags) expect(x).toMatch(/^[a-z0-9]{4}$/);
    expect(tags.size).toBeGreaterThan(40);
  });
});

describe('kit sshKey: OpenSSH formats', () => {
  it('the private file is openssh-key-v1 with no cipher, matching check numbers and the public key inside', async () => {
    const pair = await real.makeSshKey('t');
    if (!pair) throw new Error('this runtime has no Ed25519');
    const text = new TextDecoder().decode(pair.privateFile);
    const body = Uint8Array.from(atob(text.split('\n').slice(1, -2).join('')), (c) => c.charCodeAt(0));
    expect(new TextDecoder().decode(body.slice(0, 15))).toBe('openssh-key-v1\0');
    expect(text.split('\n').slice(1, -3).every((l) => l.length === 70)).toBe(true);
    // The public blob sits in the file as bytes (compared as char codes: no text decoder remaps any byte).
    const pubBlob = atob(pair.publicLine.split(' ')[1] ?? '');
    expect(String.fromCharCode(...body)).toContain(pubBlob);
    // The seed in, wiped buffers out: the same seed gives the same file twice (nothing else random but `check`).
    const seed = new Uint8Array(32).fill(7);
    const pub = new Uint8Array(32).fill(9);
    const a = openSshPrivate(seed, pub, 'c', 1);
    const b = openSshPrivate(seed, pub, 'c', 1);
    expect(a).toEqual(b);
    expect(seed.every((x) => x === 7)).toBe(true);
  });
});

// The help fills the form's field, so it leaves the field alone while the enclosing Form is locked: "Use this key" is
// there then, and waits. Making another key sends nothing to the form and stays live.
describe('kit SshKeyHelp: inside a locked Form', () => {
  it('the form gets no key; "Use this key" is off until the lock goes, Make another stays live', async () => {
    const got: string[] = [];
    const Host = ({ locked }: { locked: boolean }) => (
      <Form locked={locked} onSubmit={() => undefined}>
        <SshKeyHelp computer="atlas" os="linux" onKey={(k) => { got.push(k); }} />
      </Form>
    );
    const { rerender } = render(<Host locked />);
    await open();
    await makeAndDownload();
    const use = screen.getByRole('button', { name: strings['sshhelp.saved.use'] });
    expect(use).toBeDisabled();
    await userEvent.click(use);
    expect(got).toEqual([]);
    expect(screen.getByRole('button', { name: strings['sshhelp.saved.again'] })).toBeEnabled();
    rerender(<Host locked={false} />);
    expect(use).toBeEnabled();
    await userEvent.click(use);
    expect(got).toHaveLength(1);
    // Locked again (the save is out): a new key does not take the sent one out of the field.
    rerender(<Host locked />);
    await userEvent.click(screen.getByRole('button', { name: strings['sshhelp.saved.again'] }));
    expect(got).toHaveLength(1);
  });
});

describe('kit SshKeyFinish', () => {
  it('named for the computer, it starts with "now uses the key", which takes the focus; without, it takes none', () => {
    const { unmount } = render(<SshKeyFinish file="hoody-atlas-ab12" host="atlas.n12.fixture.invalid" os="linux" savedOn="atlas" />);
    expect(screen.getByText(interpolate(strings['sshhelp.done'], { computer: 'atlas' })).closest('p')).toHaveFocus();
    expect(screen.getByText(shLine('ssh -i ~/.ssh/hoody-atlas-ab12 -o IdentitiesOnly=yes atlas.n12.fixture.invalid'))).toBeInTheDocument();
    unmount();
    render(<SshKeyFinish file="hoody-atlas-ab12" os="linux" />);
    expect(document.body).toHaveFocus();
    expect(screen.getByText(strings['sshhelp.connectLater'])).toBeInTheDocument();
  });
});
