// "Look at it" opens a thing with the answers its card offers, or the single choice for a version.
// A page takes all the room of the drawer and scrolls in itself. A sheet of paper is as wide as the drawer and scrolls with it.
import { Button, Drawer, ErrorState, LinkButton, Skeleton, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { useContent } from '../data';
import type { Given, Press } from '../deck';
import { WEB_RIGHTS, linkOf } from '../outcome';
import type { Card, Outcome, Ready } from '../types';
import { DraftFrame } from './DraftFrame';
import { Shown } from './MadeSheet';
import { answerInGap, otherPress, type Version } from './OneCard';
import { Instead, Panel } from './Panel';
import { useIsSheet, useReady, useThing, type Thing } from './Real';
import strings from './Run.strings.en.json';
import s from './Run.module.css';
import { Sheet } from './Sheet';

function Whole({ title, thing }: { title: string; thing: Thing }) {
  const isPaper = useIsSheet(thing);
  return isPaper
    ? <div className={s.whole} data-feed-whole="" data-sheet=""><Sheet fit="width" title={title} html={thing.text} gap={thing.gap} answer={thing.answer} /></div>
    : <div data-feed-whole=""><DraftFrame className={s.wholePage} title={title} html={thing.text} /></div>;
}

export interface Answers {
  onPress: (p: Press) => void;
  /** "Change it": the field on the card opens, and nothing is sent before that. */
  onChange: () => void;
}
/** The two answers under a finished thing. */
interface AnswerProps { answers: Answers; outcome?: Outcome | undefined; onClose: () => void }
function KeepIt({ answers, outcome, onClose }: AnswerProps) {
  const t = useStrings(strings);
  const good = !outcome || outcome.state === 'done' ? 'card.keep' : outcome.state === 'said' ? 'card.good' : 'card.leave';
  return <Button variant="primary" chip={false} onPress={() => { answers.onPress({ kind: 'good', value: t(good) }); onClose(); }}>{t(good)}</Button>;
}
/** None under one that was only replied to, or could not be done. */
function ChangeIt({ answers, outcome, onClose }: AnswerProps) {
  const t = useStrings(strings);
  if (outcome && outcome.state !== 'done') return null;
  const other = outcome?.other && otherPress(outcome.point, outcome.other);
  return other
    ? <Button chip={false} literal onPress={() => { answers.onPress(other); onClose(); }}>{other.value}</Button>
    : <Button chip={false} onPress={answers.onChange}>{t('card.change')}</Button>;
}

/** `inline`: the page stands in a drawer already (beside a Bot on a phone), so the thing takes the place of the cards. */
interface PlaceProps { inline: boolean; onClose: () => void }
interface OpenProps extends PlaceProps {
  overlayId: string;
  title: string;
  subtitle?: string | undefined;
  /** The address of the thing itself; ''. */
  link?: string | undefined;
  answers?: Answers | undefined;
  choose?: ReactNode;
  outcome?: Outcome | undefined;
  children: ReactNode;
}
function Open({ inline, overlayId, title, subtitle, link = '', answers, choose, outcome, onClose, children }: OpenProps) {
  const t = useStrings(strings);
  const there = link ? <LinkButton size="sm" chip={false} href={link}>{t('card.open')}</LinkButton> : undefined;
  const primary = answers ? <KeepIt answers={answers} outcome={outcome} onClose={onClose} /> : choose;
  const secondary = answers ? <ChangeIt answers={answers} outcome={outcome} onClose={onClose} /> : undefined;
  if (inline) return <Instead title={title} onBack={onClose}><Panel title={title} primary={primary ?? there} secondary={primary ? <>{secondary}{there}</> : undefined}>{children}</Panel></Instead>;
  return (
    <Drawer sign="feed" isOpen onOpenChange={(isOpen) => { if (!isOpen) onClose(); }} overlayId={overlayId} resizeKey="feed-look" size="lg" title={title} subtitle={subtitle} actions={there} primary={primary} secondary={secondary} cancel={answers ? false : undefined}>
      {children}
    </Drawer>
  );
}

function OpenThing({ thing, ...place }: { thing: Thing | null } & Omit<OpenProps, 'overlayId' | 'children'>) {
  const t = useStrings(strings);
  const { title } = place;
  return (
    <Open {...place} overlayId="feed-outcome">
      {!thing ? <span className={s.body}>{t('look.failed')}</span>
        : thing.text === '' ? <Skeleton variant="detail" rows={6} />
        : thing.kind === 'page' ? <Whole title={title} thing={thing} />
        : thing.kind === 'web' ? <div className={s.whole} data-feed-whole=""><iframe className={s.web} title={title} src={thing.text} sandbox={WEB_RIGHTS} allow="" referrerPolicy="no-referrer" /></div>
        : thing.kind === 'picture' ? <img className={s.wholePicture} src={thing.text} alt={title} />
        : <div className={s.lines} data-large="" data-letter={thing.kind === 'text' ? '' : undefined} data-literal="">{thing.text}</div>}
    </Open>
  );
}

/** Only the answer belonging to the version being inspected is offered here. */
export function VersionSheet({ version, title, onChoose, ...place }: PlaceProps & { version: Version; title: string; onChoose: (() => void) | undefined }) {
  const choose = onChoose && <Button variant="primary" chip={false} literal wrap onPress={onChoose}>{version.text}</Button>;
  return <OpenThing {...place} thing={version.show} title={title} choose={choose} />;
}

export interface CardSheetProps extends PlaceProps {
  card: Card;
  /** Which of its results, for a finished card. */
  open: number;
  bot: string;
  /** What was answered to it. */
  given: Given | undefined;
  /** undefined: the card takes no answer any more. */
  answers: Answers | undefined;
}
/** What a card shows, whole: the page at its own address, a page or a picture of the Bot's files, or a text. A question keeps its answers
 *  on its card, and what is answered already stands in the gap here as well. */
export function CardSheet({ card, open, bot, given, answers, ...place }: CardSheetProps) {
  const t = useStrings(strings);
  const outcome = card.outcomes?.[open];
  const thing = useThing(card, undefined, false, open);
  return (
    <OpenThing
      {...place}
      thing={thing && { ...thing, answer: given ? answerInGap(given) : '' }}
      title={outcome?.title ?? card.title}
      subtitle={thing?.hasChanged ? t('card.changedAgain') : outcome && t('look.by', { bot })}
      link={outcome && linkOf(outcome)}
      answers={outcome && answers}
      outcome={outcome}
    />
  );
}

/** One of the finished things in the row "Ready so far", whole. Its card was answered, or still comes: here it is only looked at. */
export function ReadySheet({ feed, ready, bot, ...place }: { feed: string; ready: Ready; bot: string } & PlaceProps) {
  const t = useStrings(strings);
  const thing = useReady(feed, ready);
  return <OpenThing {...place} thing={thing} title={ready.name} subtitle={thing?.hasChanged ? t('card.changedAgain') : t('look.by', { bot })} link={linkOf(ready.outcome)} />;
}

export interface LookSheetProps extends PlaceProps {
  /** The card of the finished thing. What was made is read with its content: the list of made things can come later than the card. */
  card: Card;
  bot: string;
  /** undefined: its card takes no answer any more. */
  answers: Answers | undefined;
}

export function LookSheet({ card, bot, answers, ...place }: LookSheetProps) {
  const t = useStrings(strings);
  const read = useContent(card.feed, card.made);
  const made = read.data?.made;
  // A plain file keeps its lines; a text with headings is read as one, and a page is a page.
  const isPlain = made?.kind === 'text' && !made.file.endsWith('.md');
  return (
    <Open {...place} overlayId="feed-look" title={card.title} subtitle={t('look.sub', { bot })} answers={answers}>
      {read.isError && !read.data ? <ErrorState size="sm" title={t('look.failed')} error={read.error} onRetry={() => void read.refetch()} />
        : !read.data || !made ? <Skeleton variant="detail" rows={6} />
        : made.kind === 'page' ? <Whole title={made.title} thing={{ kind: 'page', text: read.data.content }} />
        : isPlain ? <div className={s.lines} data-large="" data-letter="" data-literal="">{read.data.content}</div>
        : <Shown made={made} content={read.data.content} />}
    </Open>
  );
}
