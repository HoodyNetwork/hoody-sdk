// The windows of one browser. Each has an address: ?sel=<browser>&win=<name>.
import { useEffect, useState } from 'react';
import { portAddress } from '@core';
import { ConfirmDialog, CopyButton, Dialog, FormSection, Notice, Row, RowNote, useSearchParam, useStrings } from '@kit';
import { PickField, PlainPick } from '../../kit/pick';
import { Records } from './Activity';
import { AddressBar } from './AddressBar';
import type { Entry } from './data';
import { Network } from './inside/Network';
import { Identity, SavePage, Speed } from './inside/Page';
import { Captcha, SignIns } from './inside/SignIns';
import { StartWith } from './inside/StartWith';
import { address, selection, targetOf, type Item } from './logic';
import { Signs } from './Signs';
import { useAct, type Act } from './useAct';
import strings from './strings.en.json';

export function RowWindows({ at, window: name, sources }: { at: Item; window: string; sources: Entry[] }) {
  const t = useStrings(strings);
  const [, setWin] = useSearchParam('win');
  const { act, locked, running } = useAct(at);
  const { entry } = at;
  const session = entry?.session;
  // Read, and there is nothing to ask about: the address lets the window go, or it would stand in the way of the next one.
  const nothing = !!entry && !entry.reading && !entry.busy && (!!entry.error || (!!session && (!running || !!entry.hold || !!session.handoff)));
  useEffect(() => {
    if (nothing) setWin(undefined, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it is known
  }, [nothing]);
  if (!running || !entry || !session || entry.hold || session.handoff) return null;
  const title = t('address', { computer: at.host.name, n: at.index });
  const active = entry.tabs?.find(tab => tab.active);
  const done = () => setWin(undefined, { replace: true });
  const close = (open: boolean) => { if (!open) setWin(undefined, { gone: true }); };
  const turn = (to: string) => setWin(to, { replace: true });

  if (name === 'stop' || name === 'restart' || name === 'clear' || (name === 'close' && active)) return <ConfirmDialog
    isOpen sign="web" overlayId="browsers-confirm" onOpenChange={close}
    title={t('confirm', { action: t(name), name: title })} why={t(`why.${name}`, { n: active?.id ?? '' })} tone="danger"
    // While it is being read nothing is sent: a yes would close the question and do nothing.
    confirmLabel={t(name)} confirmDisabled={locked} confirmDisabledReason={t('checking')} onConfirm={() => {
      act(name, name === 'close' && active ? { tab: active.id } : {});
      done();
    }} />;
  if (name === 'copy') return <CopySignIns title={title} sources={sources} close={close} done={done} act={act} />;
  const inside = { entry, title, close };
  if (name === 'signins') return <SignIns {...inside} turn={turn} />;
  if (name === 'save') return <SavePage {...inside} />;
  // Its name is known once it was asked: then an older program that doesn't say how it started has the three fields it always had.
  if (name === 'startwith' && entry.started) return <StartWith {...inside} started={entry.started} />;
  if (name === 'identity' || (name === 'startwith' && entry.name !== undefined)) return <Identity {...inside} change={entry.started && (() => turn('startwith'))} />;
  if (name === 'network') return <Network {...inside} />;
  if (name === 'speed') return <Speed {...inside} />;
  if (name === 'address') return <Dialog isOpen onOpenChange={close} cancelLabel={t('done.close')} size="lg" sign="web" overlayId="browsers-address"
    title={t('addressTabs')} meta={title} why={t('addressTabsWhy')}>
    <Signs at={at} row />
    <AddressBar at={at} openWindow={turn} />
  </Dialog>;
  if (name === 'captcha') return <Captcha {...inside} />;
  if (name === 'files' || name === 'history') return <Dialog isOpen onOpenChange={close} cancelLabel={t('done.close')} size="xl" sign={name === 'files' ? 'folder' : 'clock'}
    overlayId="browsers-records" title={t(name)} meta={title} why={t(`about.${name}`)}>
    <Records entry={entry} kind={name} />
  </Dialog>;
  // "Logs" in its menu: the console alone. The developer tools have it below their addresses.
  if (name === 'logs') return <Dialog isOpen onOpenChange={close} cancelLabel={t('done.close')} size="xl" sign="logs"
    overlayId="browsers-records" title={t('console')} meta={title}>
    <Records entry={entry} kind="console" />
  </Dialog>;
  if (name === 'console') {
    const target = targetOf(at);
    const url = portAddress(target.project, target.container, at.index, 'browser');
    const cdp = portAddress(target.project, target.container, at.index, 'cdp');
    return <Dialog isOpen onOpenChange={close} cancelLabel={t('done.close')} size="xl" sign="terminal" overlayId="browsers-records" title={t('developer')} meta={title}
      why={t('developerHelp', { address: address(at.index) })}>
      <FormSection>
        <Row wrap>
          {cdp && session.cdp === cdp + '/' && <CopyButton variant="secondary" secret label={t('cdp')} getValue={() => session.cdp} />}
          {session.visible && url && <CopyButton secret getValue={() => url + '/?view=display&start=false'} variant="secondary" label={t('embed')} />}
        </Row>
        {session.visible && <RowNote>{t('embedHelp')}</RowNote>}
      </FormSection>
      <FormSection title={t('console')}>
        <Records entry={entry} kind="console" />
      </FormSection>
    </Dialog>;
  }
  return null;
}

function CopySignIns({ title, sources, close, done, act }: { title: string; sources: Entry[]; close: (open: boolean) => void; done: () => void; act: Act }) {
  const t = useStrings(strings);
  const [source, setSource] = useState<string>();
  const ready = sources.filter(row => row.session?.state === 'running' && !row.session.attached && !row.session.handoff && !row.hold && !row.busy && !row.reading && !row.error);
  const from = ready.find(row => selection(row) === source);
  return <Dialog isOpen onOpenChange={close} sign="key" overlayId="browsers-copy" title={t('copyTo', { name: title })}
    why={t('copyWhy')} primaryLabel={t('copy')} primaryDisabled={!from} onPrimary={() => { if (from) { act('copy', { source: from }); done(); } }}>
    <FormSection>
      {ready.length ? <PickField label={t('from')}>{field => <PlainPick {...field} value={from && selection(from)} onChange={setSource}
        options={ready.map(row => ({ value: selection(row), label: t('address', { computer: row.computer.name, n: row.index }) }))} />}</PickField> : <Notice>{t('noSource')}</Notice>}
    </FormSection>
    <FormSection kind="summary"><Notice level="warn">{t('copyWarning')}</Notice></FormSection>
  </Dialog>;
}
