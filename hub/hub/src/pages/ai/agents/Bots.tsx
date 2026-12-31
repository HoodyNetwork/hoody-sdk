// "Bots" on one agent's page: which Bots of this computer, in the realm shown, may have a helper work as this agent, each
// with the way to that Bot's helper setting. A Bot does no work itself: for a job it starts a helper, and the helper works
// as an agent (the default one unless the person asks the Bot for another).
//   - The Bots come from core's one per-computer read (useComputerBots), the list the shell's badge already reads.
//   - A Bot whose row does not say which agents its helpers may work as is unknown: its row claims nothing.
//   - A read that failed says so in one quiet line, never "no Bots". "No Bots" is said only for a whole answer.
//   - Never on an agent Hoody owns: no helper of a person's Bot works as one of those (the overview says who starts it).
import { useComputerBots, botKeyOf, type Target } from '@core';
import { compareNatural, Disclosure, ItemList, PageLinkTo, Row, RowNote, TextButton, usePageLink, useStrings, type ItemProps } from '@kit';
import { Part as SubSection } from '../place/Place';
import { useMemo } from 'react';
import { links as bots } from '../../bots/links';
import { botMay, type AgentRow, type BotMay } from './logic';
import strings from './strings.en.json';

/** Bots shown at once; the others stand in a fold, so a long list never pushes the agent's settings away. */
const SHOWN = 3;
/** What the per-computer read asks for: an answer this long may have more behind it, so it proves no realm empty. */
const READ_MAX = 100;
const ORDER: Record<BotMay, number> = { yes: 0, no: 1, unknown: 2 };

export function AgentBots({ agent, target, realm }: { agent: AgentRow; target: Target; realm: string }) {
  const t = useStrings(strings);
  const page = usePageLink('bots');
  const read = useComputerBots(target);
  const rows = useMemo(
    () => read.bots
      ?.filter((b) => b.realm === realm)
      .map((b) => ({ ...b, may: botMay(b.allowedAgents, agent.name) }))
      .sort((a, b) => ORDER[a.may] - ORDER[b.may] || compareNatural(a.name, b.name)),
    [read.bots, realm, agent.name],
  );
  // Without a Bots page there is no Bot to speak of and nowhere to go.
  if (!page) return null;
  const none = rows !== undefined && rows.length === 0;
  if (none && (read.bots?.length ?? 0) >= READ_MAX) return null;
  const items = (rows ?? []).map((b): ItemProps => ({
    id: b.id,
    title: b.name,
    leading: 'hoody-bots',
    href: bots.settings(botKeyOf(target.container.id, b.realm, b.id), 'workers'),
    // Said in words under the name; the one a person may want to change is marked too, with where to change it.
    ...(b.may === 'no' ? { status: { tone: 'neutral', label: t('bots.no') }, meta: [t('bots.noHow')] } : { meta: [t(b.may === 'yes' ? 'bots.yes' : 'bots.unknown')] }),
  }));
  const more = items.length - SHOWN;
  // "Ask one of your Bots" only when at least one of them is known to be allowed (or while they are read).
  const canAsk = !read.failed && (rows === undefined || rows.some((b) => b.may === 'yes'));
  return (
    <SubSection
      title={t('bots.title')}
      description={canAsk ? t(agent.isDefault ? 'bots.descDefault' : 'bots.desc', { name: agent.name }) : undefined}
      state={read.failed || rows ? { kind: 'ready' } : { kind: 'loading', rows: 2 }}
    >
      {read.failed ? (
        <Row gap={2} wrap align="center">
          <RowNote>{t('bots.failed')}</RowNote>
          <TextButton onPress={read.retry}>{t('state.retry')}</TextButton>
        </Row>
      ) : none ? (
        <Row gap={2} wrap align="center">
          <RowNote>{t('bots.none')}</RowNote>
          <PageLinkTo page="bots" href={bots.newBot(target.container.id)}>{t('bots.make')}</PageLinkTo>
        </Row>
      ) : (
        <>
          <ItemList label={t('bots.list', { name: agent.name })} items={more > 1 ? items.slice(0, SHOWN) : items} />
          {more > 1 && (
            <Disclosure title={t('bots.more', { count: more })}>
              <ItemList label={t('bots.more', { count: more })} items={items.slice(SHOWN)} />
            </Disclosure>
          )}
        </>
      )}
    </SubSection>
  );
}
