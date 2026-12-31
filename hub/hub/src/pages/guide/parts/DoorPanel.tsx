// A set of "doors" (ways in): their list on the left, each with its icon (one select on a phone), the selected
// door's commands as one block of captioned steps on the right. Arrow keys, Home and End move
// between doors (DoorList). Commands come from the verbatim door table with facts filled in; a fact that is
// not known yet shows as a placeholder inside the real command.
import { CodeBlock, CodeLine, Link, PageLinkTo, Row, RowNote, Select, Stack, currentPlatformHosts, useStrings, type CodeBlockProps, type CodeLine as CodeBlockLine, type IconName } from '@kit';
import { links as keys } from '../../keys/links';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import strings from '../strings.en.json';
import { docsUrl, doorById, maskAddress, resolveDoor, type DoorId, type GuideFacts, type ResolvedLine } from '../logic';
import { DoorList } from './DoorList';
import s from './guide.module.css';

interface Props {
  doors: readonly DoorId[];
  selected: DoorId;
  onSelect: (id: DoorId) => void;
  facts: GuideFacts | undefined;
  label: string;
}

export function DoorPanel({ doors, selected, onSelect, facts, label }: Props) {
  const t = useStrings(strings);
  const door = doorById(selected);

  const c = facts?.computer;
  const ids = c ? [c.id, c.project] : [];
  const resolved = resolveDoor(door, facts);
  const commands = resolved.filter((l) => l.kind === 'command');
  const needs = new Set(commands.flatMap((l) => l.needs));
  // The screen shows the real command (the host, the ids), with long ids shortened in the middle; Copy gives it whole
  // (kit CodeLine.copy). It never swaps in the computer's name, which would read complete but fail if typed.
  const lines: CodeBlockLine[] = commands.map((l) => ({
    caption: l.cap ? t(`cap.${l.cap}`) : undefined,
    code: l.parts.map((p) => (typeof p === 'string' ? maskAddress(p, ids) : { placeholder: t(`ph.${p.placeholder}`) })),
    copy: l.text || undefined,
    lang: l.lang,
  }));
  // One whole line needs no head: its title would only say the picked way again.
  const headed = lines.length > 1 || needs.size > 0;
  const noSsh = selected === 'ssh' && Boolean(c) && !commands.some((l) => l.cap === 'sshComputer');
  const hasPath = resolved.some((l) => l.kind === 'path');
  const docs = door.docs && facts ? docsUrl(facts.docsBase, door.docs.path) : '';
  // The installer or SDK host of the platform the Hub runs on (hoody.com while there are no facts yet).
  const host = door.host ? (facts?.hosts ?? currentPlatformHosts())[door.host] : '';

  const hasFooter = Boolean(door.host || (docs && door.docs) || door.key || needs.size > 0);
  const footer = !hasFooter ? undefined : (
    <Row gap={4} wrap>
      {door.host && <Link href={`https://${host}`} variant="nav">{host}</Link>}
      {docs && door.docs && <Link href={docs} variant="nav">{t(door.docs.label)}</Link>}
      {door.key && <PageLinkTo href={keys.list}>{t('link.keys')}</PageLinkTo>}
      {needs.has('computer') && <PageLinkTo href={computers.list}>{t('door.pickComputer')}</PageLinkTo>}
      {needs.has('bot') && <PageLinkTo href={bots.list}>{t('door.pickBot')}</PageLinkTo>}
    </Row>
  );

  return (
    <div className={s.doors}>
      <div className={s.doorSelect}>
        <Select
          label={t('door.select')}
          options={doors.map((id) => ({ value: id, label: t(`door.${id}`), icon: DOOR_ICON[id] }))}
          value={selected}
          onChange={onSelect}
        />
      </div>
      <div className={s.doorList}>
        <DoorList label={label} items={doors.map((id) => ({ id, label: t(`door.${id}`), icon: DOOR_ICON[id] }))} value={selected} onChange={onSelect} />
      </div>
      <div className={s.panel} role="region" aria-label={t(`door.${selected}`)}>
        <Stack gap={3}>
          {noteKey(selected) && <RowNote>{t(noteKey(selected) as 'door.ai.note')}</RowNote>}
          {lines.length > 0 && (
            <CodeBlock // reason: the AI, MCP, bot and browser doors show addresses and prompts; http and models hold addresses, their commands name their own lang
              label={headed ? t(`door.${selected}`) : undefined} lines={lines} lang={LANG[selected]} placeholderReason={t(needs.has('computer') ? 'door.reasonComputer' : 'door.reasonBot')} footer={footer} />
          )}
          {noSsh && <RowNote>{t('door.ssh.noAddress')}</RowNote>}
          {hasPath && <CodeLine pageWords>{t('door.chat.path')}</CodeLine>}
        </Stack>
      </div>
    </div>
  );
}

/** Some lines of one door as a block of their own: a step of an aim (aims.tsx). */
export function DoorLines({ door, label, lines, facts }: { door: DoorId; label: string; lines: readonly ResolvedLine[]; facts: GuideFacts | undefined }) {
  const t = useStrings(strings);
  const c = facts?.computer;
  const ids = c ? [c.id, c.project] : [];
  const needs = new Set(lines.flatMap((l) => l.needs));
  if (lines.length === 0) return null;
  return (
    <CodeBlock // reason: the door names its language, as in the panel above
      label={needs.size > 0 ? label : undefined}
      lines={lines.map((l) => ({
        code: l.parts.map((p) => (typeof p === 'string' ? maskAddress(p, ids) : { placeholder: t(`ph.${p.placeholder}`) })),
        copy: l.text || undefined,
        lang: l.lang,
      }))}
      lang={LANG[door]}
      placeholderReason={t(needs.has('computer') ? 'door.reasonComputer' : 'door.reasonBot')}
    />
  );
}

const DOOR_ICON:Readonly<Record<DoorId, IconName>> = {
  ai: 'message', coding: 'scripts', cli: 'terminal', sdk: 'file-code', http: 'server', ssh: 'key', browser: 'browser',
  boturl: 'link', models: 'apps', mcp: 'sliders', chat: 'message',
};

/** Colour by door. A line of another language names its own (logic.ts DOORS): the SDK door's npm line, the commands in
 * the http and models doors. Addresses and prompts have no language, so they stay plain. */
const LANG: Record<DoorId, CodeBlockProps['lang']> = {
  coding: 'shell', cli: 'shell', ssh: 'shell',
  sdk: 'ts',
  ai: 'plain', http: 'plain', mcp: 'plain', models: 'plain', boturl: 'plain', chat: 'plain', browser: 'plain',
};

const NOTES: Partial<Record<DoorId, string>> = {
  ai: 'door.ai.note',
  coding: 'door.coding.note',
  sdk: 'door.sdk.note',
  http: 'door.http.note',
  mcp: 'door.mcp.note',
  models: 'door.models.note',
  chat: 'door.chat.note',
  ssh: 'door.ssh.note',
};

function noteKey(id: DoorId): string | undefined {
  return NOTES[id];
}
