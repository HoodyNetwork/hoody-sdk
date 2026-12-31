// The foot of the menu's area "Computers": servers over SSH that are no Hoody computers. The kept ones (the account's, on every
// device: core/sshServers) stand under one heading, each with its "..."; the way to a new one stands last, also while none is kept.
import { capture, forgetSshServer, keepSshServer, refreshSshServers, useSshServers, type KeptSsh, type SshKeptWhy } from '@core';
import { noServerYet, PixelSign, showToast, useServerStep, type MenuEntry } from '@kit';
import { sshWindow } from '@kit/quick/ssh';
import { useStrings } from '@kit/strings';
import { Group, Row, useMenu } from './AreasRow';
import { useShellData } from './context';
import strings from './SshServers.strings.en.json';

const face = () => <PixelSign name="terminal" size={20} />;

export function SshServers() {
  const t = useStrings(strings);
  const { follow } = useMenu();
  const { computers } = useShellData();
  const { s, list } = useSshServers();
  // One of the person's computers opens the connection: with no server there is no way to a new one. Kept ones stay.
  const none = noServerYet(useServerStep()?.mode);
  const ask = (a: Parameters<typeof sshWindow.open>[0]) => { follow(); sshWindow.open(a); };
  const body = (why: SshKeptWhy) => (why === 'full' || why === 'foreign' ? undefined : t('failed.body'));
  const forget = async (k: KeptSsh): Promise<void> => {
    const from = capture(null);
    const why = await forgetSshServer(k.id);
    if (why === 'gone') return;
    if (why) { showToast({ tone: 'error', title: t('failed', { name: k.name }), body: body(why), action: { from, label: t('forget'), onAction: () => forget(k) } }); return; }
    showToast({ tone: 'info', title: t('forgotten', { name: k.name }), action: { from, label: t('undo'), onAction: () => putBack(k) } });
  };
  // Undo that did not come through: it is still out of the menu, and Undo stays there to press.
  const putBack = async (k: KeptSsh): Promise<void> => {
    const from = capture(null);
    const why = await keepSshServer(k);
    if (why && why !== 'gone') showToast({ tone: 'error', title: t('forgotten', { name: k.name }), body: body(why), action: { from, label: t('undo'), onAction: () => putBack(k) } });
  };
  const menuOf = (k: KeptSsh): MenuEntry[] => [
    { id: 'open', label: t('open'), icon: 'terminal', onAction: () => ask({ how: 'open', kept: k }) },
    { id: 'change', label: t('change'), icon: 'pen', opens: true, onAction: () => ask({ how: 'change', kept: k }) },
    '-',
    { id: 'forget', label: t('forget'), icon: 'trash', tone: 'danger', onAction: () => { void forget(k); } },
  ];
  if (none && !list.length && s !== 'failed') return null;
  return (
    <Group title={list.length || s === 'failed' ? t('title') : undefined}>
      {list.map((k) => {
        const via = computers.find((c) => c.id === k.computer)?.name;
        const to = `${k.user}@${k.host}${k.port === 22 ? '' : ':' + k.port}`;
        return <Row key={k.id} id={'ssh/' + k.id} name={k.name} face={face()} sub={via ? t('via', { name: via }) : to} tip={via ? t('tip', { to, name: via }) : to} menu={menuOf(k)} onPress={() => ask({ how: 'open', kept: k })} />;
      })}
      {/* Not reached, and none known from before: said, so nobody thinks theirs are lost. */}
      {s === 'failed' && !list.length && <Row id="ssh-again" name={t('unread')} face={face()} sub={t('unread.again')} onPress={() => { void refreshSshServers(); }} />}
      {!none && <Row id="ssh-new" name={t('new')} face={face()} tip={t('new.tip')} onPress={() => ask({ how: 'new' })} />}
    </Group>
  );
}
