// links.create (Home's first steps): /keys?new=1 opens the New key drawer once and drops the key from the
// address. The header's agent button is placed as every other page's is.
import { describe, expect, it } from "vitest";
import { cleanup, renderPage, screen, waitFor, within } from "@app/testing";
import hint from "@kit/widgets/AgentHint.strings.en.json";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";

const search = (r: { router: { state: { location: { search: unknown } } } }) =>
  r.router.state.location.search as Record<string, string>;

describe("keys: create link and header", () => {
  it("links.create opens the New key drawer and leaves the address", async () => {
    const r = await renderPage(page, { path: links.create });
    const d = await screen.findByRole("dialog", {}, { timeout: 8000 });
    expect(within(d).getByRole("heading", { name: strings["nk.title"] })).toBeInTheDocument();
    await waitFor(() => expect(search(r)).not.toHaveProperty("new"));
  });

  it("Use with your agent stands straight in the header's actions, so the header's own rules reach it", async () => {
    await renderPage(page, { path: "/keys" });
    const agent = await screen.findByRole("button", { name: hint["hint.label"] }, { timeout: 8000 });
    // eslint-disable-next-line hub/page-boundaries -- compares two pages' headers, each drawn by itself; not page code
    const vault = (await import("../vault/page")).default;
    const slot = agent.parentElement!.className;
    cleanup();
    await renderPage(vault, { path: "/vault" });
    const other = await screen.findByRole("button", { name: hint["hint.label"] }, { timeout: 8000 });
    expect(slot).toBe(other.parentElement!.className);
    expect(agent.className).toBe(other.className);
  });
});
