// A program's first address: its own name (an alias) on a port that runs, else the port's address on this computer.
import type { AliasRow } from '@core';
import { webAddress } from '@kit';
import { aliasHost, programAliases, stateTest, type Row } from '../logic';

export interface FirstAddress {
  url: string;
  port: number;
  /** The name people read; null: only the port's own address, which is never written out. */
  host: string | null;
  /** How many further addresses the program has. */
  more: number;
  /** Something answers there now. */
  up: boolean;
}

export function firstAddress(row: Row, aliases: readonly AliasRow[] | undefined, addressOf: (port: number) => string): FirstAddress | null {
  if (row.scope === 'system') return null;
  const running = row.range ? row.parts.filter((p) => p.state === 'running').map((p) => p.port) : row.port !== null && stateTest(row, 'running') ? [row.port] : [];
  const ports = running.length ? running : row.port !== null ? [row.port] : row.range ? [row.range.start] : [];
  const named = programAliases(row, aliases ?? []);
  const port = ports.find((p) => named.has(p)) ?? ports[0];
  if (port === undefined) return null;
  const alias = named.get(port)?.find((a) => webAddress(a.url) !== '');
  const url = alias ? webAddress(alias.url) : addressOf(port);
  if (!url) return null;
  const all = ports.length + [...named.entries()].filter(([p]) => !ports.includes(p)).length;
  return { url, port, host: alias ? aliasHost(url) : null, more: Math.max(0, all - 1), up: running.includes(port) };
}
