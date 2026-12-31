// The open page: saved as a file, measured, and what sites see of the browser that shows it.
import { useState } from 'react';
import { Button, Disclosure, Facts, FormSection, Notice, Row, RowNote, TextField, formatBytes, showErrorToast, showToast, useStrings } from '@kit';
import { Rows, ThingRow, ThingTiles } from '@kit/look';
import { PickField, PlainPick } from '../../../kit/pick';
import { picture } from '../data';
import { METRICS, pageSize, restartWith, savePage, seenBySites, setPageSize, speedOf, type Form, type Metric, type Size } from './api';
import { Got, InsideDialog, useChange, useFault, useRead, type WindowProps } from './shared';
import strings from './strings.en.json';

export function SavePage({ entry, title, close }: WindowProps) {
  const t = useStrings(strings);
  const fault = useFault();
  const [saving, setSaving] = useState<Form | 'picture'>();
  const firefox = entry.session?.engine === 'firefox';
  const site = entry.tabs?.find(tab => tab.active)?.site;
  const press = (form: Form | 'picture') => () => {
    if (saving) return;
    setSaving(form);
    void (form === 'picture' ? picture(entry).then(() => 1) : savePage(entry, form)).then(count => {
      showToast(count ? { tone: 'ok', title: form === 'tables' ? t('savedTables', { count }) : t('savedAs', { form: t(`form.${form}`) }) } : { tone: 'warn', title: t('noTables') });
    }).catch(error => showErrorToast(fault(error), error)).finally(() => setSaving(undefined));
  };
  const tile = (id: Form | 'picture', sign: 'book' | 'list' | 'terminal' | 'screen' | 'map') =>
    ({ id, sign, name: t(`form.${id}`), words: t(saving === id ? 'saving' : `form.${id}.why`), onPress: press(id) });
  return <InsideDialog name="save" sign="book" title={title} why={site && site !== 'about:blank' ? t('saveWhy', { site }) : t('saveWhyEmpty')} close={close}>
    <ThingTiles label={t('save')} items={[
      ...(firefox ? [] : [tile('pdf', 'book')]), tile('markdown', 'list'), tile('text', 'list'), tile('tables', 'list'), tile('picture', 'screen'), tile('whole', 'map'), tile('html', 'terminal'),
    ]} />
    {firefox && <RowNote>{t('noPdf')}</RowNote>}
  </InsideDialog>;
}

const SIZES: Readonly<Record<'phone' | 'tablet' | 'laptop' | 'desk', Size>> = {
  phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, laptop: { width: 1440, height: 900 }, desk: { width: 1920, height: 1080 },
};
type SizeName = keyof typeof SIZES | 'window';
const sizeName = (size: Size | null): SizeName | undefined => size === null ? 'window'
  : (Object.keys(SIZES) as (keyof typeof SIZES)[]).find(id => SIZES[id].width === size.width && SIZES[id].height === size.height);

/** `change`: opens the window that changes how it started. Left out for an older program that doesn't say how: it takes the three below. */
export function Identity({ entry, title, close, change }: WindowProps & { change?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const seen = useRead(() => seenBySites(entry));
  const size = useRead(() => pageSize(entry));
  const { which, run } = useChange();
  const [more, setMore] = useState({ locale: '', zone: '', proxy: '' });
  const field = (id: keyof typeof more, placeholder: string) =>
    <TextField label={t(`restart.${id}`)} placeholder={placeholder} value={more[id]} onChange={value => setMore(old => ({ ...old, [id]: value }))} isDisabled={!!which} />;
  const wrong = !!more.proxy.trim() && !/^(?:https?|socks[45]?|socks5h):\/\/\S+$/i.test(more.proxy.trim());
  return <InsideDialog name="identity" sign="account" title={title} why={t('identityWhy')} close={close}>
    <FormSection title={t('seen')}>
      <Got of={seen} lines={6}>{data => <Facts columns={1} label={t('seen')} items={[
        { label: t('seen.platform'), value: data.platform || t('hidden') },
        { label: t('seen.languages'), value: data.languages || t('hidden') },
        { label: t('seen.zone'), value: data.zone || t('hidden') },
        { label: t('seen.screen'), value: data.screen || t('hidden') },
        { label: t('seen.graphics'), value: data.graphics || t('hidden') },
        { label: t('seen.automated'), value: data.automated === null ? t('hidden') : t(data.automated ? 'yes' : 'no') },
        { label: t('seen.browser'), value: data.browser },
      ]} />}</Got>
    </FormSection>
    <FormSection>
      <Got of={size} lines={1}>{data => <PickField label={t('size')} description={data && !sizeName(data) ? t('sizeNow', { ...data }) : t('sizeWhy')}>{pick => <PlainPick {...pick} value={sizeName(data)} isDisabled={!!which}
        onChange={(id: SizeName) => run('size', async () => { await setPageSize(entry, id === 'window' ? null : SIZES[id]); await size.reload(); await seen.reload(); })}
        options={(['window', 'phone', 'tablet', 'laptop', 'desk'] as const).map(id => ({ value: id, label: t(`size.${id}`), ...(id === 'window' ? {} : { description: `${SIZES[id].width} × ${SIZES[id].height}` }) }))} />}</PickField>}</Got>
    </FormSection>
    {change ? <Row><Button isDisabled={!!which} onPress={change}>{t('restart')}</Button></Row> : <Disclosure title={t('restart')} description={t('restartWhy')}>
      <FormSection>
        {field('locale', 'de-DE')}
        {field('zone', 'Europe/Berlin')}
        <TextField label={t('restart.proxy')} placeholder="socks5://host:1080" value={more.proxy} onChange={proxy => setMore(old => ({ ...old, proxy }))} isDisabled={!!which} errorMessage={wrong ? t('restart.wrong') : undefined} />
        <Notice level="warn">{t('restart.loses')}</Notice>
        <Row><Button busy={which === 'restart'} isDisabled={wrong || !Object.values(more).some(value => value.trim())} onPress={() => run('restart', async () => {
          await restartWith(entry, { locale: more.locale.trim(), zone: more.zone.trim(), proxy: more.proxy.trim() });
          showToast({ tone: 'ok', title: t('restarted') });
        })}>{t('restart.go')}</Button></Row>
      </FormSection>
    </Disclosure>}
  </InsideDialog>;
}

export function Speed({ entry, title, close }: WindowProps) {
  const t = useStrings(strings);
  const speed = useRead(() => speedOf(entry));
  const [phone, setPhone] = useState(false);
  const firefox = entry.session?.engine === 'firefox';
  const shown = (id: Metric, value: number) => id === 'cumulativeLayoutShift' ? value.toFixed(2) : value >= 1000 ? t('seconds', { n: (value / 1000).toFixed(1) }) : t('millis', { n: Math.round(value) });
  const again = (as: 'plain' | 'phone') => () => { setPhone(as === 'phone'); void speed.reload(() => speedOf(entry, as)); };
  return <InsideDialog name="speed" sign="pulse" title={title} why={t('speedWhy')} close={close}>
    <Got of={speed} lines={6}>{data => <>
      <Rows label={t('speed')}>{METRICS.map(id => {
        const row = data.rows.find(r => r.id === id);
        return <ThingRow key={id} name={t(`metric.${id}`)} line={t(`metric.${id}.why`)}
          end={row?.value == null ? t('notMeasured') : row.rating ? t('rated', { value: shown(id, row.value), rating: t(`rating.${row.rating}`) }) : shown(id, row.value)} />;
      })}</Rows>
      {data.requests !== null && <RowNote>{t(phone ? 'loadPhone' : 'load', { count: data.requests, size: formatBytes(data.bytes ?? 0) })}</RowNote>}
      {data.slowest.length > 0 && <FormSection title={t('slowest')}><Rows label={t('slowest')}>{data.slowest.map((row, i) =>
        <ThingRow key={i} name={row.site || t('hidden')} line={row.path} end={shown('timeToFirstByte', row.ms)} />)}</Rows></FormSection>}
    </>}</Got>
    <FormSection>
      <Row wrap>
        <Button size="sm" busy={speed.busy && !phone && !!speed.data} isDisabled={speed.busy} onPress={again('plain')}>{t('measure')}</Button>
        {!firefox && <Button size="sm" busy={speed.busy && phone} isDisabled={speed.busy} onPress={again('phone')}>{t('measurePhone')}</Button>}
      </Row>
      <RowNote>{t('measureWhy')}</RowNote>
    </FormSection>
  </InsideDialog>;
}
