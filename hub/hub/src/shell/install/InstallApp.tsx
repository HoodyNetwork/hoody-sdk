// Offer the Hub app on Home and show browser-specific installation steps in Account; both also offer the Hub as one
// file (HubFile.tsx) where this Hoody has it.
import { BrandMark, Button, IconButton, Popover, Row, RowNote, SettingGroup, SettingRow, StatusPill, StepList, SubSection, Widget, makeT, type SettingsSection } from '@kit';
import { useState, useSyncExternalStore, type ReactElement } from 'react';
import { dismissCard, instructions, readInstall, requestInstall, subscribeInstall } from './browser';
import { HubFileOffer } from './HubFile';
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
    id: 'app', title: t('account'), icon: 'download' as const, description: t('accountLead'), content: <InstallApp placement="account" />,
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
export function InstallApp({ placement, brief = false }: { placement: 'home' | 'account'; /** Its title alone, on a page that is read at a glance. */ brief?: boolean }) {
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
  // `shrink` with `wrap`: never wider than its row, and words longer than a phone's card take a second line in the button.
  const trigger = showGuide ? (
    <Button variant="secondary" chip={false} icon="download" shrink wrap aria-haspopup="dialog">{t('how')}</Button>
  ) : (
    <Button variant={home ? 'secondary' : 'primary'} chip={false} icon="download" shrink wrap busy={waiting} onPress={start}>
      {t(waiting ? 'waiting' : 'install')}
    </Button>
  );
  const message = installed ? t(mobile ? 'openPhone' : 'openDesktop') : status === 'cancelled' ? t('cancelled') : null;
  const done = installed ? <StatusPill tone="ok" icon="check">{t('installed')}</StatusPill> : null;
  // The popover supplies its trigger context to the single button in the control it wraps: on Home the install button,
  // in Account the install row. The one-file Hub (HubFile.tsx) sits beside it, outside that trigger, so a press on it
  // never opens the steps.
  const steps = (control: ReactElement) => showGuide && !installed ? (
    <InstallSteps guide={guide} fallback={status === 'steps'} trigger={control} open={open} setOpen={setOpen} />
  ) : control;
  // Account: one group, the install row and the one-file row under it (the group's row divider between them).
  if (!home) {
    const row = (
      <SettingRow label={t('accountLabel')} help={message ?? t('accountHelp')} actions={installed ? undefined : trigger}>
        {done}
      </SettingRow>
    );
    return (
      <div aria-live="polite">
        <SettingGroup>
          {steps(row)}
          <HubFileOffer placement="account" />
        </SettingGroup>
      </div>
    );
  }
  const action = steps(done ?? trigger);

  return (
    <Widget size="l" fit>
      <div className={s.card} data-install="home">
        <div className={s.offer} data-beside="" aria-live="polite">
          <span aria-hidden="true" className={s.mark}><BrandMark words={false} size="lg" /></span>
          <SubSection title={t('home')} description={message ?? (brief ? undefined : t('homeLead'))} />
          <div className={s.action}><Row wrap>{action}<HubFileOffer placement="home" /></Row></div>
          <Row>
            <IconButton label={t('dismiss')} icon="x" onPress={() => { setClosed(true); dismissCard(); }} />
          </Row>
        </div>
      </div>
    </Widget>
  );
}
