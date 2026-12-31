// Connect shows SSH access (ConnectSsh), then links for browsers and code.
import { AddressText, AnatomySection, CopyButton, Disclosure, Icon, QrButton, qrReachOf, useStrings, type IconName, openOutside } from '@kit';
import { computerSel } from '@core';
import { useMountEntry, links as filesLinks } from '../../files/links';
import { boardSession, KIT_PROGRAMS, type KitProgramKey } from '../links';
import { bucket, withoutKit } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { kitProgramUrl } from '../urls';
import { ConnectSsh } from './ConnectSsh';
import { ProgramActions } from './ProgramActions';
import { PressRow, Rows, TabColumn } from './TabA';
import { Row, RowActions } from './TabRows';

const ICON: Record<KitProgramKey, IconName> = {
  terminal: 'terminal',
  screen: 'display',
  files: 'kit-files',
  browser: 'browser',
  code: 'kit-code',
  notes: 'kit-notes',
  workspaces: 'apps',
  sqlite: 'kit-sqlite',
  pipe: 'kit-pipe',
  cron: 'kit-cron',
  notifications: 'kit-notifications',
  exec: 'kit-exec',
  curl: 'kit-curl',
  watch: 'kit-watch',
};

// Workspaces is not offered here: it is reached from its own page, not as a link of one computer.
const OPEN = KIT_PROGRAMS.filter((p) => p.use === 'open' && p.key !== 'workspaces');
const CODE = KIT_PROGRAMS.filter((p) => p.use === 'code');

/** Show connection methods and the actions available for this computer. */
export function Connect({ c, canSshKey, onSshKey }: { c: Computer; canSshKey: boolean; onSshKey: () => void }) {
  const t = useStrings(strings);
  const running = bucket(c.status) === 'running';
  const mount = useMountEntry({ name: c.name, url: kitProgramUrl(c, 'files') ?? '', pcHref: filesLinks.pc(computerSel(c)) });
  // Only a stopped computer that can be started is told to be; an expired one says so, any other state is said by its own word.
  const state = bucket(c.status);
  const stopped = running ? undefined : c.server_expired === true ? t('ov.expiredBandNoDate', { name: c.name }) : state === 'stopped' ? t('connect.linksStopped', { name: c.name }) : undefined;
  const off = running ? undefined : stopped ?? t(`state.${state}`);
  // A program with a page: the whole row opens it, Copy is beside it, the rest is in the row's menu (ProgramActions).
  // One used from code has no page: its address is copied or shown as a code, never opened.
  const programs = (list: readonly (typeof KIT_PROGRAMS)[number][], label: string, across: 1 | 2) => (
    <Rows label={label} across={across}>
      {list.map(({ key: p, slug, use }) => {
        const u = kitProgramUrl(c, slug);
        if (!u) return null;
        const what = t(`program.${p}`);
        const address = <AddressText url={u} open={false} />;
        return use === 'open' ? (
          <PressRow
            key={p}
            icon={ICON[p]}
            name={what}
            isDisabled={!running}
            onPress={() => openOutside(u)}
            address={address}
            {...(p === 'notifications' ? { about: t('connect.notificationsAbout', { name: c.name || t('computer.this') }), aboutShown: true } : {})}
            meta={running ? <>{t('use.newTab')}<Icon name="external" size="sm" /></> : t(`state.${state}`)}
            actions={
              <ProgramActions c={c} url={u} what={what} reach={qrReachOf(slug)} board={{ program: p, session: boardSession(p) }} off={off} extra={p === 'files' ? mount.entries : []}>
                {p === 'files' ? mount.dialog : null}
              </ProgramActions>
            }
          />
        ) : (
          <Row
            key={p}
            icon={ICON[p]}
            name={what}
            meta={address}
            actions={
              <RowActions label={t('use.actions', { what })}>
                <CopyButton text={u} label={t('copy.what', { what })} size="md" />
                <QrButton url={u} name={what} reach={qrReachOf(slug)} resetKey={c.id} />
              </RowActions>
            }
          />
        );
      })}
    </Rows>
  );

  // Without the Hoody Kit there is no program to link to: the section says so in place of both lists.
  if (withoutKit(c))
    return (
      <TabColumn>
        <ConnectSsh c={c} canSshKey={canSshKey} onSshKey={onSshKey} />
        <AnatomySection headingStyle="group" id="connect-links" title={t('connect.links')} description={t('connect.noKit', { name: c.name || t('computer.thisStart') })} />
      </TabColumn>
    );
  return (
    <TabColumn>
      <ConnectSsh c={c} canSshKey={canSshKey} onSshKey={onSshKey} />

      <AnatomySection headingStyle="group" id="connect-links" title={t('connect.links')} description={stopped ?? t('connect.linksLede')} flush>
        {programs(OPEN, t('connect.links'), 2)}
      </AnatomySection>

      {/* For scripts and apps, not for a person's next step: folded, its line says what is inside. */}
      <AnatomySection headingStyle="group" id="connect-api" title={t('connect.api')} headless>
        <Disclosure title={t('connect.api')} description={t('connect.apiLede')} level={3}>
          {programs(CODE, t('connect.api'), 1)}
        </Disclosure>
      </AnatomySection>
    </TabColumn>
  );
}
