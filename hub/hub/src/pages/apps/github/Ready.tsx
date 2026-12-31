// Ready, the second step of From GitHub: one program, what it is on
// the left and what will happen on the right, with Start on the same screen as what it starts. Nothing is sent before
// Start; the pane (GitHubPane) owns the run, the key in the address (`gh=`) and the way back to the Library.
//   - A library program shows its mark, name, tagline, kind, port and stack, why to pick it, and its facts (the repository,
//     how it opens, what it usually runs with, the licence as GitHub reported it, its project site, its tags), then that
//     Hoody doesn't make, review or update it. A pasted repository shows what is known: a "?" mark, owner/repo, "Not in
//     the library", the repository, and the stronger caution.
//   - No approvals choice here: every approval waits at its gate, where a gate that offers it can be allowed for
//     the rest of this install's session by the person's own press (GitHubPane).
//   - Not ready: a reason the pane already knows (the computer's status before Start, or the run's check
//     refusing after it) stands in the caution's place, in the warning tone, with its actions; Start stays, off while the
//     computer is known not to be ready, or as Try again after a refused check. No computer at all: the install box is the
//     kit's ComputerRequired, inline (no page header of its own), and there is no Start.
//   - Focus: the pane asks for the heading (a card was picked) or Start (Enter on an address) when Ready opens; Escape is
//     the Library button.
//   - Narrow (the pane's own width under 600 px): the program, then the install box, Start last and full width.
import { AnatomySection, Band, Button, SignText, ComputerRequired, Facts, Row, Stack, StepList, Tag, focusSection, useStrings, type RealmColor } from '@kit';
import type { Target } from '@core';
import { useEffect, useRef } from 'react';
import type { Repo } from '../github';
import strings from '../strings.en.json';
import type { LibraryProgram } from './library';
import { ProgramMark } from './marks';
import type { Block } from './run';
import g from './github.module.css';
// The block's way out and the facts, shared with Ready.term.tsx (one copy, no stylesheet).
import { BlockActions, BlockWords, readyFacts } from './readyParts';

export { BlockActions } from './readyParts';

/** Why Start can't run now: the sentence, whether it may add that nothing was sent (a check refused after Start),
 *  and its way out. */
export interface ReadyBlock {
  text: string;
  notSent?: boolean;
  /** What the block offers (BlockActions). */
  act: Block;
  /** The computer it is about: its restart stands in the words when its agent is too old (BlockWords). */
  on: Target | null;
}

export interface ReadyProps {
  repo: Repo;
  /** The library program at this repository, when it is one. */
  program: LibraryProgram | undefined;
  /** The program's category tint (decoration only). */
  tint?: RealmColor | undefined;
  /** The computer it installs on, by name, and its colour mark. */
  computer: string;
  computerColor?: string | null | undefined;
  /** Start can run (a computer and a signed-in account, nothing known against it). */
  canStart: boolean;
  /** The run's checks are out (Start pressed): Start is busy. */
  checking?: boolean;
  /** In the caution's place: why it can't start. */
  block?: ReadyBlock | null;
  /** No computer at all: ComputerRequired in the install box, no Start. */
  noComputer?: boolean;
  model?: React.ReactNode;
  onStart: () => void;
  /** Back to the Library (the ghost button and Escape). */
  onBack: () => void;
  narrow: boolean;
  /** Where focus goes when Ready opens: its heading (a card was picked), Start (Enter on an address), or nowhere (a link). */
  focus: 'heading' | 'start' | null;
  /** The program's own page: its name, mark, line and way back stand in the page's head, so here the install comes first
   *  and the facts beside it, under their own title. */
  onPage?: boolean | undefined;
}

/** The two parts' anchors (focusSection finds the heading by them). */
const WHAT = 'gh-ready-what';
const HOW = 'gh-ready-how';

export function Ready({ repo, program, tint, computer, computerColor, canStart, checking, block, noComputer, model, onStart, onBack, narrow, focus, onPage }: ReadyProps) {
  const t = useStrings(strings);
  const root = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  // Once, when Ready opens (the pane keys it by what it shows).
  useEffect(() => {
    if (focus === 'start') startRef.current?.focus();
    else if (focus === 'heading') focusSection(WHAT);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on open only
  }, []);
  // Escape, from anywhere inside Ready, is the Library button, never the drawer's close: taken on the way up, before the
  // drawer (which listens through React at the root) hears it.
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      back.current();
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, []);

  // The site is only a plain https address (readyParts.tsx, through library.ts homepageOf).
  const { shownRepo, facts } = readyFacts(t, repo, program);

  const left = (
    <div className={narrow ? undefined : g.readyWhat}>
      <AnatomySection id={WHAT} title={onPage ? t('gh.ready.facts', { name: program ? program.name : shownRepo }) : program ? program.name : shownRepo} description={onPage && program ? undefined : program ? t('gh.ready.tagline', { tagline: program.tagline }) : t('gh.notInLibrary')} note={program ? t('gh.inLibrary') : undefined}>
        {onPage ? null : <Row gap={2} wrap>
          <ProgramMark name={program ? program.name : '?'} size="xl" tint={program ? tint : undefined} />
          {program ? <Tag>{t(`gh.lib.kind.${program.kind}`)}</Tag> : null}
          {program && program.port !== null ? <Tag>{t('gh.ready.port', { port: program.port })}</Tag> : null}
          {program ? <Tag>{program.stack}</Tag> : null}
        </Row>}
        <Facts items={facts} columns={1} label={t('gh.ready.facts', { name: program ? program.name : shownRepo })} />
      </AnatomySection>
    </div>
  );
  const right = (
    <div className={narrow ? undefined : g.readyHow}>
      <AnatomySection id={HOW} title={t('gh.ready.install')}>
        {noComputer || onPage ? null : <Facts items={[{ label: t('gh.ready.installOn'), value: <SignText sign={{ computer: computerColor }}>{computer}</SignText> }]} columns={1} />}
        <StepList label={t('gh.stepsHow')} groups={[{ where: t('gh.stepsHow'), items: [{ text: t('gh.step.clone') }, { text: t('gh.step.install') }, { text: t('gh.step.start') }] }]} />
        {noComputer ? (
          <ComputerRequired inline state="none" body={t('gh.noComputer')} />
        ) : (
          <>
            {block ? (
              <Band tone="warn" actions={<BlockActions b={block.act} onRetry={canStart ? () => { startRef.current?.focus(); onStart(); } : undefined} />} /* noDetails: the reason the pane knows (the computer's status, or the run's check), mapped to its sentence; nothing was sent */>
                <BlockWords key={block.act.key} b={block.act} on={block.on}>{block.notSent ? t('gh.blockNotSent', { reason: block.text }) : block.text}</BlockWords>
              </Band>
            ) : (
              /* The one caution before Start: a pasted repository gets the stronger one. */
              <Band tone={program ? 'neutral' : 'warn'} /* noDetails: the Hub's own caution about the repo; nothing was sent */>
                {program ? t('gh.ready.caution', { repo: shownRepo, computer }) : t('gh.warning', { repo: shownRepo, computer })}
              </Band>
            )}
            {model}
            <Row>
              <Button ref={startRef} variant="primary" onPress={onStart} isDisabled={!canStart || !!checking} busy={!!checking} fullWidth>
                {/* On the program's own page the button says what the part above it is called. */}
                {t(onPage ? 'gh.ready.install' : 'gh.start')}
              </Button>
            </Row>
          </>
        )}
      </AnatomySection>
    </div>
  );
  return (
    <div ref={root}>
      <Stack gap={3}>
        {onPage ? null : (
          <Row>
            <Button variant="ghost" icon="arrow-left" onPress={onBack}>
              {t('gh.toLibrary')}
            </Button>
          </Row>
        )}
        {narrow ? (
          <Stack gap={4}>
            {onPage ? right : left}
            {onPage ? left : right}
          </Stack>
        ) : (
          <Row gap={onPage ? 6 : 4} align="start">
            {onPage ? right : left}
            {onPage ? left : right}
          </Row>
        )}
      </Stack>
    </div>
  );
}
