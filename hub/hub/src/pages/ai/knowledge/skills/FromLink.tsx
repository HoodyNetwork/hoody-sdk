// A skill from a link: a pasted address is read (link.ts), the agent's Skill Hub is asked for that skill, and it is shown whole
// before anything is added. The Hub itself fetches nothing. A link to a repository or a website shows the skills the Skill Hub finds
// from there, one alone is shown at once. What the Skill Hub calls a skill is the name in its SKILL.md, which need not be its folder's:
// a folder it does not know leads to the same list. "Add skill" installs exactly what was read (Hub.tsx useHubInstall) and then turns
// it on; it never trusts it. When only the turning on did not go through, the skill opens, where its switch says so.
import { useActionLink } from '../../auto/actionLink';
import { OnComputer } from '../../parts/OnComputer';
import { alive, capture } from '@core';
import { Button, ConfirmDialog, Drawer, type SectionState, Stack, SubSection, TextField, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { Lead } from '../../../../kit/calm';
import calmStrings from '../../calm.strings.en.json';
import { type SkillsAt, useHubPreview, useHubSearch, useToggle } from './data';
import { HubReading, HubResults, InstallSays, useHubInstall } from './Hub';
import { folderNote, hitsOf, skillLink, type SkillLink } from './link';
import addStrings from './add.strings.en.json';
import strings from './link.strings.en.json';
import type { HubRef } from './logic';
import type { MadeSkill } from './NewSkill';
import listStrings from './strings.en.json';

/** The shape of an address, the same in every language. */
const EXAMPLE = 'https://github.com/owner/repo/tree/main/skill';

export function FromLink({ at, start = '', onClose, onAdded, onOpen }: {
  at: SkillsAt;
  /** The link pasted elsewhere: read at once. */
  start?: string;
  onClose: () => void;
  /** Added and turned on, not trusted. */
  onAdded: (skill: MadeSkill) => void;
  /** Opens a skill of the list. */
  onOpen: (id: string) => void;
}) {
  const t = useStrings(strings);
  const ts = useStrings(listStrings);
  const tc = useStrings(calmStrings);
  const addWords = useStrings(addStrings);
  const [text, setText] = useState(start);
  // The link being shown, once it was asked for; another text in the field waits for the button.
  const [asked, setAsked] = useState<{ text: string; link: SkillLink }>(() => ({ text: start, link: skillLink(start) }));
  const [picked, setPicked] = useState<HubRef | null>(null);
  const link = skillLink(text);
  const now: SkillLink = asked.text === text ? asked.link : { k: 'none' };
  const source = now.k === 'source' ? now.source : '';
  const found = useHubSearch(at, source);
  const hits = source !== '' && found.data ? hitsOf(found.data.hits, source) : [];
  const only = hits.length === 1 ? hits[0]!.ref : null;
  const ref = now.k === 'none' ? null : picked ?? (now.k === 'skill' ? now.ref : only);
  const read = useHubPreview(at, ref);
  // Refused, or answered with another skill or nothing to install. Why (unknown there, an archive, too large) stays in the answer's
  // details, which core keeps from a read, so the sentence names them all.
  const missing = ref !== null && (read.error?.kind === 'bad_request' || read.error?.kind === 'not_found' || read.data === null);
  // A read waits for the connection without a word of its own.
  const offline = ref ? read.isPending && read.fetchStatus === 'paused' : source !== '' && found.isPending && found.fetchStatus === 'paused';
  const p = ref ? read.data ?? null : null;
  const install = useHubInstall(at, p);
  const name = install.done?.name || p?.name || '';
  const turn = useToggle(at, name);
  const [replacing, setReplacing] = useState(false);
  const [ending, setEnding] = useState(false);
  const [ended, setEnded] = useState<{ name: string; id: string; on: boolean } | null>(null);
  const pressed = useRef(false);
  const busy = install.run.busy || turn.busy || ending;

  // Once it is there: turned on, then handed back. Only for a press made here, and once.
  const last = async () => {
    if (!pressed.current || !install.done) return;
    pressed.current = false;
    setEnding(true);
    const ctx = capture(at.target);
    const id = install.done.id || install.installed?.id || '';
    const r = await turn.run({ ...at, name, disabled: false });
    if (!alive(ctx)) return;
    setEnding(false);
    setEnded({ name, id, on: r.outcome === 'done' });
  };
  // While it is busy the panel holds the page where it is, so the page is moved only once it no longer is.
  const handBack = () => {
    if (!ended) return;
    if (ended.on || ended.id === '') onAdded({ name: ended.name, id: ended.id }); else onOpen(ended.id);
  };
  const steps = useRef({ last, handBack });
  steps.current = { last, handBack };
  const there = install.done !== undefined;
  useActionLink('link-', !!p, (what) => {
    if (what === 'replace' && install.taken && !there && !install.busy && !busy) setReplacing(true);
  }, 'confirm');
  useEffect(() => { if (there) void steps.current.last(); }, [there]);
  const over = ended !== null && !busy;
  useEffect(() => { if (over) steps.current.handBack(); }, [over]);

  const add = (overwrite: boolean) => { pressed.current = true; void install.send(overwrite); };
  const typed = text.trim() !== '';
  const fault = !typed ? '' : link.k === 'none' ? t('bad.none') : link.k === 'bad' ? t(`bad.${link.why}`, { host: link.host }) : '';
  const show = () => {
    if (!typed || fault !== '') return;
    // The same link once more: the Skill Hub is asked again.
    if (missing) { void read.refetch(); return; }
    setPicked(null);
    setAsked({ text, link });
  };
  const back = picked !== null && !busy;
  const list = missing ? ref.source : source !== '' && !ref && !found.isPending ? source : '';
  const rest = useHubSearch(at, list);
  const none = list !== '' && rest.data !== undefined && hitsOf(rest.data.hits, list).length === 0;
  const branch = now.k === 'skill' || now.k === 'source' ? now.branch ?? '' : '';
  const folder = p && now.k === 'skill' && !picked ? folderNote(now.path, p.origin) : '';
  const again = () => void read.refetch();
  const state: SectionState | null = p ? { kind: 'ready' }
    : offline || missing ? null
      : (ref && read.isPending) || (source !== '' && !ref && found.isPending) ? { kind: 'loading', rows: 6 }
        : read.error ? { kind: 'failed', error: read.error, onRetry: again, busy: read.isFetching } : null;
  // What is wrong with the link stands under it, whoever found it.
  const linkError = fault || (missing ? t('missing', { name: ref.skillId, source: ref.source }) : offline ? t('offline') : '');

  return (
    <>
      <Drawer sign="book"
        overlayId="ai-skill-link"
        resizeKey="ai-skill-link"
        isOpen
        onOpenChange={(open) => { if (!open) onClose(); }}
        title={t('title')}
        why={addWords('way.link.line')}
        size="lg" height="fit"
        busy={busy}
        {...(back ? { onBack: () => setPicked(null), backLabel: ts('hub.back') } : {})}
        reason={p ? (install.taken ? ts('hub.taken', { folder: p.ref.skillId }) : t('help')) : !typed ? t('need') : undefined}
        reasonIcon="info"
        outcome={p && (install.held || install.readFailed || install.notTaken || (install.run.outcome !== undefined && !install.done)) ? <InstallSays i={install} p={p} t={ts} /> : undefined}
        primary={p
          ? there && !busy && install.installed
            ? <Button variant="primary" onPress={() => { if (install.installed) onOpen(install.installed.id); }}>{ts('hub.openIt')}</Button>
            : install.taken && !there
              ? <Button variant="primary" isDisabled={install.busy} busy={busy} onPress={() => setReplacing(true)}>{ts('hub.replace')}</Button>
              : <Button variant="primary" isDisabled={install.busy && !busy} busy={busy} onPress={() => add(false)}>{t('add')}</Button>
          : <Button variant="primary" isDisabled={!typed || fault !== '' || (now.k !== 'none' && !missing)} busy={missing && read.isFetching} disabledReason={!typed ? t('need') : fault || undefined} onPress={show}>{t('show')}</Button>}
      >
        <Stack gap={4}>
          <Lead>
            <TextField label={tc('link.what')} value={text} placeholder={EXAMPLE} mono maxLength={2048} onChange={setText} onEnter={show} errorMessage={linkError || undefined} description={folder !== '' ? t('folder', { folder }) : branch !== '' ? t('branch', { branch }) : undefined} isDisabled={busy || install.held}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the panel opens on its one field while there is no link to read
              autoFocus={start === ''} />
          </Lead>
          {p ? <OnComputer target={at.target} /> : null}
          {state ? (
            <SubSection title={ref ? ref.skillId : t('pick', { source })} state={state}>
              {p ? <HubReading p={p} t={ts}>{null}</HubReading> : null}
            </SubSection>
          ) : null}
          {list !== '' && (
            <SubSection title={t('pick', { source: list })} description={missing ? t('missing.why') : undefined} state={none ? { kind: 'notHere', icon: 'search', title: t('none', { source: list }) } : undefined}>
              <HubResults at={at} query={list} from={list} t={ts} onPick={setPicked} />
            </SubSection>
          )}
        </Stack>
      </Drawer>
      <ConfirmDialog sign="book"
        overlayId="ai-skill-link-replace"
        isOpen={replacing && p !== null}
        onOpenChange={(open) => { if (!open) setReplacing(false); }}
        tone="danger"
        title={ts('hub.replaceTitle', { folder: p?.ref.skillId ?? '' })}
        body={t('replaceBody', { folder: p?.ref.skillId ?? '' })}
        confirmLabel={ts('hub.replace')}
        onConfirm={() => { setReplacing(false); add(true); }}
      />
    </>
  );
}
