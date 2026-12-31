// Sign-ins of an opened browser: the sites it knows, sign-ins kept apart from each other, and the ones kept on its computer.
// Values of cookies are never shown. A file with sign-ins is as good as the passwords: saving one says so first.
import { useState } from 'react';
import { Button, FileButton, FormSection, IconButton, Notice, Row, RowNote, SegmentedControl, SettingSwitch, showToast, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { bringSignIns, endSeparate, forgetKept, keptOn, openSeparate, saveSignIns, separateOnes, setWatch, sitesKnown, watchOf } from './api';
import { Got, InsideDialog, useChange, useRead, type WindowProps } from './shared';
import strings from './strings.en.json';

type Part = 'here' | 'separate' | 'kept';
export function SignIns({ entry, title, close, turn }: WindowProps & { turn: (name: string) => void }) {
  const t = useStrings(strings);
  const [part, setPart] = useState<Part>('here');
  return <InsideDialog name="signins" sign="key" title={title} why={t(entry.checkpoint ? 'signinsKept' : 'signinsWhy')} close={close}>
    <SegmentedControl label={t('signins')} value={part} onChange={(id: Part) => setPart(id)} items={(['here', 'separate', 'kept'] as const).map(id => ({ id, label: t(`part.${id}`) }))} />
    {part === 'here' ? <Here entry={entry} turn={turn} /> : part === 'separate' ? <Apart entry={entry} /> : <KeptHere entry={entry} />}
  </InsideDialog>;
}

const FIRST = 6;
function Here({ entry, turn }: { entry: WindowProps['entry']; turn: (name: string) => void }) {
  const t = useStrings(strings);
  const sites = useRead(() => sitesKnown(entry));
  const { which, run } = useChange();
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState(false);
  return <>
    <FormSection>
      <Got of={sites}>{rows => rows.length ? <>
        <Rows label={t('sites')}>{(all ? rows : rows.slice(0, FIRST)).map(row => <ThingRow key={row.site} sign="web" name={row.site} end={t('cookies', { count: row.count })} />)}</Rows>
        {!all && rows.length > FIRST && <Row><Button size="sm" variant="ghost" onPress={() => setAll(true)}>{t('moreSites', { count: rows.length - FIRST })}</Button></Row>}
      </> : <RowNote>{t('noSites')}</RowNote>}</Got>
    </FormSection>
    <FormSection title={t('move')}>
      <Row wrap>
        <Button size="sm" isDisabled={!!which} onPress={() => turn('copy')}>{t('fromBrowser')}</Button>
        <FileButton size="sm" label={t('fromFile')} accept="application/json,.json" busy={which === 'bring'} isDisabled={!!which} onFiles={([file]) => {
          if (file) run('bring', async () => { showToast({ tone: 'ok', title: t('brought', { count: await bringSignIns(entry, file) }) }); await sites.reload(); });
        }} />
        <Button size="sm" isDisabled={!!which || asked} onPress={() => setAsked(true)}>{t('toFile')}</Button>
        <Button size="sm" isDisabled={!!which} onPress={() => turn('clear')}>{t('clear')}</Button>
      </Row>
      {asked && <Notice level="warn">{t('toFileWarn')}</Notice>}
      {asked && <Row>
        <Button size="sm" busy={which === 'save'} onPress={() => run('save', async () => { await saveSignIns(entry); setAsked(false); })}>{t('toFileGo')}</Button>
        <Button size="sm" variant="ghost" onPress={() => setAsked(false)}>{t('cancel')}</Button>
      </Row>}
    </FormSection>
  </>;
}

function Apart({ entry }: { entry: WindowProps['entry'] }) {
  const t = useStrings(strings);
  const list = useRead(() => separateOnes(entry));
  const { which, run } = useChange();
  return <FormSection>
    <RowNote>{t('separateWhy')}</RowNote>
    <Got of={list} lines={2}>{({ rows, most }) => <>
      {rows.length > 0 && <Rows label={t('part.separate')}>{rows.map((row, i) => <ThingRow key={row.id} sign="account" name={t('separateN', { n: i + 1 })} line={t('tabs', { count: row.tabs })}
        actions={<IconButton icon="x" size="sm" label={t('endSeparate', { n: i + 1 })} busy={which === row.id} isDisabled={!!which} onPress={() => run(row.id, async () => { await endSeparate(entry, row.id); await list.reload(); })} />} />)}</Rows>}
      <Row><Button size="sm" busy={which === 'add'} isDisabled={!!which || rows.length >= most} disabledReason={rows.length >= most ? t('separateMost', { n: most }) : undefined}
        onPress={() => run('add', async () => { await openSeparate(entry); await list.reload(); })}>{t('addSeparate')}</Button></Row>
    </>}</Got>
  </FormSection>;
}

function KeptHere({ entry }: { entry: WindowProps['entry'] }) {
  const t = useStrings(strings);
  const list = useRead(() => keptOn(entry));
  const { which, run } = useChange();
  const [sure, setSure] = useState<string>();
  return <FormSection>
    <RowNote>{t('keptWhy', { computer: entry.computer.name })}</RowNote>
    <Got of={list} lines={2}>{rows => rows === null ? <Notice>{t('keptNot')}</Notice> : !rows.length ? <RowNote>{t('keptNone')}</RowNote>
      : <Rows label={t('part.kept')}>{rows.map((row, i) => <ThingRow key={row.id} sign="key" name={t('keptN', { n: i + 1 })} line={t(row.engine === 'firefox' ? 'firefox' : 'chromium')}
        state={{ tone: row.open ? 'on' : 'off', label: t(row.open ? 'keptOpen' : 'keptIdle') }}
        actions={row.open ? undefined : sure === row.id
          ? <Button size="sm" busy={which === row.id} onPress={() => run(row.id, async () => { await forgetKept(entry, row.id); setSure(undefined); await list.reload(); })}>{t('forgetSure')}</Button>
          : <Button size="sm" variant="ghost" isDisabled={!!which} onPress={() => setSure(row.id)}>{t('forget')}</Button>} />)}</Rows>}</Got>
  </FormSection>;
}

/** Whether the person is called when a CAPTCHA appears in the open tab. */
export function Captcha({ entry, title, close }: WindowProps) {
  const t = useStrings(strings);
  const watch = useRead(() => watchOf(entry));
  const { which, run } = useChange();
  return <InsideDialog name="captcha" sign="signal" title={title} why={t('captchaWhy')} close={close}>
    <Got of={watch} lines={2}>{data => <>
      <SettingSwitch label={t('captchaCall')} help={t('captchaCallWhy')} isSelected={data.on} isDisabled={!!which} onChange={on => run('watch', async () => { await setWatch(entry, on); await watch.reload(); })} />
      <RowNote>{data.now ? t('captchaNow', { count: data.now }) : t('captchaNone')}</RowNote>
    </>}</Got>
  </InsideDialog>;
}
