// The question "which realm?" with its answers beside it: one press on a realm's name shows that realm, by the shell's own switch
// (its checks apply). Every place that needs one realm asks it this way, never only "from the menu at the top".
import { computersPageOf, containersRoute, defineQuery, useCurrentComputer, useRealms } from '@core';
import { Button, EmptyState, Row, RowNote, Stack, useShellData, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { useSwitchHere } from '../shell/way/way';
import strings from './PickRealm.strings.en.json';

export interface PickRealm {
  /** The sentence that goes with the buttons, in place of one that only names the menu at the top. */
  readonly body: string;
  /** The same before a sign-in of the agent. */
  readonly signIn: string;
  /** The realms, one button each. */
  readonly way: ReactNode;
  /** The same with one more choice under them (Global): of their size, and quieter. */
  readonly wayOr: (other: { readonly label: string; readonly onPress: () => void }) => ReactNode;
}

/** The question in a card or a window. `body`: the page's own words where nothing can be pressed. */
export function ChooseRealm({ title, body }: { title: string; body: string }) {
  const pick = usePickRealm();
  return <EmptyState icon="realm" size="sm" title={title} body={pick?.body ?? body} action={pick?.way} />;
}

/** A second box of a page whose first box asks already: one quiet line, so the page asks once. `body`: as in ChooseRealm. */
export function RealmAbove({ body }: { body: string }) {
  const t = useStrings(strings);
  return <RowNote>{usePickRealm() ? t('above') : body}</RowNote>;
}

/** The request and cache entry of core's computersPage (as pages/ai/aiRealm.ts reads it), so nothing of its own is sent; one that
 *  failed is not sent again by what this draws. */
const listHere = defineQuery(containersRoute, { input: () => ({ query: { page: 1, limit: 100 } }), select: computersPageOf, staleTime: 30_000, readBack: 'own', keepFailed: true });

/** The realms a computer is in, by the list under All realms; null while that does not tell. Under one realm nothing is read. */
function useRealmsOf(computer: string | null): readonly unknown[] | null {
  const all = useRealms().selected === 'all';
  const list = listHere.use(undefined, { enabled: all && computer !== null });
  if (!all || computer === null || list.isError) return null;
  const row = (list.data?.rows as readonly { id?: unknown; realm_ids?: unknown }[] | undefined)?.find((r) => r.id === computer);
  return Array.isArray(row?.realm_ids) && row.realm_ids.length > 0 ? row.realm_ids : null;
}

/** For what stands in a realm that is not shown: one press shows all realms. Null where they are shown already, and where this sign-in
 *  is held to one realm. */
export function useShowAllRealms(): { readonly label: string; readonly press: () => void } | null {
  const t = useStrings(strings);
  const setRealm = useShellData().setRealm;
  const switching = useSwitchHere();
  const { selected, pinned } = useRealms();
  if (!setRealm || selected === 'all' || pinned !== null) return null;
  return { label: t('all'), press: () => switching(() => setRealm('all')) };
}

/** Null where there is nothing to press: this sign-in is held to one realm, or the realms are not known. Then the page's own words
 *  stand. Offered are the realms that `computer` (the one shown, unless named) is in, as far as its record says so: another one would
 *  leave the computer. */
export function usePickRealm(computer?: string): PickRealm | null {
  const t = useStrings(strings);
  const setRealm = useShellData().setRealm;
  // A jump of its own, as the menu at the top makes it: Back leads to All realms again.
  const switching = useSwitchHere();
  const rows = useRealms().rows;
  const shown = useCurrentComputer()?.container.id ?? null;
  const mine = useRealmsOf(computer ?? shown);
  const offered = (rows ?? []).filter((r) => mine === null || mine.includes(r.id));
  if (!setRealm || offered.length === 0) return null;
  const way = (
    <div role="group" aria-label={t('pick')}>
      <Row gap={2} wrap>
        {offered.map((r) => (
          <Button key={r.id} variant="secondary" size="sm" icon="realm" literal onPress={() => switching(() => setRealm(r.id))}>
            {'text' in r.name ? r.name.text : r.id.slice(0, 8)}
          </Button>
        ))}
      </Row>
    </div>
  );
  return {
    body: t('body'),
    signIn: t('signIn'),
    way,
    wayOr: ({ label, onPress }) => <Stack gap={2} align="center">{way}<Button size="sm" variant="ghost" literal onPress={onPress}>{label}</Button></Stack>,
  };
}
