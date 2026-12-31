// "More" in New browsers: options for all browsers of this start, and what will start with them. The same fields change a browser
// that runs (StartWith.tsx).
import { useEffect, useState } from 'react';
import { Button, Checkbox, CheckboxGroup, Disclosure, Facts, FormSection, Notice, Row, SettingSwitch, TextField, useStrings } from '@kit';
import { PickField, PlainPick } from '../../../kit/pick';
import type { Machine } from '../logic';
import { useFault } from './shared';
import { ALLOW, LOOKS, changed, moreFault, previewOf, profilesOn, type More, type MoreFault, type Preview, type Profile } from './start';
import strings from './strings.en.json';

/** The answer stands below the button, at the end of the window: it is brought into view. */
const seen = (node: HTMLDivElement | null) => node?.scrollIntoView({ block: 'nearest' });

interface FieldProps {
  value: More; onChange: (value: More) => void; computer: Machine | undefined;
  /** Why the limit on sites isn't offered: a program that doesn't know it starts without it and doesn't say so. */ noLimit: string | undefined; isDisabled: boolean;
  wrong: MoreFault | undefined;
  /** A browser that runs stays what it is: no choice of another, and no field Firefox has no use for. */ isRunning?: boolean;
  proxyWhy?: string | undefined;
}
export function MoreFields({ value, onChange, computer, noLimit, isDisabled, wrong, isRunning = false, proxyWhy }: FieldProps) {
  const t = useStrings(strings);
  const [profiles, setProfiles] = useState<readonly Profile[]>([]);
  const set = (part: Partial<More>) => onChange({ ...value, ...part });
  useEffect(() => {
    if (!computer) return;
    let here = true;
    // Without the list the usual identity is used: nothing to report.
    void profilesOn(computer).then(rows => { if (here) setProfiles(rows); }, () => { if (here) setProfiles([]); });
    return () => { here = false; };
  }, [computer]);
  const noChromium = isRunning && value.engine === 'firefox';
  const field = (id: 'locale' | 'zone' | 'proxy', placeholder: string) => <TextField label={t(`restart.${id}`)} placeholder={placeholder} value={value[id]} onChange={text => set({ [id]: text })} isDisabled={isDisabled}
    description={id === 'proxy' ? proxyWhy : undefined} errorMessage={id === 'proxy' && wrong === 'proxy' ? t('restart.wrong') : undefined} />;
  return <>
    {!isRunning && <PickField label={t('engine')}>{pick => <PlainPick {...pick} value={value.engine} isDisabled={isDisabled} onChange={(engine: More['engine']) => set({ engine })}
      options={[{ value: 'chromium', label: t('chromium') }, { value: 'firefox', label: t('firefox') }]} />}</PickField>}
    {profiles.length > 1 && <PickField label={t('profile')} description={t('profileWhy')}>{pick => <PlainPick {...pick} value={value.profile || profiles.find(row => row.usual)?.id} isDisabled={isDisabled}
      onChange={id => set({ profile: profiles.find(row => row.id === id)?.usual ? '' : id })} options={profiles.map(row => ({ value: row.id, label: row.id, ...(row.about ? { description: row.about } : {}) }))} />}</PickField>}
    {field('locale', 'de-DE')}
    {field('zone', 'Europe/Berlin')}
    {field('proxy', 'socks5://host:1080')}
    <SettingSwitch label={t('hideAddress')} help={t('hideAddressWhy')} isSelected={value.hideAddress} onChange={hideAddress => set({ hideAddress })} isDisabled={isDisabled} />
    {!noChromium && <SettingSwitch label={t('phone')} help={t('phoneWhy')} isSelected={value.phone} onChange={phone => set({ phone })} isDisabled={isDisabled} />}
    <PickField label={t('look')}>{pick => <PlainPick {...pick} value={value.look} isDisabled={isDisabled} onChange={(look: More['look']) => set({ look })} options={LOOKS.map(id => ({ value: id, label: t(`look.${id}`) }))} />}</PickField>
    {!noChromium && <TextField multiline rows={2} label={t('only')} description={noLimit ?? t('onlyWhy')} placeholder={'github.com\ndocs.hoody.com'} value={value.only} onChange={only => set({ only })}
      isDisabled={isDisabled || (!!noLimit && !value.only)} errorMessage={wrong === 'only' ? t('onlyWrong') : value.only.trim() ? noLimit : undefined} />}
    <CheckboxGroup label={t('allow')} value={[...value.allow]} onChange={ids => set({ allow: ALLOW.filter(id => ids.includes(id)) })} isDisabled={isDisabled} columns={2}>{ALLOW.map(id => <Checkbox key={id} value={id} label={t(`allow.${id}`)} />)}</CheckboxGroup>
    <SettingSwitch label={t('natural')} help={t('naturalWhy')} isSelected={value.natural} onChange={natural => set({ natural })} isDisabled={isDisabled} />
    <SettingSwitch label={t('display')} help={t('displayWhy')} isSelected={value.display} onChange={display => set({ display })} isDisabled={isDisabled} />
  </>;
}

export function MoreOptions({ value, onChange, computer, free, noLimit, isDisabled }: Pick<FieldProps, 'value' | 'onChange' | 'computer' | 'noLimit' | 'isDisabled'> & { /** A number where nothing runs. */ free: number }) {
  const t = useStrings(strings);
  const fault = useFault();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<{ of: More; data?: Preview; error?: unknown }>();
  const [asking, setAsking] = useState(false);
  const wrong = moreFault(value);
  const count = changed(value);
  const show = () => {
    if (!computer) return;
    setAsking(true);
    void previewOf(computer, free, value).then(data => setPreview({ of: value, data }), error => setPreview({ of: value, error })).finally(() => setAsking(false));
  };
  const shown = preview?.of === value ? preview : undefined;
  return <Disclosure title={t('more')} description={count ? t('moreCount', { count }) : t('moreWhy')} isExpanded={open} onExpandedChange={setOpen}>
    <FormSection>
      <MoreFields value={value} onChange={onChange} computer={open ? computer : undefined} noLimit={noLimit} isDisabled={isDisabled} wrong={wrong} />
      {wrong === 'firefox' && <Notice level="warn">{t('moreFirefox')}</Notice>}
      <Row><Button size="sm" busy={asking} isDisabled={isDisabled || !computer || !!wrong} onPress={show}>{t('preview')}</Button></Row>
      {!!shown?.error && <Notice level="warn">{fault(shown.error)}</Notice>}
      {shown?.data && <div ref={seen}>
        <Facts columns={1} label={t('preview')} items={[
          { label: t('engine'), value: [t(shown.data.engine === 'firefox' ? 'firefox' : 'chromium'), shown.data.version].filter(Boolean).join(' ') },
          { label: t('restart.locale'), value: shown.data.locale || t('asUsual') },
          { label: t('restart.zone'), value: shown.data.zone || t('asUsual') },
          { label: t('restart.proxy'), value: shown.data.proxy || t('none') },
        ]} />
        {shown.data.warnings.map((line, i) => <Notice key={i} level="warn">{line}</Notice>)}
      </div>}
    </FormSection>
  </Disclosure>;
}
