// Security, said once: six signs with their limits on hover, and one window with the complete list. Only what the docs, the terms or
// the API say, each with what it does not do. Where the terms name a limit, their own words stand here with a link to them.
import { Button, Dialog, Drawing, InfoTip, Link, PixelSign, useStrings, useWindow, type PixelSignName } from '@kit';
import type { Art } from '@kit/drawings/shapes';
import { Fragment } from 'react';
import { SITE } from '../plans-compare-logic';
import { artAlone, artFirewall, artLockedDrive, artSafeAddress, artSshKey, artWhoGetsIn } from './safety.pictures';
import type { W } from './words';
import strings from './strings.en.json';
import s from './safety.module.css';

type Sign = 'alone' | 'disks' | 'firewall' | 'open' | 'https' | 'ssh';
const SIGNS: readonly (readonly [Sign, PixelSignName, Art])[] = [
  ['alone', 'lock', artAlone], ['disks', 'disk', artLockedDrive], ['firewall', 'shield', artFirewall],
  ['open', 'key', artWhoGetsIn], ['https', 'web', artSafeAddress], ['ssh', 'terminal', artSshKey],
];
const MORE = ['shared', 'vms', 'updates', 'keys', 'twofa', 'log'] as const;
const LIMITS = ['raid', 'snaps', 'backups', 'host'] as const;

/** Two of them in one line of a card. */
export function SafeLine({ w }: { w: W }) {
  return <>{(['disks', 'firewall'] as const).map((id, i) => <Fragment key={id}>{i > 0 && ' · '}<InfoTip text={w(`safe.${id}.tip`)} subject={w(`safe.${id}`)}>{w(`safe.${id}.short`)}</InfoTip></Fragment>)}</>;
}

/** The six signs and the way to the complete list. */
export function Safety() {
  const w = useStrings(strings);
  const [open, setOpen] = useWindow('security');
  return (
    <div className={s.safety}>
      <div className={s.top}><h3>{w('safe')}</h3><Button variant="secondary" size="sm" onPress={() => setOpen(true)}>{w('safe.all')}</Button></div>
      <ul className={s.signs}>
        {SIGNS.map(([id, sign, art]) => <li key={id}><span className={s.large}><Drawing art={art} grain={1} /></span><span className={s.small}><PixelSign name={sign} size={18} /></span><InfoTip text={w(`safe.${id}.tip`)} subject={w(`safe.${id}`)}>{w(id === 'alone' ? 'safe.alone.bare' : `safe.${id}`)}</InfoTip></li>)}
      </ul>
      {open && (
        <Dialog overlayId="billing-security" isOpen onOpenChange={(on) => { if (!on) setOpen(false); }} sign="shield" scene="server" title={w('safe')} why={w('safe.why')} cancelLabel={w('safe.close')}>
          <div className={s.list}>
            <dl>{SIGNS.map(([id]) => <div key={id}><dt>{w(id === 'alone' ? 'safe.alone.bare' : `safe.${id}`)}</dt><dd>{w(`safe.${id}.tip`)}</dd></div>)}</dl>
            <h3>{w('safe.more')}</h3>
            <dl>{MORE.map((id) => <div key={id}><dt>{w(`safe.${id}`)}</dt><dd>{w(`safe.${id}.tip`)}</dd></div>)}</dl>
            <h3>{w('safe.limits')}</h3>
            <dl>{LIMITS.map((id) => <div key={id}><dt>{w(`safe.${id}`)}</dt><dd>{w(`safe.${id}.tip`)}{(id === 'backups' || id === 'host') && <> <Link href={SITE.terms}>{w('safe.terms')}</Link></>}</dd></div>)}</dl>
          </div>
        </Dialog>
      )}
    </div>
  );
}
