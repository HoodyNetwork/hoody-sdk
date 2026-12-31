// The fields of a key, shared by New key and Edit: one column, the name, where it works, its access and its limits. A new
// key keeps the limits folded, with what is set in the fold's line, and so does Edit on the web; in a terminal Edit shows them
// (each region's help stays inside the explanation budget; the picked realms open under their card, the kit's reveal). The drawer
// owns the form, its errors and the send; this owns the helpers of the fields (add a realm by id; Add my IP is
// IpAllowlistField's, shared with Share realm). Edit differs only where the server does: a realm-limited
// key cannot become an all-realms key, and without the catalogue its rights cannot be changed.
import {
  DateField,
  Disclosure,
  Facts,
  PickerPanel,
  PickField,
  RealmHelp,
  matchesSearch,
  RadioGroup,
  RowNote,
  SegmentedControl,
  SettingGroup,
  SettingRow,
  SettingSwitch,
  Stack,
  StatusPill,
  SubSection,
  TextField,
  useStrings,
  Why,
  type FaqItem,
} from "@kit";
import { hostEnv } from "@core";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { fullHelpKey, groups, NO_EFFECT_IN_REALMS, RID } from "../logic";
import strings from "../strings.en.json";
import type { Catalogue, Ends, NewKeyForm, Realm } from "../types";
import { IpAllowlistField } from "./IpAllowlistField";
import { RightsPicker } from "./RightsPicker";
import { composing, groupName, realmName, type K } from "./words";
import { dayUtc } from "./words.pure";

export type SetField = <F extends keyof NewKeyForm>(
  k: F,
  v: NewKeyForm[F] | ((cur: NewKeyForm[F]) => NewKeyForm[F]),
) => void;

export interface KeyFieldsProps {
  form: NewKeyForm;
  set: SetField;
  errors: Record<string, string>;
  cat: Catalogue | null;
  realms: readonly Realm[] | undefined;
  /** 'all' or the realm the shell shows (New key: a key made in a realm is made for it). */
  realm: string;
  sending: boolean;
  /** Edit: whether the key is limited to realms (All realms is then off). */
  edit?: { limited: boolean };
  /** The page's answers the realms and access Whys end with (pageFaq byId); the drawers pass them, a bare render draws no Why. */
  realmsFaq?: FaqItem | undefined;
  rightsFaq?: FaqItem | undefined;
}

export function KeyFields({
  form,
  set: setRaw,
  errors,
  cat,
  realms,
  realm,
  sending,
  edit,
  realmsFaq,
  rightsFaq,
}: KeyFieldsProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const bound = !edit && RID.test(realm);
  const [extra, setExtra] = useState<string[]>([]);
  // The id typed lives on the form (realmDraft): Save waits while it is neither added nor cleared.
  const addText = form.realmDraft ?? "";
  const [addError, setAddError] = useState("");
  const [byId, setById] = useState(false);
  // Save has started: nothing changes the form until it is answered (the body sent is already taken), neither a
  // field nor a helper (Add my IP keeps its own generation: IpAllowlistField).
  const sendingRef = useRef(sending);
  sendingRef.current = sending;
  const set: SetField = (k, v) => {
    if (!sendingRef.current) setRaw(k, v);
  };
  const err = (field: string): string | undefined =>
    errors[field] ? t(`e.${field}.${errors[field]}` as K) : undefined;

  const addRealm = () => {
    if (sendingRef.current) return;
    const v = addText.trim().toLowerCase();
    if (!RID.test(v)) {
      setAddError(t("nk.addBad"));
      return;
    }
    setAddError("");
    set("realmDraft", "");
    tick(v);
  };
  const tick = (v: string) => {
    if (RID.test(v)) setExtra((x) => (x.includes(v) || pickable.includes(v) ? x : [...x, v]));
    set("picked", (cur) => (cur.includes(v) ? cur : [...cur, v]));
  };

  const pickable = [...new Set([...(realms ?? []).map((r) => r.id), ...extra])];
  // Show realm names cleanly (raw ids stay searchable via id/keywords, never printed under every checkbox).
  const items = [...new Set([...pickable, ...form.picked])].map((id) => ({
    id,
    label: realmName(realms, id),
    keywords: [realmName(undefined, id)],
  }));
  // Enter in the realm search (a filter): the one realm it shows is ticked; several or none shown, nothing is. It
  // never sends; Ctrl/Cmd+Enter still sends, an input method's Enter is its own. An id not listed is added only in
  // "Add a realm by its id", whose text left pending blocks Save. On rows the kit's keys stay: Space
  // ticks, Enter never sends.
  const searchEnter = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" || e.metaKey || e.ctrlKey || composing(e)) return;
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== "search") return;
    // No browser form submit; the drawer's own Enter leaves search boxes (enterSubmits).
    e.preventDefault();
    if (sendingRef.current) return;
    const q = el.value.trim();
    if (!q) return;
    const shown = items.filter((i) => matchesSearch([i.label, ...i.keywords, i.id], q));
    if (shown.length === 1) tick(shown[0]!.id);
  };

  // Pick realms: the realms to tick and the add-by-id row, revealed under the picked card (the kit's paired reveal).
  const pickFields = (
    <>
      {pickable.length === 0 && form.picked.length === 0 ? (
        <RowNote>{t("nk.noRealms")}</RowNote>
      ) : (
        <div role="presentation" onKeyDown={searchEnter}>
          <PickField label={t("nk.pickList")} help={<RealmHelp about="key" />}>
            {({ label }) => (
              <PickerPanel
                label={label}
                searchLabel={t("nk.findRealm")}
                mode="multi"
                // The account's realms, then ids added by hand or already on the key (shown even when not listed).
                items={items}
                value={form.picked}
                onChange={(ids) => set("picked", ids)}
                isDisabled={sending}
              />
            )}
          </PickField>
        </div>
      )}
      {/* A realm not in the list is rare: its id has a fold of its own, open while something is typed in it. */}
      <Disclosure title={t("nk.add")} isExpanded={byId || addText !== "" || !!err("realmDraft")} onExpandedChange={setById}>
      <TextField
        label={t("nk.add")}
        placeholder={t("nk.addPh")}
        value={addText}
        onChange={(v) => {
          setAddError("");
          set("realmDraft", v);
        }}
        // Enter here adds the realm typed (the drawer's own Enter would send without it); Ctrl/Cmd+Enter still sends,
        // and an input method's Enter is its own (enterSubmits leaves it too). Enter in the empty field adds nothing
        // and says nothing (no bad-id error for an id never typed); it still does not send. On the field itself,
        // not on a wrapper: the terminal's fields hand no key to a wrapper, and there a prevented Enter is what
        // keeps the field from sending the form. Every other key goes on to the drawer (React Aria stops a key
        // unless told to continue).
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.metaKey || e.ctrlKey || composing(e)) {
            e.continuePropagation();
            return;
          }
          e.preventDefault();
          if (!addText.trim()) return;
          addRealm();
        }}
        errorMessage={addError || err("realmDraft")}
        mono
        maxLength={24}
        // The kit's field action: Add sits after the box (under it on a narrow drawer); Enter in the field never presses it.
        // Off, with its reason, while the key is being sent.
        action={{ id: "add-realm", label: t("nk.addGo"), onPress: addRealm, ...(sending ? { disabledReason: t("nk.addWait") } : {}) }}
      />
      </Disclosure>
    </>
  );

  // The limits of a new key: folded, its line says what is set. A field in it that stops the key opens it.
  const [limitsOpen, setLimitsOpen] = useState(false);
  const limitsStop = !!(err("date") || err("ips") || err("delegate"));
  const limitsSet = [
    { never: t("sh.endsNever"), "90d": t("nk.ends90"), "1y": t("nk.ends1y"), date: dayUtc(form.date) || form.date || t("nk.endsDate") }[form.ends],
    form.ips.trim(),
    form.delegate ? t("nk.delegate") : "",
  ].filter(Boolean).join(" · ");
  // Edit on the web folds the realms and the rights the same way, so the window opens as short as New key does.
  const [realmsOpen, setRealmsOpen] = useState(false);
  const realmsShown = realmsOpen || !!err("realms") || !!err("realmDraft") || form.picked.length === 0;
  const [rightsOpen, setRightsOpen] = useState(false);
  const rightsShown = rightsOpen || !!err("rights");
  const rightsSet = !cat ? "" : [
    t("nk.rightsCount", { count: form.rights.length, of: cat.rights.length }),
    groups(cat.rights).filter((g) => g.paths.some((p) => form.rights.includes(p))).map((g) => groupName(t, g.key)).join(", "),
  ].filter(Boolean).join(" · ");
  const limitFields = (
    <>
        <SegmentedControl<Ends>
          label={t("nk.ends")}
          showLabel
          fullWidth
          value={form.ends}
          onChange={(v) => set("ends", v)}
          isDisabled={sending}
          items={[
            { id: "never", label: t("nk.endsNever") },
            { id: "90d", label: t("nk.ends90") },
            { id: "1y", label: t("nk.ends1y") },
            { id: "date", label: t("nk.endsDate") },
          ]}
        />
        {form.ends === "date" && (
          <DateField
            label={t("nk.endsOn")}
            value={form.date}
            onChange={(v) => set("date", v)}
            description={t("nk.endsUtc")}
            errorMessage={err("date")}
          />
        )}
        <IpAllowlistField
          label={t("nk.ips")}
          description={t("nk.ipsH")}
          value={form.ips}
          onChange={(next) => set("ips", next)}
          errorMessage={err("ips")}
          isDisabled={sending}
        />
        <SettingGroup>
          <SettingSwitch
            label={t("nk.delegate")}
            help={err("delegate") ?? t("nk.delegateH")}
            isSelected={form.delegate}
            onChange={(v) => set("delegate", v)}
            isDisabled={sending || !cat?.full}
          />
        </SettingGroup>
    </>
  );

  const nameField = (
    <TextField
      // eslint-disable-next-line jsx-a11y/no-autofocus -- the first field of a drawer takes focus
      autoFocus
      label={t("nk.name")}
      description={t("nk.nameH")}
      value={form.name}
      onChange={(v) => set("name", v)}
      errorMessage={
        errors.name === "dup"
          ? t("out.err.DUPLICATE_ALIAS")
          : err("name")
      }
      isDisabled={sending}
      maxLength={254}
    />
  );

  // What the key may do, the main choice: before its limits.
  // A key limited to realms can spend from the wallet, but the API refuses it the account's balance, transactions, invoices
  // and saved billing details, whatever is ticked: Full says so, and no card offers the billing details.
  const fullHelp = fullHelpKey(cat);
  const limited = form.worksIn !== "all";
  const hidden = fullHelp === "nk.fullBilling" && !limited ? ` ${t("nk.fullHidden")}` : "";
  const cards = web;
  const noList = !cat || !cat.full ? t(edit ? "ed.noCatalogue" : "nk.noCatalogue") : "";
  const fullSays = `${t(fullHelp === "nk.fullBilling" && limited ? "nk.fullRealm" : fullHelp)}${cat && cat.full ? "" : hidden}`;
  // One short question after the other, each under its own label. In a terminal Edit is a longer form with titled parts.
  const titled = !!edit && !web;
  const part = (title: string, content: ReactNode) => (titled ?<SubSection title={title}>{content}</SubSection> : <Stack gap={3}>{content}</Stack>);
  const rightsPicker = form.access === "choose" && cat && cat.full ? (
    <RightsPicker
      cat={cat}
      ticked={form.rights}
      onChange={(r) => set("rights", r)}
      error={err("rights")}
      folded={!!edit && web}
      note={(p) => ((bound || form.worksIn === "pick") && NO_EFFECT_IN_REALMS.has(p) ? t("nk.noEffect") : undefined)}
    />
  ) : null;
  const rightsWhy = rightsFaq && form.access === "choose" ? (
    <Why question={t("nk.rightsMore")} faq={{ item: rightsFaq, label: rightsFaq.q }}>
      {t("nk.rightsWhy")}
    </Why>
  ) : null;
  const accessPart = part(t("nk.accessTitle"), (
    <>
      <RadioGroup
        variant="cards"
        columns={2}
        value={form.access}
        onChange={(v) => {
          set("access", v);
          // Whoever picks Choose rights now wants to choose them.
          if (v === "choose") setRightsOpen(true);
        }}
        // Edit without the catalogue: what the key holds cannot be shown, so it cannot be changed either.
        isDisabled={sending || (!!edit && (!cat || !cat.full))}
        // On the web each card says what it gives. In a terminal one sentence for the pair: what the picked card gives. With no
        // list of rights there is no Choose card, so it says that too.
        description={
          cards
            ? noList || undefined
            : form.access === "choose" && cat && cat.full
              ? `${t("nk.chooseH")}${hidden}`
              : [noList, fullSays].filter(Boolean).join(" ")
        }
        {...(titled ? { "aria-label": t("nk.accessTitle") } : { label: t("nk.accessTitle") })}
        options={[
          {
            value: "full",
            label: t("access.full"),
            picture: "key" as const,
            ...(cards ? { description: fullSays } : {}),
          },
          ...(cat && cat.full
            ? [
                {
                  value: "choose" as const,
                  label: t("nk.choose"),
                  picture: "list" as const,
                  ...(cards ? { description: `${t("nk.chooseH")}${form.access === "choose" ? hidden : ""}` } : {}),
                },
              ]
            : []),
        ]}
      />
      {edit && web && rightsPicker ? (
        <Disclosure title={t("insp.rights")} {...(rightsShown ? {} : { description: rightsSet })} isExpanded={rightsShown} onExpandedChange={setRightsOpen}>
          <Stack gap={3}>{rightsPicker}{rightsWhy}</Stack>
        </Disclosure>
      ) : (
        <>{rightsPicker}{rightsWhy}</>
      )}
    </>
  ));

  return (
    <>
      {/* On the web the drawer's title already names the key: its one field stands first, without a part title of its own. */}
      {web ? nameField : <SubSection title={t("nk.basics")}>{nameField}</SubSection>}
      {part(t("nk.realmsTitle"), (<>
        {bound && !err("realms") ? (
          <>
            <Facts layout="spec" columns={1} label={t("nk.realmsTitle")} items={[{ label: t("nk.works"), value: t("nk.only", { realm: realmName(realms, realm) }) }]} />
            <RowNote>{t("nk.onlyH")}</RowNote>
          </>
        ) : bound ? (
          <SettingRow
            fact
            label={t("nk.works")}
            help={t("nk.onlyH")}
            outcome="not_sent"
            detail={err("realms")}
          >
            {t("nk.only", { realm: realmName(realms, realm) })}
          </SettingRow>
        ) : web && edit?.limited && form.worksIn === "pick" ? (
          // Only one of the two ways is left for this key: its realms are shown, with the reason, not a choice of one.
          // Folded like the key's other parts: its line says what is set.
          <Disclosure title={t("nk.works")} {...(realmsShown ? {} : { description: form.picked.map((id) => realmName(realms, id)).join(", ") })} isExpanded={realmsShown} onExpandedChange={setRealmsOpen}>
            <Stack gap={3}>
              {pickFields}
              {err("realms") ? <div role="alert">{/* reason: field error under the list */}<StatusPill tone="danger">{err("realms")}</StatusPill></div> : null}
              <RowNote>{t("ed.allLimited")}</RowNote>
            </Stack>
          </Disclosure>
        ) : (
        <RadioGroup
          variant="cards"
          columns={2}
          revealAfterRow
          label={t("nk.works")}
          value={form.worksIn}
          onChange={(v) => set("worksIn", v)}
          isDisabled={sending}
          errorMessage={err("realms")}
          options={[
                  {
                    value: "all",
                    label: t("nk.all"),
                    picture: "map",
                    // The server refuses an empty realm list for a realm-limited key (it would mean every realm).
                    description: edit?.limited ? t("ed.allLimited") : t("nk.allH"),
                    isDisabled: !!edit?.limited,
                  },
                  {
                    value: "pick",
                    label: t("nk.pick"),
                    picture: "list",
                    description: t("nk.pickH"),
                    reveal: pickFields,
                  },
                ]}
        />
        )}
        {realmsFaq && !bound && form.worksIn === "pick" && !(web && edit?.limited) && (
          <Why question={t("nk.realmsMore")} faq={{ item: realmsFaq, label: realmsFaq.q }}>
            {t("nk.realmsWhy")}
          </Why>
        )}
      </>))}
      {accessPart}
      {titled ? <SubSection title={t("nk.limitsTitle")}>{limitFields}</SubSection> : (
        <Disclosure title={t("nk.limitsTitle")} {...(limitsOpen || limitsStop ? {} : { description: limitsSet })} isExpanded={limitsOpen || limitsStop} onExpandedChange={setLimitsOpen}>
          {limitFields}
        </Disclosure>
      )}
    </>
  );
}
