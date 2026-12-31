// What a Feed looks like, for whoever has nothing in one yet: two made-up questions about the start page of an app, which is drawn in
// the card and changes with each answer (kit/steps/TryCard, StartPage). It knows no data and sends nothing, and says that it is an
// example.
import { TextButton, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import { StartPage } from '@kit/steps/StartPage';
import { ExampleBelow, TryCard, WithExample, WithExampleCard, WithExampleHead, WithExampleMore } from '@kit/steps/TryCard';
import strings from './Example.strings.en.json';

const LEADS = ['what', 'demo', 'price'] as const;
const LOOKS = ['calm', 'dark', 'bold'] as const;

/** The card. `bot`: whose name stands on it; without one it is "Your Bot". */
export function Example({ bot }: { bot?: string | undefined }) {
  const t = useStrings(strings);
  const [lead, setLead] = useState<(typeof LEADS)[number] | null>(null);
  const [look, setLook] = useState<(typeof LOOKS)[number] | null>(null);
  const [isSecond, setSecond] = useState(false);
  const name = bot || t('yourBot');
  const page = lead ?? 'now';
  const headline = t(`${page}.headline`);
  const card = { label: t('label'), name, badge: t('tag') };
  const picture = (
    <StartPage
      lead={lead}
      look={look}
      label={t('pic', { headline })}
      headline={headline}
      text={t(`${page}.text`)}
      button={t(`${page}.button`)}
      facts={[t('fact.reads'), t('fact.sorts'), t('fact.writes')]}
      plans={[t('plan.solo'), t('plan.pro'), t('plan.team')]}
    />
  );
  return isSecond ? (
    <TryCard
      {...card}
      title={t('look')}
      options={LOOKS.map((x) => ({ id: x, label: t(x) }))}
      chosen={look}
      onChoose={setLook}
      status={t(look === null ? 'tap' : 'grows')}
      move={{ label: t('again'), onPress: () => setSecond(false) }}
    >
      {picture}
    </TryCard>
  ) : (
    <TryCard
      {...card}
      title={t('title')}
      options={LEADS.map((x) => ({ id: x, label: t(x) }))}
      chosen={lead}
      onChoose={setLead}
      status={lead === null ? t('tap') : t('draft', { bot: name })}
      move={lead === null ? undefined : { label: t('second'), onPress: () => setSecond(true) }}
    >
      {picture}
    </TryCard>
  );
}

export interface EmptyFeedProps {
  title: string;
  body: string;
  bot?: string | undefined;
  action?: ReactNode;
  /** The way back, where the example is a place of its own. */
  back?: ReactNode;
  /** Its place has an edge already and scrolls. */
  isPage?: boolean;
  children?: ReactNode;
}

/** Nothing is in a Feed here yet: what is so, the example, and the one way on. */
export function EmptyFeed({ title, body, bot, action, back, isPage = false, children }: EmptyFeedProps) {
  return (
    <WithExample flush={isPage}>
      <WithExampleHead title={title} body={body} back={back}>{action}</WithExampleHead>
      <WithExampleCard><Example bot={bot} /></WithExampleCard>
      {children && <WithExampleMore>{children}</WithExampleMore>}
    </WithExample>
  );
}

/** "See an example" where a Feed has nothing to show right now: it opens right there, and the same press closes it. */
export function SeeExample({ bot }: { bot?: string | undefined }) {
  const t = useStrings(strings);
  const [isOpen, setOpen] = useState(false);
  return (
    <ExampleBelow>
      <TextButton aria-expanded={isOpen} onPress={() => setOpen(!isOpen)}>{t(isOpen ? 'hide' : 'see')}</TextButton>
      {isOpen && <Example bot={bot} />}
    </ExampleBelow>
  );
}
