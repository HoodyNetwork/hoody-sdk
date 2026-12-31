// The rights list of "Choose rights": frameless collapsible group rows (group checkbox + name + count + chevron)
// expanding to a one-column list of rights. "Start from" sits above as a plain Select that ticks a preset's boxes.
// A share uses the same list with its own product areas, locked base, consequence notes and prerequisite toggles.
import { Button, Checkbox, Row, RowNote, Select, Stack, StatusPill, useStrings } from "@kit";
import { type ReactNode, useId, useState } from "react";
import { groupState, groups, toggleGroup } from "../logic";
import strings from "../strings.en.json";
import type { Catalogue } from "../types";
import { groupName, rightName, tmplName } from "./words";
import s from "./keys.module.css";

export interface RightsArea {
  key: string;
  label: string;
  paths: readonly string[];
}

export interface RightsPickerProps {
  cat: Catalogue;
  ticked: readonly string[];
  onChange: (next: string[]) => void;
  error?: string;
  /** Groups in this order instead of the first path segment (a share's product areas). */
  areas?: readonly RightsArea[];
  /** Rights shown ticked and disabled with this hint (a share's base); they are never in `ticked`. */
  locked?: { paths: readonly string[]; hint: string };
  /** A note alongside this right, also used on the share's Review. */
  consequence?: (path: string) => ReactNode;
  /** One line under a right, such as what it also turns on. */
  note?: (path: string) => string | undefined;
  /** The ticks after one right is ticked or unticked (default: only that right changes). */
  toggle?: (ticked: readonly string[], path: string, on: boolean) => string[];
  /** Replaces the count line. */
  count?: string;
  /** A line beside a group's name ("2 of 5 · 1 can't be undone"), so a folded group never hides a risk. */
  groupNote?: (paths: readonly string[]) => string;
  /** Kept for caller compatibility; groups always render as collapsible rows. */
  collapsible?: boolean;
  /** Every group starts closed, also one that holds ticked rights: its row says how many (Edit key on the web). */
  folded?: boolean;
  /** The words of a right (default: the API-key words). */
  name?: (path: string) => string;
  isDisabled?: boolean;
}

export function RightsPicker({
  cat,
  ticked,
  onChange,
  error,
  areas,
  locked,
  consequence,
  note,
  toggle,
  count,
  groupNote,
  collapsible,
  folded,
  name,
  isDisabled,
}: RightsPickerProps) {
  const t = useStrings(strings);
  const baseId = useId();
  const gs = areas ?? groups(cat.rights).map((g) => ({ key: g.key, label: groupName(t, g.key), paths: g.paths }));
  const isLocked = (p: string) => !!locked?.paths.includes(p);
  const words = name ?? ((p: string) => rightName(t, p));
  const flip = (list: readonly string[], p: string, on: boolean): string[] =>
    toggle ? toggle(list, p, on) : on ? [...list, p] : list.filter((x) => x !== p);
  const options = cat.templates.map((x) => ({
    value: x.name,
    label: tmplName(t, x.name),
    description: t("nk.fromCount", { count: x.rights.length }),
  }));
  const [picks, setPicks] = useState(0);
  // API keys (no `areas`) start collapsed except groups holding ticked rights; ShareDrawer (`areas`) starts open on desktop (`!collapsible`) and collapsed on narrow.
  const heldKeys = gs.filter((g) => g.paths.some((p) => ticked.includes(p))).map((g) => g.key);
  const [open, setOpen] = useState<readonly string[]>(() =>
    folded ? [] : areas && !collapsible ? gs.map((g) => g.key) : heldKeys,
  );
  const [wasHeld, setWasHeld] = useState<readonly string[]>(heldKeys);
  if (heldKeys.join(",") !== wasHeld.join(",")) {
    const gained = heldKeys.filter((k) => !wasHeld.includes(k) && !open.includes(k));
    setWasHeld(heldKeys);
    if (gained.length) setOpen([...open, ...gained]);
  }
  return (
    <div className={s.rights}>
      {cat.templates.length > 0 && (
        <Select
          key={picks}
          letters={false} // a choice replaces the rights ticked so far
          label={t("nk.from")}
          placeholder={t("nk.fromPh")}
          options={options}
          descriptionSlots
          value={undefined}
          isDisabled={isDisabled}
          onChange={(v) => {
            const tp = cat.templates.find((x) => x.name === v);
            if (!tp) return;
            onChange([...tp.rights]);
            setPicks((n) => n + 1);
          }}
        />
      )}
      <div role="status">{/* reason: live count of ticked rights */}
        <RowNote>{count ?? t("nk.rightsCount", { count: ticked.length, of: cat.rights.length })}</RowNote>
      </div>
      {error && (
        <div role="alert">{/* reason: field error under the picker */}
          <StatusPill tone="danger">{error}</StatusPill>
        </div>
      )}
      <div className={s.rightAreas}>
        {gs.map((g) => {
          const free = g.paths.filter((p) => !isLocked(p));
          const state = groupState(free, ticked);
          const groupTicked = g.paths.filter((p) => isLocked(p) || ticked.includes(p)).length;
          const isOpen = open.includes(g.key);
          const panelId = `${baseId}-${g.key}`;
          const sub = groupNote?.(g.paths) ?? t("insp.groupOf", { n: groupTicked, of: g.paths.length });
          return (
            <div key={g.key} className={s.rightGroupRow}>
              <Row gap={2} align="center" justify="between" wrap={false}>
                <Row gap={1} align="center" wrap={false}>
                  <Checkbox
                    aria-label={t(areas ? "share.areaAll" : "nk.groupAll", { group: g.label, area: g.label })}
                    isSelected={free.length > 0 && state === "all"}
                    isIndeterminate={state === "some"}
                    isDisabled={isDisabled || !free.length}
                    onChange={(on) =>
                      onChange(toggle ? free.reduce<string[]>((acc, p) => flip(acc, p, on), [...ticked]) : toggleGroup(g.paths, ticked, on))
                    }
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    literal
                    icon={isOpen ? "chevron-down" : "chevron-right"}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onPress={() => setOpen((now) => (isOpen ? now.filter((k) => k !== g.key) : [...now, g.key]))}
                  >
                    {g.label}
                  </Button>
                </Row>
                <RowNote>{sub}</RowNote>
              </Row>
              {isOpen && (
                <div id={panelId} className={s.rightList}>
                  <Stack gap={1}>
                    {g.paths.map((p) => {
                      const warning = consequence?.(p);
                      const line = isLocked(p) ? locked?.hint : note?.(p);
                      return (
                        <div key={p} className={s.rightItem}>
                          <Checkbox
                            label={words(p)}
                            isSelected={isLocked(p) || ticked.includes(p)}
                            isDisabled={isDisabled || isLocked(p)}
                            onChange={(on) => onChange(flip(ticked, p, on))}
                          />
                          {(warning || line) && (
                            <div className={s.rightMeta}>
                              {warning}
                              {line && <RowNote>{line}</RowNote>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </Stack>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
