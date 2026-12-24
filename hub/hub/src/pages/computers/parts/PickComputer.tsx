// The detail pane of a link from before that two computers match (logic.ts pickByHandle): both, and the person opens the one
// they mean. The rest of the link (its tab, a drawer it asks for) goes along.
import { PickLinked, usePickRow, useSearch } from '@kit';
import { selOf } from '../logic';
import type { Computer, Server } from '../types';
import { serverNameOf } from './serverShown';

export interface PickComputerProps {
  computers: readonly Computer[];
  /** Part of the list could not be read: the match may not be the only one. */
  partial: boolean;
  serverFor: (c: Computer) => Server | undefined;
}

/** Ask which of the computers a link means. */
export function PickComputer({ computers, partial, serverFor }: PickComputerProps) {
  const search = useSearch();
  const row = usePickRow();
  const href = (c: Computer) => `/computers?${new URLSearchParams({ ...search, sel: selOf(c) }).toString()}`;
  return <PickLinked partial={partial} rows={computers.map((c) => row(c, { href: href(c), server: serverNameOf(c, serverFor(c)) }))} />;
}
