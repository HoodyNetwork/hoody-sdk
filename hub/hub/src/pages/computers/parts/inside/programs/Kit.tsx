// Hoody's own programs: the ones with a page open here, the ones scripts call give their address, and how each runs.
import { AddressText, CopyButton, Disclosure, QrButton, openOutside, qrReachOf, useStrings } from '@kit';
import { computerSel } from '@core';
import type { ReactNode } from 'react';
import { links as filesLinks, useMountEntry } from '../../../../files/links';
import { KIT_PROGRAMS, boardSession } from '../../../links';
import { bucket } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer } from '../../../types';
import { kitProgramUrl } from '../../../urls';
import { ProgramActions } from '../../ProgramActions';
import { PressRow, Rows } from '../../TabA';
import { Row, RowActions } from '../../TabRows';
import { KIT_ICON, KIT_SIGN } from './kitIcon';
import s from './programs.module.css';
import strings from './strings.en.json';

const OPEN = KIT_PROGRAMS.filter((p) => p.use === 'open' && p.key !== 'workspaces');
const CODE = KIT_PROGRAMS.filter((p) => p.use === 'code');

export function Kit({ c, who, runs }: { c: Computer; /** Who can open them: one rule for all. */ who: ReactNode; /** The programs behind them, with their state and actions. */ runs: ReactNode }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const state = bucket(c.status);
  const running = state === 'running';
  const off = running ? undefined : c.server_expired === true ? tp('ov.expiredBandNoDate', { name: c.name }) : state === 'stopped' ? tp('connect.linksStopped', { name: c.name }) : tp(`state.${state}`);
  const mount = useMountEntry({ name: c.name, url: kitProgramUrl(c, 'files') ?? '', pcHref: filesLinks.pc(computerSel(c)) });
  return (
    <>
      {off ? <p className={s.quiet}>{off}</p> : null}
      <div className={s.kitWho}><span className={s.quiet}>{t('who.them')}</span>{who}</div>
      <Rows label={t('kit')}>
        {OPEN.map(({ key: p, slug }) => {
          const url = kitProgramUrl(c, slug);
          if (!url) return null;
          const what = tp(`program.${p}`);
          return (
            <PressRow key={p} icon={KIT_ICON[p]} sign={KIT_SIGN[p]} name={what} isDisabled={!running} onPress={() => openOutside(url)}
              {...(p === 'notifications' ? { about: tp('connect.notificationsAbout', { name: c.name || tp('computer.this') }), aboutShown: true } : {})}
              meta={null}
              actions={
                <ProgramActions c={c} url={url} what={what} reach={qrReachOf(slug)} board={{ program: p, session: boardSession(p) }} off={off} extra={p === 'files' ? mount.entries : []}>
                  {p === 'files' ? mount.dialog : null}
                </ProgramActions>
              } />
          );
        })}
      </Rows>
      <Disclosure title={tp('connect.api')} description={tp('connect.apiLede')} level={3}>
        <Rows label={tp('connect.api')}>
          {CODE.map(({ key: p, slug }) => {
            const url = kitProgramUrl(c, slug);
            const what = tp(`program.${p}`);
            return url ? (
              <Row key={p} icon={KIT_ICON[p]} name={what} meta={<AddressText url={url} open={false} />} actions={
                <RowActions label={tp('use.actions', { what })}>
                  <CopyButton text={url} label={tp('copy.what', { what })} size="md" />
                  <QrButton url={url} name={what} reach={qrReachOf(slug)} resetKey={c.id} />
                </RowActions>
              } />
            ) : null;
          })}
        </Rows>
      </Disclosure>
      {runs ? <Disclosure title={t('kit.runs')} level={3}>{runs}</Disclosure> : null}
    </>
  );
}
