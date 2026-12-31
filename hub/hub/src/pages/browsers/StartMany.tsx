// New browsers, by what they are for: open a list of addresses in several at once, sign in once and keep it, or start empty
// ones. Each computer says how much memory it has in use, so nobody fills one by accident.
import { useEffect, useRef, useState } from 'react';
import { isRecord, outcomeOf } from '@core';
import { Dialog, FormSection, Notice, NumberField, TextButton, TextField, bytesToMemoryGb, formatMemory, showErrorToast, showToast, useGo, useStrings } from '@kit';
import { PickField, PickTiles, PlainPick } from '../../kit/pick';
import { ComputerHover } from '../../kit/thing';
import { GiveTask, useAgentWay } from './agent/GiveTask';
import { memoryUse, startKept, startMany, type Started } from './data';
import { Firefox } from './Firefox';
import { keptOn } from './inside/api';
import { MoreOptions } from './inside/MoreOptions';
import { USUAL, moreFault } from './inside/start';
import { browserLink } from './links';
import { EACH, addressList, freeNumber, keyOf, memoryTight, selection, typedUrl, type Item, type Machine, type Memory } from './logic';
import strings from './strings.en.json';
import s from './wall.module.css';

/** In one go. More is a second press. */
const MOST = 16;
/** From this many on one server on, the window warns: about 10 GB. With 14 to 18 a server stopped answering (29 December). */
const CROWD = 8;
type Job = 'list' | 'signin' | 'empty' | 'agent';

export function StartMany({ machines, rows, initial, close, options }: {
  machines: readonly Machine[]; rows: readonly Item[]; initial: string | undefined; close: () => void; options: () => void;
}) {
  const t = useStrings(strings);
  const go = useGo();
  const agentWay = useAgentWay();
  const first = machines.find(row => row.id === initial)?.id ?? machines[0]?.id;
  const [job, setJob] = useState<Job>('list');
  const [chosen, setCounts] = useState<Readonly<Record<string, number>>>();
  const [where, setWhere] = useState(first);
  const [text, setText] = useState('');
  const list = addressList(text);
  // Until the person sets a number: three, and never more than there are addresses.
  const usual = job === 'list' && list.urls.length ? Math.min(3, list.urls.length) : 3;
  const counts = chosen ?? (first ? { [first]: usual } : {});
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [source, setSource] = useState('none');
  const [more, setMore] = useState(USUAL);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState<readonly Started[]>([]);
  const [left, setLeft] = useState(0);
  const [memory, setMemory] = useState<Readonly<Record<string, Memory | null>>>({});
  /** What the browser program of a computer said it can do; nothing until it answered. */
  const [can, setCan] = useState<Readonly<Record<string, 'keeps' | 'new' | 'old' | 'unsure'>>>({});
  const said = where ? can[where] : undefined;
  const keep = !said || said === 'keeps';
  const askedIds = useRef(new Set<string>());
  useEffect(() => {
    // Each computer once: also one that starts to run while the window is open.
    const fresh = machines.filter(row => !askedIds.current.has(row.id));
    if (!fresh.length) return;
    for (const row of fresh) askedIds.current.add(row.id);
    void memoryUse(fresh.map(row => row.id), (id, use) => setMemory(old => ({ ...old, [id]: use })));
    // Kept sign-ins and the limit on sites came with the same version. An older program doesn't know this question (404), and it would
    // start without either and not say so. So both are offered only where the program answered.
    for (const computer of fresh) void keptOn({ computer, index: 1 }).then(rows => rows ? 'keeps' : 'new', (error: unknown) => isRecord(error) && error.status === 404 ? 'old' : 'unsure')
      .then(answer => setCan(old => ({ ...old, [computer.id]: answer })));
  }, [machines]);

  const plans = machines.flatMap(computer => { const count = counts[computer.id] || 0; return count > 0 ? [{ computer, count }] : []; });
  const total = plans.reduce((sum, row) => sum + row.count, 0);
  const to = typedUrl(url);
  const sources = rows.filter(row => row.entry?.session?.state === 'running' && !row.entry.session.handoff && !row.entry.session.attached);
  const running = (id: string) => rows.filter(row => row.computer.id === id && row.entry?.session?.state === 'running').length;
  const used = (id: string) => { const use = memory[id]; return use ? t('memory', { used: formatMemory(bytesToMemoryGb(use.used)), total: formatMemory(bytesToMemoryGb(use.total)) }) : ''; };
  const tight = machines.filter(row => {
    const use = memory[row.id];
    const more = job === 'signin' ? Number(row.id === where) : counts[row.id] ?? 0;
    return !!use && more > 0 && memoryTight(use, more);
  });
  // What a computer says it has is not what its server can give: all browsers on the same server count together.
  const full = [...new Set(machines.map(row => row.server_name))].flatMap(server => {
    const there = machines.filter(row => row.server_name === server);
    const more = there.reduce((sum, row) => sum + (job === 'signin' ? Number(row.id === where) : counts[row.id] ?? 0), 0);
    const count = there.reduce((sum, row) => sum + running(row.id), 0) + more;
    return more > 0 && count > CROWD ? [{ server, count, names: there.map(row => row.name).join(', ') }] : [];
  });

  const asked = machines.find(row => row.id === (job === 'signin' ? where : plans[0]?.computer.id));
  const free = freeNumber(rows.filter(row => row.computer.id === asked?.id));
  const chosenOnes = machines.filter(row => job === 'signin' ? row.id === where : plans.some(plan => plan.computer.id === row.id));
  const lacks = (what: 'old' | 'unsure' | undefined) => chosenOnes.find(row => can[row.id] === what);
  const tooOld = lacks('old'), unsure = lacks('unsure'), asking = lacks(undefined);
  /** Why the limit on sites can't be promised for these computers. */
  const noLimit = tooOld ? t('onlyOld', { name: tooOld.name }) : unsure ? t('onlyUnsure', { name: unsure.name }) : asking ? t('asking', { name: asking.name }) : undefined;
  const reason = moreFault(more) ? t('moreFault') : more.only.trim() && noLimit ? noLimit : job === 'signin' ? !chosenOnes.length ? t('needsComputer') : asking ? t('asking', { name: asking.name }) : keep && !name.trim() ? t('needsName') : !to ? t('invalid') : undefined
    : !total ? t('howMany') : total > MOST ? t('tooMany', { n: MOST })
    : job === 'list' ? !text.trim() ? t('needsList') : list.wrong[0] ? t('wrongLine', { line: list.wrong[0] }) : list.urls.length < total ? t('fewerLines', { count: list.urls.length }) : undefined
    : undefined;

  const launch = async () => {
    setBusy(true);
    setTold([]);
    setLeft(0);
    const all: Started[] = [];
    const missed = await startMany(plans, { more, urls: job === 'list' ? list.urls : [], ...(name.trim() ? { name: name.trim() } : {}), ...(source !== 'none' ? { source } : {}) },
      row => { all.push(row); setTold([...all]); });
    setBusy(false);
    if (all.length === total && all.every(row => row.result === 'started')) {
      showToast({ tone: 'ok', title: t('startedN', { count: total }) });
      close();
      return;
    }
    // What was not opened stays in the field, so a second press opens only that.
    if (job === 'list') { setText(missed.join('\n')); setLeft(missed.length); }
  };
  const signIn = async () => {
    const computer = machines.find(row => row.id === where);
    if (!computer || !to) return;
    setBusy(true);
    const at = await startKept(computer, { name: name.trim(), url: to, more, keep });
    setBusy(false);
    if (at) go(browserLink(selection(at)), { replace: true, gone: true });
  };
  const failed = (error: unknown) => {
    setBusy(false);
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    showErrorToast(t(outcomeOf(error, true) === 'pending' ? 'keepUnknown' : code === 'CHECKPOINT_IN_USE' ? 'keepInUse' : code === 'VALIDATION_ERROR' ? 'keepNot' : 'changeError'), error);
  };

  if (job === 'agent') return <GiveTask rows={[]} machines={machines} initial={first} close={close} back={() => setJob('list')} />;
  return (
    <Dialog isOpen onOpenChange={open => { if (!open) close(); }} overlayId="browsers-start" size="lg" sign="window" title={t('startMany')} why={t('startManyWhy')}
      busy={busy} dirty={!!(url || name || text) && !told.length} {...(busy ? {} : { guardParams: ['win'] })}
      primaryLabel={job === 'signin' ? t('openSignIn') : job === 'list' ? (list.urls.length ? t('openList', { count: list.urls.length }) : t('job.list')) : t('startN', { count: total })}
      primaryDisabled={!!reason} primaryDisabledReason={reason}
      onPrimary={() => { void (job === 'signin' ? signIn() : launch()).catch(failed); }}
      footer={busy ? <span role="status">{job === 'signin' ? t('startingOne') : t('startedOf', { n: told.filter(row => row.result === 'started' || row.result === 'partly').length, of: total })}</span>
        : <TextButton onPress={options}>{t('oneWithOptions')}</TextButton>}>
      <PickTiles className={agentWay.className} label={t('jobFor')} value={job} onChange={setJob} isDisabled={busy} options={[
        { value: 'agent', sign: 'terminal', label: agentWay.label, description: agentWay.description },
        { value: 'list', sign: 'list', label: t('job.list'), description: t('job.listWhy') },
        { value: 'signin', sign: 'key', label: t(keep ? 'job.signin' : 'job.signinOnly'), description: t(keep ? 'job.signinWhy' : 'job.signinOnlyWhy') },
        { value: 'empty', sign: 'window', label: t('job.empty'), description: t('job.emptyWhy') },
      ]} />
      {!busy && <Firefox on={asked ?? machines.find(row => row.id === first)} />}
      {job === 'list' && <TextField multiline rows={5} label={t('list')} placeholder={'example.com\nexample.org/news'} value={text} onChange={setText} isDisabled={busy}
        description={list.urls.length && total ? t('dealt', { count: list.urls.length, browsers: total }) : t('listHelp')} errorMessage={!busy && list.wrong[0] ? t('wrongLine', { line: list.wrong[0] }) : undefined} />}
      {job === 'signin' ? <>
        <div className={s.pair}>
          <TextField label={t('signinPage')} placeholder="example.com/login" value={url} onChange={setUrl} isDisabled={busy} errorMessage={url.trim() && !to ? t('invalid') : undefined} />
          <TextField label={t(keep ? 'keepName' : 'groupName')} placeholder={t('keepNameHint')} value={name} onChange={setName} isDisabled={busy} />
        </div>
        <PickField label={t('computer')}>{field => <PlainPick {...field} value={where} onChange={setWhere} isDisabled={busy}
          options={machines.map(row => ({ value: row.id, label: row.name, ...(used(row.id) ? { description: used(row.id) } : {}) }))} />}</PickField>
        <Notice>{t(keep ? 'keepHelp' : said === 'old' ? 'keepOld' : said === 'unsure' ? 'keepUnsure' : 'keepOff', { name: asked?.name?.trim() || t('computer.thisStart') })}</Notice>
      </> : <>
        <FormSection title={t('howMany')} description={t('memoryEach', { each: formatMemory(bytesToMemoryGb(EACH)), count: Math.max(1, total), all: formatMemory(bytesToMemoryGb(EACH * Math.max(1, total))) })}>
          <ul className={s.counts}>
            {machines.map(row => <li key={row.id}>
              <span className={s.name}><strong><ComputerHover id={row.id} name={row.name}>{row.name}</ComputerHover></strong><span>{[t('runningN', { count: running(row.id) }), used(row.id)].filter(Boolean).join(', ')}</span></span>
              <NumberField aria-label={t('countOn', { computer: row.name })} value={counts[row.id] ?? 0} minValue={0} maxValue={MOST}
                onChange={n => setCounts({ ...counts, [row.id]: Number.isFinite(n) ? n : 0 })} isDisabled={busy} />
            </li>)}
          </ul>
        </FormSection>
        <div className={s.pair}>
          <TextField label={t('groupName')} placeholder={t('groupNameHint')} value={name} onChange={setName} isDisabled={busy} />
          <PickField label={t('takeSignins')}>{field => <PlainPick {...field} value={source} onChange={setSource} isDisabled={busy}
            options={[{ value: 'none', label: t('noSignins') }, ...sources.map(row => ({ value: keyOf(row), label: row.entry?.name || t('address', { computer: row.host.name, n: row.index }), description: t('address', { computer: row.host.name, n: row.index }) }))]} />}</PickField>
        </div>
        {source !== 'none' && <Notice>{t('copyWarning')}</Notice>}
      </>}
      <MoreOptions value={more} onChange={setMore} computer={asked} free={free} noLimit={noLimit} isDisabled={busy} />
      {full.map(row => <Notice key={row.server} level="warn">{t('serverFull', { count: row.count, names: row.names, all: formatMemory(bytesToMemoryGb(EACH * row.count)) })}</Notice>)}
      {tight.length > 0 && <Notice level="warn">{t('memoryTight', { count: tight.length, names: tight.map(row => row.name).join(', ') })}</Notice>}
      {told.some(row => row.result !== 'started') && <Notice level="warn"><ul className={s.results}>
        {told.filter(row => row.result !== 'started').map((row, i) => <li key={i}>{t(`result.${row.result}`, { name: row.index ? t('address', { computer: row.computer.name, n: row.index }) : row.computer.name })}</li>)}
        {left > 0 && <li>{t('leftLines', { count: left })}</li>}
      </ul></Notice>}
    </Dialog>
  );
}
