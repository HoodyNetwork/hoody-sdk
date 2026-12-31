// The parts of Ready (From GitHub's second step) both siblings draw the same way: the block's way out and the program's
// facts. Ready.tsx (browser) and Ready.term.tsx (terminal) keep only their own frame, mark and keys. It imports no
// stylesheet, so the terminal Hub loads it too.
import { RestartLine, Row, Tag, TextButton, followPageLink, useGo, usePageLink, useStrings, type Fact } from '@kit';
import type { Target } from '@core';
import { useState } from 'react';
import { usePickRealm, useShowAllRealms } from '@app/PickRealm';
import type { Repo } from '../github';
import strings from '../strings.en.json';
import { homepageOf, type LibraryProgram } from './library';
import { repoPath } from './ready';
import type { Block } from './run';
import { links as computerLinks } from '../../computers/links';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** A block's way out, as the run card's BlockView offers it: Open Programs (start its agent), Open Computers (start
 *  the computer, or see what is wrong with it), New computer when the agent is known not to run, Try again (`onRetry`, the
 *  host's Start) when it only gave no answer; nothing for the rest (an agent that is too old has its restart in the words,
 *  BlockWords; another block only the Agent can clear has no way out in the Hub; Start is the Try again). */
export function BlockActions({ b, onRetry }: { b: Block; onRetry?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const go = useGo();
  const programs = usePageLink('programs');
  const computers = usePageLink('computers');
  return (
    <>
      {b.key === 'noAnswer' && onRetry ? <TextButton onPress={onRetry}>{t('gh.tryAgain')}</TextButton> : null}
      {b.act === 'programs' && programs ? <TextButton onPress={() => followPageLink(programs, go)}>{t('gh.openPrograms')}</TextButton> : null}
      {b.act === 'computers' && computers ? <TextButton onPress={() => followPageLink(computers, go)}>{t('gh.openComputers')}</TextButton> : null}
      {/* The create form is a place in the Hub's Computers page; no button when this load hides Computers. */}
      {b.key === 'unreachable' && computers ? (
        <TextButton onPress={() => (computers.kind === 'hub' ? go(computerLinks.create) : followPageLink(computers, go))}>{t('gh.newComputer')}</TextButton>
      ) : null}
      <RealmWay b={b} />
    </>
  );
}

/** A computer outside the realm shown: Show all realms, where its own realm is found by itself; under All realms its realms, one
 *  button each. The switch ends this page's check, and Start stands again. */
export function RealmWay({ b }: { b: Block }) {
  const all = useShowAllRealms();
  const pick = usePickRealm();
  if (b.key !== 'realm') return null;
  return all ? <TextButton literal onPress={all.press}>{all.label}</TextButton> : pick?.way ?? null;
}

/** The words of an agent that is too old, with its computer's restart behind them; what they said is past after it. */
export function OldAgentWords({ on, onReady, children }: { on: Target | null; onReady?: () => unknown; children: string }) {
  const [saidAt] = useState(() => Date.now());
  return <RestartLine target={on} {...(onReady ? { onReady } : {})} saidAt={saidAt}>{children}</RestartLine>;
}

/** A block's words. */
export function BlockWords({ b, on, children }: { b: Block; on: Target | null; children: string }) {
  return b.key === 'unsupported' ? <OldAgentWords on={on}>{children}</OldAgentWords> : children;
}

const opensAs = (t: T, p: LibraryProgram): string =>
  p.kind === 'terminal' ? t('gh.ready.opens.terminal') : p.port !== null ? t(`gh.ready.opens.${p.kind}Port`, { port: p.port }) : t(`gh.ready.opens.${p.kind}`);

/** The repository's address, its shown name and the program's facts. The project site is only a plain https address
 *  (library.ts homepageOf), never an http or credential-bearing one. */
export function readyFacts(t: T, repo: Repo, program: LibraryProgram | undefined): { address: string; shownRepo: string; facts: Fact[] } {
  const address = `https://github.com/${repoPath(repo)}`;
  const shownRepo = `${repo.owner}/${repo.name}`;
  const site = program ? homepageOf(program) : null;
  const facts: Fact[] = program
    ? [
        { label: t('gh.ready.why'), value: program.why, wide: true },
        { label: t('gh.ready.repository'), url: address },
        { label: t('gh.ready.opensAs'), value: opensAs(t, program) },
        { label: t('gh.ready.runWith'), value: program.stack },
        { label: t('gh.ready.licence'), value: program.license === 'custom' ? t('gh.ready.licenceOwn') : t('gh.ready.licenceAs', { licence: program.license }) },
        ...(site ? [{ label: t('gh.ready.site'), url: site }] : []),
        ...(program.tags.length ? [{ label: t('gh.ready.tags'), value: <Row gap={1} wrap>{program.tags.map((x) => <Tag key={x}>{x}</Tag>)}</Row> }] : []),
      ]
    : [{ label: t('gh.ready.repository'), url: address }];
  return { address, shownRepo, facts };
}
