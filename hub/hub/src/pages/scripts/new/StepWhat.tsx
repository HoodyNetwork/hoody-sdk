// Step 1 of New script, "What it does": the description and its examples (the AI way, the
// default), or an idea from the grid, or the choice to write the code. Pure presentation: the flow owns the draft.
import { WriterModel, type WriterChoice } from '../parts/WriterModel';
import { ActionMenu, AnatomySection, Band, Button, RowNote, SubSection, SuggestionActions, TextButton, TextField, useStrings, type MenuGroup } from '@kit';
import { PlainBox } from '@kit/chat';
import { StartModelPick } from '@kit/agent/StartModel';
import { ChooseTile } from '../parts/Choose';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { TEMPLATES } from '../logic';
import strings from '../strings.en.json';
import f from './Flow.module.css';
import { focusDescriptionEnd } from '../describeFocus';

import type { Way } from './draft';
import { EXAMPLES } from './examples';
import { WayTitle } from './WayTitle';
import { WEB } from './look';

export type { Way };
export { EXAMPLES };
// The "+N more" under the idea grid: ideas the assistant builds, simple ones first, then ones that show what
// a computer's kits do (the browser, phone notifications, storage). None is a ready-made idea, and the button says the
// assistant builds them: choosing one goes to Describe it with its words in the box, kept after what is there, as an
// example does, and nothing is sent. A kit menu, not a dialog of radios: its rows scroll into view under the keys.
export const MORE_IDEAS = [
  { group: 'moreSimple', ids: ['hello', 'myip', 'counter', 'health', 'pick', 'qr'] },
  { group: 'moreFurther', ids: ['shortlinks', 'guestbook', 'translate', 'weather', 'feeds', 'poll'] },
  { group: 'moreHoody', ids: ['screenshot', 'pagewatch', 'price', 'askdb', 'cloud', 'photos'] },
] as const;
export type MoreIdea = (typeof MORE_IDEAS)[number]['ids'][number];
const MORE_COUNT = MORE_IDEAS.reduce((n, g) => n + g.ids.length, 0);
const READY = { kind: 'ready' } as const;
/** On the web so many examples stand under the field; the rest are in the menu beside them. */
const SHOWN = 3;
export interface StepWhatProps {
  model?: WriterChoice;
  way: Way;
  onWay: (w: Way) => void;
  description: string;
  onDescription: (v: string) => void;
  /** Why the assistant can't be used here (a strings key), or null. The AI way is then disabled and comes last. */
  aiOff: string | null;
  /** Why ideas can't be used here (a strings key), or null. */
  ideasOff: string | null;
  /** The realms to pick from, one button each, where that is what ideas (and the assistant) wait for. */
  ideasRealm?: ReactNode;
  /** Asks the computer and its agent again. */
  onAgain?: (() => Promise<unknown>) | undefined;
  computer: string;
  idea: string | null;
  onIdea: (name: string) => void;
  /** Continue was pressed with nothing to go on: say what is missing. */
  missing: boolean;
  /** The flow's primary (Ctrl/Cmd+Enter in the description). */
  onSubmit: () => void;
  /** The flow opened on this step: the caret goes to the end of the description, without scrolling. */
  focusOnMount: boolean;
}

/** The example's words after what is there: the text stays as typed, the example follows on a new paragraph (once). */
export function withExample(text: string, words: string): string {
  if (text === '') return words;
  if (text.includes(words)) return text;
  const gap = text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  return `${text}${gap}${words}`;
}

export function StepWhat(p: StepWhatProps) {
  const t = useStrings(strings);
  // The description's textarea, through the field's own ref (no DOM search, so the terminal's field handle serves too).
  const input = useRef<HTMLTextAreaElement>(null);
  const field = () => input.current;
  useEffect(() => {
    if (!p.focusOnMount || p.way !== 'ai' || p.aiOff) return;
    focusDescriptionEnd(field, { later: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the flow opens on this step
  }, []);
  const take = (words: string) => {
    const next = withExample(p.description, words);
    p.onDescription(next);
    focusDescriptionEnd(field, { at: next.length, later: true });
  };
  const takeExample = (id: (typeof EXAMPLES)[number]) => take(t(`new.ex.${id}.fill` as never));
  // A more idea is described, so it moves to the AI way (its box mounts with the change; the caret goes there next frame).
  const takeMore = (id: MoreIdea) => {
    p.onWay('ai');
    take(t(`more.${id}.fill` as never));
  };
  const more: MenuGroup[] = MORE_IDEAS.map((g) => ({
    id: g.group,
    label: t(`flow.what.${g.group}`),
    items: g.ids.map((id) => ({ id, icon: 'scripts' as const, label: t(`more.${id}` as never), description: t(`more.${id}.body` as never), onAction: () => takeMore(id) })),
  }));
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); p.onSubmit(); }
  };
  const aiCard = (
    <OptionCard icon="sparkle"
      key="ai"
      title={t('flow.what.aiCard')}
      body={p.aiOff ? t(p.aiOff as never, { computer: p.computer }) : t('flow.what.aiCardBody')}
      on={p.way === 'ai'}
      disabled={!!p.aiOff}
      onPress={() => p.onWay('ai')}
    />
  );
  const ideaCard = <OptionCard icon="apps" key="idea" title={t('flow.what.ideaCard')} body={p.ideasOff ? t(p.ideasOff as never) : t('flow.what.ideaCardBody')} on={p.way === 'idea'} disabled={!!p.ideasOff} onPress={() => p.onWay('idea')} />;
  const writeCard = <OptionCard icon="scripts" key="write" title={t('flow.what.writeCard')} body={t('flow.what.writeCardBody')} on={p.way === 'write'} onPress={() => p.onWay('write')} />;
  // The way comes first: the three ways as one row, the chosen one pressed. With the assistant unavailable
  // its card comes last, disabled with its reason, and nothing focuses the dead box.
  const ways = p.aiOff ? [ideaCard, writeCard, aiCard] : [aiCard, ideaCard, writeCard];
  // On the web writing comes first, and the other ways are one quiet line under it. The way that can't be used says why.
  const others: { way: Way; label: string; off: string | null }[] = [
    // Writing the code is what this step then shows, so the reason does not send the person there.
    // Never closed: without the agent its box still takes the words, and says there why nothing is built yet.
    { way: 'ai' as const, label: t('flow.what.aiCard'), off: null },
    { way: 'idea' as const, label: t('flow.what.ideaCard'), off: p.ideasOff ? t(p.ideasOff as never) : null },
    { way: 'write' as const, label: t('flow.what.writeCard'), off: null },
  ].filter((w) => w.way !== p.way || w.off);
  if (p.aiOff) others.push(...others.splice(0, 1));
  // The agent can't build here now: the box stays with what was typed (the same field, so a caret in it stays too), one notice under
  // it says why, and the step's own button goes on with the code. An idea is offered only while ideas can be set up.
  const [asking, setAsking] = useState(false);
  const again = p.onAgain;
  const blocked = WEB && p.way === 'write' && p.aiOff !== null;
  const silent = blocked && p.aiOff === 'new.noWriter';
  const describing = blocked || (p.way === 'ai' && !p.aiOff);
  const notice = blocked ? (
    <>
      <Band
        tone="warn"
        size="table" /* noDetails: what the page read of the agent; nothing was sent */
        actions={silent && again ? <Button size="sm" busy={asking} onPress={() => { setAsking(true); void again().finally(() => setAsking(false)); }}>{t('flow.what.again')}</Button> : undefined}
      >
        {t((silent ? 'flow.what.agentSilent' : p.aiOff) as never, { computer: p.computer })}
      </Band>
      {p.ideasOff ? p.ideasRealm : <div className={f.otherLine}><span className={f.or}>{t('flow.what.or')}</span><TextButton onPress={() => p.onWay('idea')}>{t('flow.what.ideaCard')}</TextButton></div>}
    </>
  ) : null;
  const otherWays = notice ?? (WEB ? (
    <div className={f.others}>
      <div className={f.otherLine}>
        <span className={f.or}>{t('flow.what.or')}</span>
        {others.map((w) => <TextButton key={w.way} isDisabled={!!w.off} onPress={() => p.onWay(w.way)}>{w.label}</TextButton>)}
      </div>
      {others.map((w) => (w.off ? <RowNote key={w.way}>{w.off}</RowNote> : null))}
      {p.ideasRealm}
    </div>
  ) : null);
  return (
    <AnatomySection
      id="new-what"
      // The examples and the ideas are lists built into the page, never read: always ready.
      state={READY}
      title={t(p.way === 'idea' ? 'flow.what.ideaTitle' : p.way === 'write' && WEB && !blocked ? 'flow.what.writeTitle' : 'flow.what.title')}
      description={t(p.way === 'idea' ? 'flow.what.ideaLead' : p.way === 'write' && !blocked ? 'flow.what.writeLead' : 'flow.what.lead')}
    >
      {WEB ? null : (
        <SubSection title={t('flow.what.how')}>
          <div className={f.cards}>{ways}</div>
        </SubSection>
      )}
      {describing ? (
        <>
          {/* On the web it is the Hub's one message box: which model builds it stands in it, and Send goes on, as Continue does. */}
          {WEB ? (
            <PlainBox
              flush draft={p.description} setDraft={p.onDescription} inputRef={input} placeholder={t('ask.hint')} label={t('flow.what.describe')} max={Infinity /* a script has no longest description */}
              canSend={!blocked && p.description.trim() !== ''} onSend={p.onSubmit} sendWhy={blocked ? '' /* the note over the box says it */ : p.description.trim() === '' ? t('flow.what.missing') : ''} sendQuiet sendLabel={t('ai.send')}
              lead={blocked || !p.model ? undefined : <StartModelPick field={p.model.controls.field} size="toolbar" levelBeside />}
            />
          ) : <div>
            <TextField
              inputRef={input}
              label={t('flow.what.describe')}
              value={p.description}
              onChange={p.onDescription}
              // Without the agent these words build nothing yet: the keys do not go on with an empty code step.
              onKeyDown={blocked ? undefined : keys}
              multiline
              rows={3}
              errorMessage={p.missing && !p.description.trim() ? t('flow.what.missing') : undefined}
            />
          </div>}
          {WEB && p.missing && !p.description.trim() ? <RowNote><span role="alert">{t('flow.what.missing')}</span></RowNote> : null}
          {blocked ? null : <WriterModel model={p.model} inBox={WEB} />}
          {otherWays}
          <div className={WEB ? f.examples : undefined}>
            <SuggestionActions label={t('new.examples')} actions={(WEB ? EXAMPLES.slice(0, SHOWN) : EXAMPLES).map((id) => ({ id, label: t(`new.ex.${id}` as never), onPress: () => takeExample(id) }))} />
            {WEB ? (
              <ActionMenu
                items={EXAMPLES.slice(SHOWN).map((id) => ({ id, label: t(`new.ex.${id}` as never), onAction: () => takeExample(id) }))}
                label={t('flow.what.moreExamples')}
                placement="bottom start"
                trigger={<Button size="sm" variant="ghost" iconEnd="chevron-down">{t('flow.what.moreExamples')}</Button>}
              />
            ) : null}
          </div>
        </>
      ) : null}
      {p.way === 'idea' && !p.ideasOff ? (
        <SubSection title={t('flow.what.ideasHeading')}>
          {/* The ready-made ideas: tiles in one column (no orphan hole); arrow keys move the pick, Continue goes on. */}
          <ChooseTile
            stacked
            label={t('new.pickIdea')}
            value={p.idea ?? undefined}
            onChange={p.onIdea}
            options={TEMPLATES.map((x) => ({ value: x.name, label: t(`idea.${x.name}` as never), description: t(`idea.${x.name}.body` as never) }))}
          />
          {/* Only with the assistant: every more idea is one it builds. */}
          {p.aiOff ? null : (
            <ActionMenu
              items={more}
              title={t('flow.what.moreTitle')}
              placement="bottom start"
              trigger={<Button size="sm" variant="ghost" iconEnd="chevron-down">{t('flow.what.more', { count: MORE_COUNT })}</Button>}
            />
          )}
          {p.missing && !p.idea ? <Band tone="danger" size="table" /* noDetails: the page's own check, Continue needs an idea first; nothing was sent */>{t('flow.what.pickFirst')}</Band> : null}
        </SubSection>
      ) : null}
      {describing ? null : otherWays}
    </AnatomySection>
  );
}

function OptionCard({ icon, title, body, on, disabled, onPress }: { icon: 'sparkle' | 'apps' | 'scripts'; title: string; body: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <button type="button" className={f.card} aria-pressed={on} disabled={disabled} data-on={on ? 'true' : undefined} onClick={onPress}>
      <span className={f.cardTitle}><WayTitle icon={icon} title={title} on={on} /></span>
      <span className={f.cardBody}>{body}</span>
    </button>
  );
}
