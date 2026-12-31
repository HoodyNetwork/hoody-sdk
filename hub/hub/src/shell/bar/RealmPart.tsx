// The realm in the bar: the Hub's one dropdown over the realms, with rename, share and new in its foot.
import { Button, Link } from 'react-aria-components';
import { useGo } from '@kit/nav';
import { Spinner } from '@kit/states/States';
import { useStrings } from '@kit/strings';
import { RealmSign } from '@kit';
import { Pick, type PickRow } from '@kit/pick';
import { switchTarget, useShellData } from '../context';
import { RealmHelp } from '../RealmHelp';
import words from '../realmHelp.strings.en.json';
import { shownRealmName } from '../realmName';
import { useRealmActions } from '../Switchers';
import shell from '../strings.en.json';
import { useSwitchMark } from './switchMark';
import { useSwitchHere } from '../way/way';
import s from './bar.module.css';

export function RealmPart() {
  const h = useStrings(shell), w = useStrings(words);
  const go = useGo();
  const data = useShellData();
  const { share, create, rename, limit } = useRealmActions();
  const switching = useSwitchHere();
  const mark = useSwitchMark('realm', 'Alt+R');
  if (!data.realms.length && !create) return null;
  const every = { id: 'all', name: h('top.realmAll'), mark: <RealmSign /> } satisfies PickRow;
  const rows: PickRow[] = [
    ...(data.setRealm && data.realms.length ? [every] : []),
    ...data.realms.map((r): PickRow => ({
      id: r.id, name: r.name, mark: <RealmSign color={r.color} />, flat: true,
      // A shared access has one realm and no list to count from: nothing is on its way, so nothing is said.
      ...(typeof r.computers === 'number' ? { bits: [{ text: h('top.realmComputers', { count: r.computers }) }] } : data.setRealm ? { bits: [{ text: w('uncounted') }] } : {}),
    })),
  ];
  const known = rows.find((r) => r.id === data.realmId);
  const shown: PickRow = { ...(known ?? every), name: shownRealmName(data, h('top.realmAll'), h('top.realmThis')) };
  const going = switchTarget(data, h('top.realmAll'));
  const label = !going ? h('top.realm') : going.name !== null ? h('top.realmSwitching', { realm: going.name }) : h('top.realmSwitchingUnnamed');
  // The limit concerns only a person who may make realms; more of them can be had before it is reached too.
  const full = !!create && limit.reached;
  const more = create ? limit.use?.link : undefined;
  return <span ref={mark} className={s.realm} data-going={going ? '' : undefined}>
    <Pick label={label} className={s.pick} plain memory="realm" rows={rows} fieldRow={shown} fieldBits={[]} value={data.realmId} searchPlaceholder={h('top.realmSearch')}
      onChange={(id) => { if (id !== data.realmId) switching(() => data.setRealm?.(id)); }} onOpenChange={(open) => { if (open) data.refreshRealms?.(); }}
      top={(close) => <RealmHelp onFollow={close} />}
      add={create && !limit.reached ? { label: h('top.newRealm'), ...(limit.use ? { note: limit.use.name } : {}), onPress: () => go(create) } : undefined}
      foot={share || rename || full || more ? (close) => <>
        {full && <span className={s.footNote}>{limit.reason}</span>}
        {more && <Link className={s.footButton} href={more.href} onPress={close}>{more.label}</Link>}
        {rename && <Button className={s.footButton} onPress={() => { close(); rename(); }}>{h('top.renameRealms')}</Button>}
        {share && <Link className={s.footButton} href={share} onPress={close}>{h(known && known !== every ? 'top.shareRealm' : 'top.shareARealm')}</Link>}
      </> : undefined} />
    {going && <Spinner />}
  </span>;
}
