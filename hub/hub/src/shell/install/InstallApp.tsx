// Offer the Hub app on Home and show browser-specific installation steps in Account.
import { BrandMark, Button, IconButton, Popover, Row, RowNote, SettingGroup, SettingRow, StatusPill, StepList, SubSection, Widget, makeT, type SettingsSection } from '@kit';
import { useState, useSyncExternalStore, type ReactElement } from 'react';
import { dismissCard, instructions, readInstall, requestInstall, subscribeInstall } from './browser';
import type { Guide } from './logic';
import { DeviceMark } from './marks';
import strings from './Install.strings.en.json';
import s from './InstallApp.module.css';

const t = makeT(strings);
const steps = {
  ios: ['ios.share', 'ios.add', 'ios.webApp', 'ios.confirm'],
  mac: ['mac.file', 'mac.add', 'mac.confirm'],
  android: ['android.menu', 'android.add', 'android.install'],
  firefoxAndroid: ['firefoxAndroid.menu', 'firefoxAndroid.install'],
  firefox: ['firefox.open', 'other.return'],
  chrome: ['chrome.menu', 'chrome.share', 'chrome.install'],
  edge: ['edge.menu', 'edge.apps', 'edge.install'],
  other: ['other.open', 'other.return'],
} satisfies Record<Guide, (keyof typeof strings)[]>;

/** Keep the heading and rail entry out of the installed app too. */
export function watchInstallSection(show: (section: SettingsSection | null) => void) {
  const section = {
    id: 'app', title: t('account'), description: t('accountLead'), content: <InstallApp placement="account" />,
  };
  const update = () => show(readInstall().path.kind === 'hidden' ? null : section);
  update();
  return subscribeInstall(update);
}

function InstallSteps({ guide, fallback, trigger, open, setOpen }: {
  guide: Guide;
  fallback: boolean;
  trigger: ReactElement;
  open: boolean;
  setOpen: (value: boolean) => void;
}) {
  const title = t(`${guide}.title`);
  return (
    <Popover trigger={trigger} label={title} width="lg" placement="bottom end" isOpen={open} onOpenChange={setOpen}>
      <Row>
        <DeviceMark guide={guide} />
        <SubSection title={title} />
      </Row>
      {fallback && <RowNote>{t('fallback')}</RowNote>}
      <StepList label={t('how')} groups={[{ items: steps[guide].map((key) => ({ text: t(key) })) }]} />
      <Row justify="end">
        <Button size="sm" chip={false} onPress={() => setOpen(false)}>{t('close')}</Button>
      </Row>
    </Popover>
  );
}

/** Show the install control or the appropriate browser instructions. */
export function InstallApp({ placement }: { placement: 'home' | 'account' }) {
  const { path, status, dismissed } = useSyncExternalStore(subscribeInstall, readInstall);
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const [wasOffered] = useState(!dismissed);
  const installed = status === 'installed';
  const home = placement === 'home';
  // Keep the opening instructions in the card that just succeeded, until dismissed or unmounted.
  const showingResult = installed && wasOffered;
  if (path.kind === 'hidden' || (home && (closed || (dismissed && !showingResult)))) return null;

  const guide = instructions();
  const mobile = guide === 'ios' || guide === 'android' || guide === 'firefoxAndroid';
  const waiting = status === 'waiting';
  const start = async () => {
    if (await requestInstall() === 'steps') setOpen(true);
  };
  const showGuide = status === 'steps' || open || (!waiting && path.kind === 'steps');
  const trigger = showGuide ? (
    <Button variant="secondary" chip={false} icon="download" aria-haspopup="dialog">{t('how')}</Button>
  ) : (
    <Button variant={home ? 'secondary' : 'primary'} chip={false} icon="download" busy={waiting} onPress={start}>
      {t(waiting ? 'waiting' : 'install')}
    </Button>
  );
  const message = installed ? t(mobile ? 'openPhone' : 'openDesktop') : status === 'cancelled' ? t('cancelled') : null;
  const done = installed ? <StatusPill tone="ok" icon="check">{t('installed')}</StatusPill> : null;
  // The popover supplies its trigger context to the single button in the row's action column.
  const control = home ? done ?? trigger : (
    <div aria-live="polite">
      <SettingGroup>
        <SettingRow label={t('accountLabel')} help={message ?? t('accountHelp')} actions={installed ? undefined : trigger}>
          {done}
        </SettingRow>
      </SettingGroup>
    </div>
  );
  const action = showGuide && !installed ? (
    <InstallSteps guide={guide} fallback={status === 'steps'} trigger={control} open={open} setOpen={setOpen} />
  ) : control;
  if (!home) return action;

  return (
    <Widget size="l" fit>
      <div className={s.card} data-install="home">
        <div className={s.offer} aria-live="polite">
          <span aria-hidden="true" className={s.mark}><BrandMark words={false} size="lg" /></span>
          <SubSection title={t('home')} description={message ?? t('homeLead')} />
          <div className={s.action}><Row>{action}</Row></div>
          <Row>
            <IconButton label={t('dismiss')} icon="x" onPress={() => { setClosed(true); dismissCard(); }} />
          </Row>
        </div>
      </div>
    </Widget>
  );
}
