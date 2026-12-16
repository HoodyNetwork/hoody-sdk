// A share details link (/keys/shared?details=<handle>) that names no single share in this realm: the Shared tab says so
// in a warning band above its table, where the person landed (never a toast with nowhere to point), drops the key from
// the address, and the band closes with its Close button.
import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderPage, screen, waitFor, within } from "@app/testing";
import page from "./page";
import strings from "./strings.en.json";

const search = (r: { router: { state: { location: { search: unknown } } } }) =>
  r.router.state.location.search as Record<string, string>;

describe("keys: a share details link that names no share", () => {
  it("says so in a band above the shared table, not in a toast", async () => {
    const r = await renderPage(page, { state: "shared", path: "/keys/shared?details=no-such-share" });
    const said = await screen.findByText(strings["share.missingDetails"], undefined, { timeout: 8000 });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(search(r)).not.toHaveProperty("details"));
    // The band sits before the table in the tab's body.
    const table = screen.getByRole("table", { name: strings["share.active"] });
    expect(said.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const band = said.closest<HTMLElement>("[data-outcome], [role='status'], [role='alert'], div")!;
    await userEvent.click(within(band.parentElement ?? band).getByRole("button", { name: /close|dismiss/i }));
    await waitFor(() => expect(screen.queryByText(strings["share.missingDetails"])).toBeNull());
  });
});
