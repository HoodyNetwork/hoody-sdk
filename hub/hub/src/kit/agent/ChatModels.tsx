// ChatModels: the short list of a running chat's settings, the same rows as a new chat's: Hoody Free, Claude, Gemini and ChatGPT, always
// in sight. "More models" adds the whole list, with its search, under them.
//
// Contract:
//   - Only for a chat of Hoody's own agent. Such a chat cannot move to Claude's or Google's own program, so Claude and Gemini connect
//     with a key here (planRows `plans: false`), ChatGPT with its sign-in.
//   - A press on a row that is not connected opens what it needs right under it (RowSetup), on the chat's own computer. Connected, its
//     model is the pick; nothing is sent to the chat before "Use this model" (SessionTab). From that press on nothing is picked
//     (`onConnecting`), so what was picked before cannot be applied by mistake; a pick from the whole list (`listPicks`) ends it.
//   - What was typed or started there stays while the chat works; `onSetup` says that it stands there, so the caller moves nothing.
import { providers, type Target } from '@core';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stack } from '../layouts/Stack';
import { ModelRows } from '../pickers/ModelRows';
import { formRows, type RowConnect } from '../pickers/planRows';
import { RowSetup } from '../pickers/RowSetup';
import { useModelCatalogue } from '../pickers/useModelCatalogue';
import { useStrings } from '../strings';
import type { ThinkLevelLineProps } from './ThinkLevel';
import strings from './ChatModelDrawer.strings.en.json';

/** The providers with a row of their own here (planRows): the whole list under them need not say how to connect these. */
export const ROW_PROVIDERS: readonly string[] = ['anthropic', 'google', 'openai'];

export interface ChatModelsProps {
  /** The chat's computer, and its name. */
  target: Target;
  computer: string;
  /** The chat's realm (the wire value). */
  realm: string;
  /** Accessible name of the rows. */
  label: string;
  /** The model picked here, else the one the chat runs on; '' while it is not known. */
  value: string;
  onPick: (spec: string) => void;
  /** A row that has to be connected first was pressed: what was picked before is no pick any more. */
  onConnecting?: () => void;
  /** What connects a row stands in the list, or no longer. */
  onSetup?: (on: boolean) => void;
  /** How often a model was chosen in the whole list. */
  listPicks?: number;
  /** A provider was connected here: the caller reads its own list again, once. `spec`: its model is the pick now (no `onPick` comes for it);
   *  null: a model chosen meanwhile stays the pick. */
  onConnected: (spec: string | null) => void;
  /** How hard the model in use thinks: a line in its row. */
  think?: ThinkLevelLineProps | null | undefined;
  /** The whole list, drawn under the rows once asked for. */
  all: ReactNode;
  /** Draw it at once (it says why the models could not be read). */
  allOpen?: boolean;
  isDisabled?: boolean;
}

export function ChatModels({ target, computer, realm, label, value: inUse, onPick, onConnecting, onSetup, listPicks = 0, onConnected, think, all, allOpen = false, isDisabled = false }: ChatModelsProps) {
  const t = useStrings(strings);
  const wanted = useMemo(() => (inUse ? [inUse] : []), [inUse]);
  const mc = useModelCatalogue(target, { realm, wanted });
  const [more, setMore] = useState(false);
  /** The row pressed here that is being connected; `locked`: its key is being saved, so the row stays. */
  const [link, setLink] = useState<{ spec: string; connect: RowConnect } | null>(null);
  const [locked, setLocked] = useState(false);
  /** Connected just now, while the models are read: the row needs nothing any more, and what says so stays until it is ready. */
  const [settling, setSettling] = useState<{ spec: string; connect: RowConnect } | null>(null);
  const here = `${target.project.id}|${target.container.id}`;
  useEffect(() => { setMore(false); setLink(null); setSettling(null); setLocked(false); }, [here]);
  // A model chosen in the whole list meanwhile is the newer choice. A key that is being saved is saved, and picks nothing then.
  const newest = useRef(listPicks);
  const linkedAt = useRef(listPicks);
  newest.current = listPicks;
  useEffect(() => { if (!locked) { setLink(null); setSettling(null); } }, [listPicks]); // eslint-disable-line react-hooks/exhaustive-deps -- once per choice
  const value = link?.spec ?? inUse;
  const rows = formRows(mc.evidence, { chosen: value, word: t('any'), free: providers.FREE_NAME, plans: false, saved: link === null });
  const press = (spec: string) => {
    const connect = rows.find((r) => r.spec === spec)?.connect;
    setSettling(null);
    setLink(connect ? { spec, connect } : null);
    linkedAt.current = newest.current;
    if (connect) onConnecting?.();
    else onPick(spec);
  };
  // The chat's own model whose provider is not connected any more: a chosen row takes no press, so what it needs stands there unstarted.
  const held = link === null ? rows.find((r) => r.spec === inUse)?.connect : undefined;
  const setup = link ?? settling ?? (held ? { spec: inUse, connect: held } : null);
  const stands = setup !== null;
  const tell = useRef(onSetup);
  useEffect(() => { tell.current = onSetup; });
  useEffect(() => {
    if (!stands) return;
    tell.current?.(true);
    return () => tell.current?.(false);
  }, [stands]);
  const open = more || allOpen;
  return (
    <Stack gap={3}>
      <ModelRows
        label={label}
        rows={rows}
        loading={!mc.evidence || mc.evidence.catalogue.state === 'loading'}
        value={value}
        onPick={press}
        setupOf={setup?.connect.provider}
        think={setup ? null : think}
        under={setup ? (
          <RowSetup
            key={`${here}|${setup.connect.provider}`}
            connect={setup.connect}
            spec={setup.spec}
            catalogue={mc}
            target={target}
            computer={computer}
            started={link !== null}
            isDisabled={isDisabled}
            onConnected={() => setSettling(setup)}
            onReady={(spec) => {
              const overtaken = link !== null && linkedAt.current !== newest.current;
              // Another model than the one to connect is no pick: the person chooses from the models that work.
              const meant = setup.connect.any || spec === setup.spec;
              setLink(null);
              setSettling(null);
              onConnected(overtaken || !meant ? null : spec);
            }}
            onLock={setLocked}
          />
        ) : undefined}
        onEarly={(name) => { if (name !== null) onConnecting?.(); }}
        pressFor={`${here}|${realm}|${listPicks}`}
        onLook={mc.retry}
        looking={mc.reading}
        isDisabled={isDisabled || locked}
        // The whole list opens under the rows: a key half typed or a sign-in under way there stays.
        {...(open ? {} : { onMore: () => setMore(true) })}
      />
      {open ? all : null}
    </Stack>
  );
}
