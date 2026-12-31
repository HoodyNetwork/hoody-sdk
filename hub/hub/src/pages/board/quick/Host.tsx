// The small window behind "Connect to an SSH server" in the Computers menu, and behind the servers kept there (kit/quick/ssh).
//   - The form is the Board's own (parts/SshForm): the same fields, the same create on the chosen computer, the same words when
//     it did not start or the answer was lost. Here a started connection opens as a terminal of its own, not as a tile.
//   - A kept server opens at once: a connection to it that still runs on that computer is shown again, else a new one starts.
//     What stands in the way (its computer is off, a refusal) is said in the filled-in window.
//   - Change only stores; it connects to nothing.
//   - Of the sign-in only its kind is kept ("password", "key"), so that the window asks for it: never the password or the key.
import { capture, computerState, KEPT_MAX, KEPT_NAME_MAX, keepSshServer, useCore, useCurrentComputer, useRealms, useSshServers, type KeptSsh } from '@core';
import { Dialog, TextField, showToast, useGo, useStrings } from '@kit';
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sshWindow, type SshAsk } from '../../../kit/quick/ssh';
import { handleOf, useBoardComputers } from '../computers';
import { useStoredBoards } from '../data';
import { links, programViewPath } from '../links';
import { isProgramTile, type Tile } from '../model/boards';
import { SshForm, SshLocked, type SshFoot } from '../parts/SshForm';
import type { SignWay } from '../parts/sshSecret';
import signStrings from '../parts/sshSign.strings.en.json';
import { sshLabel, type Ssh } from '../sshRules';
import { sameSsh } from '../termSessions';
import strings from './strings.en.json';

export function SshHost() {
  const ask = useSyncExternalStore(sshWindow.subscribe, sshWindow.asked, sshWindow.asked);
  const { account } = useCore();
  const realm = useRealms().selected;
  // Another account or realm: other computers, so nothing half typed goes on there.
  const at = `${account ?? ''}\n${realm}`;
  const was = useRef(at);
  useEffect(() => { if (was.current !== at) { was.current = at; sshWindow.close(); } }, [at]);
  return ask ? <SshWindow key={ask.n} ask={ask} /> : null;
}

function SshWindow({ ask }: { ask: SshAsk }) {
  const t = useStrings(strings);
  const ts = useStrings(signStrings);
  const go = useGo();
  const of = ask.how === 'new' ? null : ask.kept;
  // Of a long list the further pages are read only when the kept one's computer is not on the first.
  const list = useBoardComputers((rows) => of !== null && !rows.some((c) => c.id === of.computer));
  const rows = list.rest === 'reading' ? null : list.rows;
  const boards = useStoredBoards();
  const kept = useSshServers();
  // This sign-in may not read the vault, or a newer Hoody wrote the list: nothing can be kept, and the field says so.
  const cannot = kept.s === 'right' || kept.s === 'foreign' ? kept.s : null;
  const [name, setName] = useState(of?.name ?? '');
  // As it is kept: a pasted tab or line break would make the row unreadable (core/sshServers parseKept).
  const as = name.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  const [filled, setFilled] = useState(false);
  const send = useRef<(() => void) | null>(null);
  const [foot, setFoot] = useState<SshFoot>({ ready: false, busy: false, locked: false, sent: false, trust: false });
  const way = useRef<SignWay>('password');
  const close = () => sshWindow.close();

  const show = (computer: { id: string; name: string }, session: number) => {
    close();
    go(programViewPath({ handle: handleOf(computer), program: 'terminal', session }));
  };
  const store = (ssh: Ssh, computer: string) => {
    if (!as || cannot) return;
    // A kept one that only opened stays as it is, also where another device has just changed it.
    const sign = way.current === 'computer' ? undefined : way.current;
    if (of && ask.how === 'open' && as === of.name && sameSsh(ssh, of) && computer === of.computer && sign === of.sign) return;
    const one: KeptSsh = { id: of?.id ?? crypto.randomUUID().slice(0, 13), name: as, host: ssh.host, user: ssh.user, port: ssh.port, computer, ...(sign ? { sign } : {}) };
    // The window is closed by then: what went wrong is said beside the page, with a way to try once more.
    const save = async (): Promise<void> => {
      const from = capture(null);
      const why = await keepSshServer(one);
      if (why && why !== 'gone') showToast({ tone: 'error', title: t('notKept', { name: as }), body: t(`not.${why}`, { n: KEPT_MAX }), action: { from, label: t('again'), onAction: save } });
    };
    void save();
  };

  // A new one goes through the computer the page shows, where that one runs; else the form takes the first that does.
  const [here] = useState(useCurrentComputer()?.container.id);
  const start = of?.computer ?? list.rows?.find((c) => c.id === here && computerState(c.status) === 'running')?.id;
  // The window is closed by then: the connection it asked for runs after all.
  const late = (c: { id: string; name: string }, session: number, ssh: Ssh) => {
    store(ssh, c.id);
    showToast({ tone: 'info', title: t('late', { to: sshLabel(ssh.user, ssh.host, ssh.port) }), action: { from: capture(null), label: t('late.show'), onAction: () => { show(c, session); } } });
  };

  // Terminal numbers a saved Board already uses on that computer: a new connection must not appear in one of its tiles.
  const tiles: readonly (Tile | null)[] = boards ? [...boards.boards.flatMap((b) => Object.values(b.tiles)), ...boards.recents] : [];
  const taken = (id: string) => tiles.flatMap((x) => (isProgramTile(x) && x.computer === id && x.program === 'terminal' ? [x.session] : []));
  const full = !of && kept.list.length >= KEPT_MAX && as !== '';
  return (
    <Dialog overlayId="board-ssh-server" sign="terminal" scene="terminal" isOpen onOpenChange={(o) => { if (!o) close(); }}
      title={ask.how === 'new' ? t('title') : t(ask.how === 'open' ? 'title.open' : 'title.change', { name: ask.kept.name })} why={t('why')} size="lg"
      dirty={!foot.sent && (filled || name !== (of?.name ?? ''))} busy={foot.busy && ask.how !== 'open'}
      {...(foot.ready ? { primaryLabel: ask.how === 'change' ? t('save') : foot.trust ? ts('trust') : t('connect'), onPrimary: () => send.current?.(), primaryDisabled: foot.locked || (ask.how === 'change' && !!cannot), busy: foot.busy } : {})}>
      <SshForm computers={rows} failed={list.failed} complete={list.complete} onRetry={list.retry} taken={taken} onBack={close} onDirty={setFilled}
        {...(start ? { fromId: start } : {})}
        {...(of ? { prefill: { host: of.host, user: of.user, port: String(of.port) } } : {})}
        own={{
          send, onFoot: setFoot, way,
          // One kept before there was a choice opens with a key on its computer, at once, as it always did.
          ...(of ? { sign: of.sign ?? 'computer' } : {}),
          // Without the right to the vault nothing would be changed: the field says why.
          blocked: full || (ask.how === 'change' && (!as || !!cannot)),
          start: ask.how === 'open', reuse: ask.how === 'open', onLate: late,
          ...(ask.how === 'change' ? { save: (ssh: Ssh, computer: string) => { store(ssh, computer); close(); } } : {}),
        }}
        onPick={(tile) => {
          const c = list.rows?.find((x) => 'computer' in tile && x.id === tile.computer);
          if (!('ssh' in tile) || !tile.ssh || !c) { close(); go(links.board); return; }
          store(tile.ssh, c.id);
          show(c, tile.session);
        }}>
        <NameField how={ask.how} cannot={cannot} full={full} empty={!as} value={name} onChange={setName} />
      </SshForm>
    </Dialog>
  );
}

function NameField({ how, cannot, full, empty, value, onChange }: { how: SshAsk['how']; cannot: 'right' | 'foreign' | null; full: boolean; empty: boolean; value: string; onChange: (v: string) => void }) {
  const t = useStrings(strings);
  const locked = useContext(SshLocked);
  return (
    <TextField label={t('name')} description={cannot === 'right' ? t('not.right') : cannot === 'foreign' ? t('not.foreign') : how === 'new' ? t('name.help') : t('name.kept')} placeholder={cannot ? undefined : t('name.placeholder')} value={value} maxLength={KEPT_NAME_MAX} onChange={onChange} isDisabled={locked || !!cannot}
      errorMessage={full ? t('full', { n: KEPT_MAX }) : how === 'change' && empty ? t('name.empty') : undefined} />
  );
}
