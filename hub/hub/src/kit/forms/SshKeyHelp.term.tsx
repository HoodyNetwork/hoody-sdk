// SshKeyHelp in the terminal: the same fold and system choice as the web, and the web's terminal steps in the web's order
// (make, copy, paste; connecting last, for after the save), each with its one command and the warnings that belong to it
// (SshKeyHelp.pure.ts holds the commands). One difference. "Make one here" is the web's browser-made key, downloaded once to the person's own
// machine. A terminal Hub runs on a computer (often over SSH), so a key made here would be written where the Hub runs,
// not where the person connects from, and its private half would have to travel. The terminal never makes a key: that
// section is a hand-off to the web Hub, and it stands last: the ssh-keygen steps are the terminal's way. So the props that
// follow a key made here (`onKey`, `sentKeys` and the like) never come into play.
// The first system shown is the one this terminal runs on (process.platform: darwin is macOS, never Windows), else the
// `os` prop; the person switches it to their own machine's.
import { useState, type ReactNode } from 'react';
import type * as Web from './SshKeyHelp';
import { Box, Text } from '../../term/prim';
import { Disclosure } from '../controls/Disclosure';
import { SegmentedControl } from '../controls/SegmentedControl';
import { CodeBlock, type CodeLine } from '../data/Ids';
import { Handoff } from '../states/Handoff';
import { useStrings } from '../strings';
import { OSES, guessKeyOs as guessFrom, sshKeyCommands, type KeyOs } from './SshKeyHelp.pure';
import { sshKeyFileName, sshKeyTag } from './sshKey';
import strings from './SshKeyHelp.strings.en.json';
import termStrings from './term.strings.en.json';

export { sshKeyCommands, type KeyOs } from './SshKeyHelp.pure';
export type { SshKeyHelpProps, SshKeyFinishProps } from './SshKeyHelp';

/** With a platform string the web's rule; without one the system this terminal runs on: there is no browser to ask. */
export const guessKeyOs: typeof Web.guessKeyOs = (platform) => (platform === undefined ? termOs() : guessFrom(platform));

/** The system this terminal runs on, as a KeyOs (Node's names: win32, darwin, linux, ...). */
function termOs(): KeyOs {
  const p = (globalThis as { process?: { platform?: string } }).process?.platform ?? '';
  return p === 'win32' ? 'windows' : p === 'darwin' ? 'mac' : 'linux';
}

const Para = ({ children, muted = true }: { children: string; muted?: boolean }) => (
  <Text colour={muted ? 'muted' : undefined}>
    {children}
  </Text>
);

function OsChoice({ value, onChange }: { value: KeyOs; onChange: (os: KeyOs) => void }) {
  const t = useStrings(strings);
  return <SegmentedControl label={t('sshhelp.os')} items={OSES.map((id) => ({ id, label: t(`sshhelp.os.${id}`) }))} value={value} onChange={onChange} />;
}

/** One command to copy. Its copy button is named by its step; the step's own line stands right above it. */
function Command({ name, code }: { name: string; code: string }) {
  const t = useStrings(strings);
  const line: CodeLine = { code, copyLabel: t('sshhelp.copyStep', { caption: name }) };
  return <CodeBlock lang="shell" lines={[line]} />;
}

/** A numbered step: its name, then what belongs to it. */
function Step({ n, name, children }: { n: number; name: string; children: ReactNode }) {
  return (
    <Box gap={0} sem={{ role: 'region', name }}>
      <Text bold>{`${n}. ${name}`}</Text>
      {children}
    </Box>
  );
}

/** The SSH config lines, for a shorter command. */
function Shorter({ path, code }: { path: string; code: string }) {
  const t = useStrings(strings);
  return (
    <Box gap={0}>
      <Para>{t('sshhelp.config', { path })}</Para>
      <CodeBlock label={t('sshhelp.configName')} code={code} lang="shell" />
    </Box>
  );
}

/** Terminal SshKeyFinish — guide the final steps after key creation. */
export const SshKeyFinish: typeof Web.SshKeyFinish = ({ file, host, os, savedOn }) => {
  const t = useStrings(strings);
  const [shown, setShown] = useState<KeyOs>(() => os ?? termOs());
  const k = sshKeyCommands(shown, file, host);
  return (
    <Box gap={1}>
      {savedOn !== undefined && <Para muted={false}>{t('sshhelp.done', { computer: savedOn })}</Para>}
      <OsChoice value={shown} onChange={setShown} />
      <Box gap={0}>
        <Para muted={false}>{t(`sshhelp.open.${shown}`)}</Para>
        <Command name={t('sshhelp.saved.steps')} code={`${k.folder}\n${k.move}`} />
        <Para>{t(`sshhelp.moves.${shown}`)}</Para>
        <Para>{t('sshhelp.moveElsewhere')}</Para>
      </Box>
      {k.connect ? (
        <Box gap={0}>
          <Para muted={false}>{t('sshhelp.connect.now')}</Para>
          <Command name={t('sshhelp.connect')} code={k.connect} />
        </Box>
      ) : (
        <Para>{t('sshhelp.connectLater')}</Para>
      )}
    </Box>
  );
};

/** Terminal SshKeyHelp — show the available instructions for providing a public key. */
export const SshKeyHelp: typeof Web.SshKeyHelp = ({ host, computer, os, defaultExpanded }) => {
  const t = useStrings(strings);
  const tt = useStrings(termStrings);
  const [shown, setShown] = useState<KeyOs>(() => os ?? termOs());
  const [expanded, setExpanded] = useState(defaultExpanded ?? false);
  // One tag per mount, so every command shown names the same new file (as on the web).
  const [tag] = useState(sshKeyTag);
  const file = sshKeyFileName(computer, tag);
  const k = sshKeyCommands(shown, file, host);
  return (
    <Disclosure title={t('sshhelp.title')} isExpanded={expanded} onExpandedChange={setExpanded}>
      <Box gap={1}>
        <OsChoice value={shown} onChange={setShown} />
        <Step n={1} name={t('sshhelp.makeCmd')}>
          <Para muted={false}>{t(`sshhelp.open.${shown}`)}</Para>
          <Command name={t('sshhelp.makeCmd')} code={`${k.folder}\n${k.make}`} />
          <Para>{t('sshhelp.note.folder')}</Para>
          <Para>{t('sshhelp.note.passphrase')}</Para>
          <Para>{t('sshhelp.note.exists')}</Para>
          {shown === 'windows' && <Para>{t('sshhelp.note.openssh')}</Para>}
        </Step>
        <Step n={2} name={t(`sshhelp.copy.${shown}`)}>
          <Command name={t(`sshhelp.copy.${shown}`)} code={k.copy} />
          <Para>{t('sshhelp.note.pub', { file })}</Para>
        </Step>
        <Step n={3} name={t('sshhelp.paste')}>
          <Para>{t('sshhelp.one', { file })}</Para>
        </Step>
        {k.connect && k.config ? (
          <Box gap={0} sem={{ role: 'region', name: t('sshhelp.connect.after') }}>
            <Text bold>{t('sshhelp.connect.after')}</Text>
            <Command name={t('sshhelp.connect')} code={k.connect} />
            <Shorter path={k.configPath} code={k.config} />
          </Box>
        ) : (
          <Para>{t('sshhelp.connectLater')}</Para>
        )}
        <Box gap={0} sem={{ role: 'region', name: t('sshhelp.make.title') }}>
          <Text bold>{t('sshhelp.make.title')}</Text>
          <Handoff reason={tt('sshhelp.makeReason')} />
        </Box>
      </Box>
    </Disclosure>
  );
};
