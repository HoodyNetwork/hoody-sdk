// What New key and Edit key send, as the form's closing summary: read from the body the press sends (draftBody,
// editDraft), never from the fields, so the summary and the request cannot disagree. A group that still stops the
// press says what stops it (its e.* words), never a value the press would not send. New key lists the whole key; Edit
// lists only the groups it changes, and names the rights it adds and removes.
import { Facts, FormSection, type useStrings } from "@kit";
import type { ReactNode } from "react";
import { bodyLeaves, bodyRights, leafOf, NO_EFFECT, type Body, type EditGroup } from "../logic";
import type strings from "../strings.en.json";
import type { Catalogue, Ends, NewKeyForm, Realm } from "../types";
import { PlateRoom } from "./PlateRoom";
import { dayUtc, realmName, rightName, type K } from "./words";

type T = ReturnType<typeof useStrings<typeof strings>>;

export type KeyFactId = "name" | "works" | "access" | "adds" | "removes" | "ends" | "ips" | "also";
export interface KeyFact {
  id: KeyFactId;
  label: string;
  value: string;
}

/** The group of the form each fact belongs to (Edit lists only the groups it changes). */
const GROUP: Record<KeyFactId, EditGroup> = {
  name: "name",
  works: "realms",
  access: "access",
  adds: "access",
  removes: "access",
  ends: "ends",
  ips: "ips",
  also: "access",
};

/**
 * The facts of a body. `errors`: what still stops the press (draftBody, editDraft); a fact whose field has one says
 * that instead of a value. `ends` is the form's choice: 90 days and 1 year are counted from the press, so they read as
 * that choice, and a date reads as the day the body carries. `only`: the groups to list (Edit's changes). `before`:
 * the key as Edit opened it, so Also says when making keys changes. `held`: the rights the key holds as stored
 * (heldLeaves, catalogue or not), what Access's added and removed are counted from.
 */
export function keyFacts(
  t: T,
  body: Body,
  o: {
    cat: Catalogue | null;
    realms: readonly Realm[] | undefined;
    ends: Ends;
    errors?: Readonly<Record<string, string>>;
    only?: readonly EditGroup[];
    before?: NewKeyForm;
    held?: readonly string[];
  },
): KeyFact[] {
  const errors = o.errors ?? {};
  const stop = (...fields: string[]): string | undefined => {
    const f = fields.find((x) => errors[x]);
    return f ? t(`e.${f}.${errors[f]}` as K) : undefined;
  };
  const out: KeyFact[] = [];
  const push = (id: KeyFactId, label: string, value: string) => out.push({ id, label, value });

  // An empty name in New key is the footer's reason (it names it first): no row. A name the press refuses says why.
  const nameStop = stop("name");
  const name = body.alias?.trim();
  if (nameStop && (name || o.before)) push("name", t("nk.name"), nameStop);
  else if (!nameStop && name) push("name", t("nk.name"), name);

  // A realm id typed and not added stops the press: the row says so (e.realmDraft), never the realms it would send.
  const worksStop = stop("realms", "realmDraft");
  if (worksStop) push("works", t("col.works"), worksStop);
  // A limited scope always reads as limited ("Only …"), whatever its realms are named.
  else if (body.realm_ids?.length)
    push("works", t("col.works"), t("nk.only", { realm: body.realm_ids.map((id) => realmName(o.realms, id)).join(", ") }));
  else if (body.allow_no_realm === true) push("works", t("col.works"), t("nk.all"));

  const accessStop = stop("rights");
  if (accessStop) push("access", t("insp.access"), accessStop);
  else if (o.cat && (body.permission_template !== undefined || body.permissions !== undefined)) {
    const r = bodyRights(body, o.cat);
    push("access", t("insp.access"), r.full ? (r.beyond ? t("access.fullPlus", { count: r.beyond }) : t("access.full")) : t("access.some", { n: r.rights.length, of: o.cat.rights.length }));
    if (o.before) {
      // Counted from the key as stored, never from the boxes: a right the list cannot show is still the key's.
      const was = o.held ?? o.cat.rights.filter((x) => o.before!.rights.includes(x));
      const now = body.permissions !== undefined ? bodyLeaves(body) : r.rights;
      // A right that opens nothing is no change to name: a switch to Full sends it along with the rest of Full's tree.
      const adds = now.filter((x) => !was.includes(x) && !NO_EFFECT.has(x));
      const removes = was.filter((x) => !now.includes(x) && !NO_EFFECT.has(x));
      if (adds.length) push("adds", t("ed.adds"), adds.map((x) => rightName(t, x)).join(", "));
      if (removes.length) push("removes", t("ed.removes"), removes.map((x) => rightName(t, x)).join(", "));
    }
  } else if (body.permission_template !== undefined) push("access", t("insp.access"), t("access.full"));

  const endsStop = stop("date");
  if (endsStop) push("ends", t("insp.ends"), endsStop);
  else if (o.ends === "never" && (body.expires_at === undefined || body.expires_at === null)) push("ends", t("insp.ends"), t("nk.endsNever"));
  else if (o.ends === "90d" && body.expires_at) push("ends", t("insp.ends"), t("nk.ends90"));
  else if (o.ends === "1y" && body.expires_at) push("ends", t("insp.ends"), t("nk.ends1y"));
  else if (o.ends === "date" && body.expires_at) push("ends", t("insp.ends"), t("endsUtc", { date: dayUtc(body.expires_at) }));

  // "*" is Edit's anywhere (an emptied list); a list that stops the press says why, never anywhere or a part of it.
  const ipsStop = stop("ips");
  const ips = body.ip_whitelist?.filter((x) => x !== "*") ?? [];
  push("ips", t("insp.ips"), ipsStop ?? (ips.length ? ips.join(", ") : t("insp.ipsAny")));

  const delegateStop = stop("delegate");
  const makes = leafOf(body.permissions, "resources.create_tokens");
  if (delegateStop) push("also", t("insp.flags"), delegateStop);
  else if (o.before) {
    // Edit: only a change of making keys, in either direction, and only when the rights are sent.
    if (!accessStop && body.permissions !== undefined && makes !== o.before.delegate)
      push("also", t("insp.flags"), makes ? t("insp.canMake") : t("ed.noMake"));
  } else if (makes) push("also", t("insp.flags"), t("insp.canMake"));

  return o.only ? out.filter((f) => o.only!.includes(GROUP[f.id])) : out;
}

/** The form's closing summary, docked on the footer of the drawer. */
export function KeySummary({ title, facts, description }: { title: string; facts: readonly KeyFact[]; description?: ReactNode }) {
  return (
    <FormSection kind="summary" docked title={title} description={description}>
      <PlateRoom />
      {facts.length > 0 && <Facts featured={0} layout="spec" label={title} items={facts.map((f) => ({ label: f.label, value: f.value }))} />}
    </FormSection>
  );
}
