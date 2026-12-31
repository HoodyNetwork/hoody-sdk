// Guide: what do you want to get done? Without a part in the address: the first screen (Start: the question, the aims with
// their steps, the tickets that wait). #lookup: all parts of the reference with a search (Lookup). A part (#connect,
// #skills, a topic's anchor): that part alone (Reference). ?do= is the picked aim, ?door= and ?bdoor= the picked way to connect.
// Nothing here changes data. The terminal keeps the one long page (view.term.tsx).
import { useAskDock, useGo, useLocationHash, usePageShortcuts, useSearchParam, useServerStep, useShortcuts, useStrings, askOn } from '@kit';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useGuideFacts, useGuideTopics } from './data';
import { BOT_DOORS, CONNECT_DOORS, isDoor, type DoorId } from './logic';
import { BuildSection, SkillsSection } from './parts/BuildSections';
import { PARTS, partOf, type PartId } from './parts/parts';
import { Lookup, Reference } from './parts/Reference';
import { BotsSection, ConnectSection, KeysSection, LinksSection, LookSection, RealmsSection, ToolsSection, TopicsSection } from './parts/Sections';
import { Start } from './parts/Start';
import { links } from './links';
import strings from './strings.en.json';

export default function GuidePage() {
  const t = useStrings(strings);
  const go = useGo();
  const dock = useAskDock();
  const facts = useGuideFacts();
  const topics = useGuideTopics();
  const [doorParam] = useSearchParam('door');
  const [botDoorParam] = useSearchParam('bdoor');
  const door: DoorId = isDoor(doorParam) && CONNECT_DOORS.includes(doorParam) ? doorParam : 'ai';
  const botDoor: DoorId = isDoor(botDoorParam) && BOT_DOORS.includes(botDoorParam) ? botDoorParam : 'boturl';

  const parts = useMemo<readonly PartId[]>(() => PARTS.filter((id) => id !== 'topics' || topics.data.length > 0), [topics.data]);
  const hash = useLocationHash();
  // An address with a way to connect and no part (?door=cli, as older links have it) opens that way's part.
  const named = partOf(hash) ?? (hash ? undefined : isDoor(doorParam) ? 'connect' : isDoor(botDoorParam) ? 'bots' : undefined);
  const part = named && parts.includes(named) ? named : undefined;
  const place = part ?? (hash === 'lookup' ? 'lookup' : undefined);

  // The Agent chord as this platform's key list writes it.
  const askKey = useShortcuts().flatMap((g) => g.rows).find((r) => r.keys.length === 1 && /[ +]J$/.test(r.keys[0] ?? ''))?.keys[0] ?? t('ask.shortcut');
  // Without a computer no agent can answer: the Guide then offers what is written here.
  const nobody = useServerStep() !== null;
  const onAsk = askOn() && !nobody ? (text: string) => void dock.open({ text, source: 'guide' }) : undefined;

  const step = useCallback((by: 1 | -1) => {
    const at = part ? parts.indexOf(part) : -1;
    const next = parts[Math.min(Math.max(at + by, 0), parts.length - 1)];
    if (next && next !== part) go(links.section(next), { replace: part !== undefined });
  }, [part, parts, go]);
  usePageShortcuts([
    { key: 'j', label: t('keys.next'), run: () => step(1) },
    { key: 'k', label: t('keys.prev'), run: () => step(-1) },
  ]);

  // Another part begins at its top, with the reading place on its name.
  const before = useRef(place);
  useEffect(() => {
    if (before.current === place) return;
    before.current = place;
    document.querySelector<HTMLElement>('[data-hub-title]')?.focus();
  }, [place]);

  if (place === 'lookup') return <Lookup parts={parts} topics={topics.data} facts={facts} onAsk={onAsk} onAim={(id) => go(links.aim(id))} />;
  if (part === undefined) return <Start facts={facts} onAsk={onAsk} askKey={askKey} />;
  const f = facts.data;
  const body: Record<PartId, () => React.ReactNode> = {
    connect: () => <ConnectSection facts={f} door={door} onDoor={(id) => go(links.door(id), { replace: true })} />,
    skills: () => <SkillsSection />,
    build: () => <BuildSection />,
    links: () => <LinksSection facts={f} error={facts.error} onRetry={() => void facts.refetch()} />,
    bots: () => <BotsSection facts={f} door={botDoor} onDoor={(id) => go(links.botDoor(id), { replace: true })} />,
    tools: () => <ToolsSection facts={f} />,
    realms: () => <RealmsSection facts={f} />,
    topics: () => <TopicsSection topics={topics.data} />,
    keys: () => <KeysSection />,
    look: () => <LookSection />,
  };
  return <Reference onAsk={onAsk}>{body[part]()}</Reference>;
}
