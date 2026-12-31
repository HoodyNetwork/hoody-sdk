// Vitest: the count always reflects the rows shown under the active filter and search
// (never appending an unfiltered realm-wide expired tally).
import { describe, expect, it } from "vitest";
import { renderPage, screen } from "@app/testing";
import userEvent from "@testing-library/user-event";
import page from "./page";

const withExpired = /^\d+ keys? · \d+ expired$/;
const alone = /^\d+ keys?$/;

describe("keys: the count matches the active filter and search", () => {
  it("shows one consistent count on the whole list and after searching", async () => {
    // All realms: the web fixture's default realm (Personal) holds no expired key; old-build-bot works everywhere.
    // Many keys: a short list is read at a glance and has no search.
    await renderPage(page, { realm: "all", state: "long" });
    expect((await screen.findAllByText(alone, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(withExpired)).toBeNull();
    await userEvent.type((await screen.findAllByRole("searchbox", {}, { timeout: 10000 }))[0] as HTMLElement, "ci-deploy");
    expect((await screen.findAllByText(/^1 key$/, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(withExpired)).toBeNull();
  });
});
