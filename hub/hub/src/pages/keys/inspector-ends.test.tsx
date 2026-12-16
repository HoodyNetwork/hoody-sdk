// A key's end in its panel: the UTC day it stops, labelled UTC, and the local time under it, both on screen (never a
// hover-only title), so a person west of UTC sees that the shown day is UTC and when that is for them.
import { describe, expect, it } from "vitest";
import { renderPage, within } from "@app/testing";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";
import { findInspPane } from "./testInsp";

const esc = (x: string) => x.replace(/[.*+?^$()[\]\\|{}]/g, "\\$&");
/** A string with one {{var}} as a pattern: its words around any text. */
const around = (text: string, v: string) => {
  const [pre = "", post = ""] = text.split(`{{${v}}}`);
  return new RegExp(`^${esc(pre)}.+${esc(post)}$`);
};

describe("keys: a key's end in its panel", () => {
  it("reads as a UTC day, with the local time on its own line", async () => {
    // ci-deploy (fixtures.ts) ends in 70 days.
    await renderPage(page, { path: links.item("hdy_9e37.3779b1") });
    const pane = await findInspPane();
    expect(within(pane).getByText(around(strings["endsUtc"], "date"))).toBeInTheDocument();
    expect(within(pane).getByText(around(strings["endsLocal"], "when"))).toBeInTheDocument();
  }, 30000);
});
