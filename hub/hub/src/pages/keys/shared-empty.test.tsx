// An empty Shared access list offers its next step in place: the same action as the page header, which can sit
// screens above the empty card. In All realms it is "Share a realm" (the drawer asks which realm).
import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderPage, screen, within } from "@app/testing";
import { REALM_A, sharedServer } from "./fixtures";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";

const emptyCard = async (title: string) => {
  const heading = await screen.findByText(title, {}, { timeout: 8000 });
  let el: HTMLElement | null = heading;
  while (el && !within(el).queryByRole("button")) el = el.parentElement;
  return el!;
};

describe("keys: an empty Shared access list", () => {
  it("on one realm, its card holds Share this realm, and it opens the share drawer", async () => {
    sharedServer.reset([]);
    await renderPage(page, { state: "sharedServer", path: links.shared, realm: REALM_A });
    const card = await emptyCard(strings["share.first.title"]);
    const go = within(card).getByRole("button", { name: strings["action.share"] });
    await userEvent.click(go);
    expect(await screen.findByRole("dialog", {}, { timeout: 8000 })).toBeInTheDocument();
  });

  it("in All realms, its card holds Share a realm", async () => {
    sharedServer.reset([]);
    await renderPage(page, { state: "sharedServer", path: links.shared, realm: "all" });
    const card = await emptyCard(strings["share.first.title"]);
    expect(within(card).getByRole("button", { name: strings["share.titleAll"] })).toBeInTheDocument();
  });

  it("with the list cut short, it never says there are no active shares: older ones may not be listed", async () => {
    sharedServer.reset([]);
    sharedServer.truncated = true;
    await renderPage(page, { state: "sharedServer", path: links.shared });
    const card = await emptyCard(strings["share.cutEmpty.title"]);
    expect(within(card).getByText(strings["share.truncated"])).toBeInTheDocument();
    for (const none of ["share.empty.title", "share.first.title"] as const) expect(screen.queryByText(strings[none])).toBeNull();
    expect(within(card).getByRole("button", { name: strings["action.share"] })).toBeInTheDocument();
    sharedServer.reset([]);
  });
});
