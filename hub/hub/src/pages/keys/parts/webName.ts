import { hostEnv } from "@core";
import type { useStrings } from "@kit";
import { PREFIX, whoOf } from "../share-logic";
import type strings from "../strings.en.json";
import type { Key, Realm } from "../types";
import { realmName } from "./words";

type T = ReturnType<typeof useStrings<typeof strings>>;
type Named = Pick<Key, "name" | "managed" | "realms">;
type Realms = readonly Realm[] | undefined;

/** A key's name in sentences and window titles: on the web as its row shows it, in the terminal as it is stored. */
export function shownName(t: T, k: Named, realms: Realms): string {
  return hostEnv().browserPage === true ? webName(t, k, realms) : k.name || t("unnamed");
}

/** A key's name as the web shows it: a share is named by its person and a key the agent made for itself by what it is
 *  for, not by the alias that carries it. The sign-in key belongs to a browser or a terminal, never to one computer. */
export function webName(t: T, k: Named, realms: Realms): string {
  if (k.managed === "boot") return t(k.name.startsWith("hoody-agent auto term ") ? "agentKey.terminal" : "agentKey.signIn");
  if (k.managed === "realm" && k.realms.length === 1) return t("agentKey.realm", { realm: realmName(realms, k.realms[0] as string) });
  if (!k.name.startsWith(PREFIX)) return k.name || t("unnamed");
  const who = whoOf(k.name);
  return who ? t("share.rowName", { who }) : t("share.rowNoName");
}

/** The stored name behind a name of ours, its long ids cut short as everywhere; undefined where the row shows it already. */
export const storedName = (k: Named): string | undefined =>
  k.name && (k.managed || k.name.startsWith(PREFIX)) ? k.name.replace(/\b[0-9a-f]{24}\b/g, (id) => `${id.slice(0, 4)}…${id.slice(-4)}`) : undefined;
