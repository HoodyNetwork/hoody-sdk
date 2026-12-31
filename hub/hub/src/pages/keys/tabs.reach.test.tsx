// Vitest: SSH keys and Shared access are one press away on a wide screen, where the left menu has a single row for the page.
import { renderPage, screen, userEvent, waitFor } from "@app/testing";
import { expect, it } from "vitest";
import page from "./page";
import strings from "./strings.en.json";

it("each tab of the head opens its list", async () => {
  const { router } = await renderPage(page, { path: "/keys" });
  for (const [name, to] of [[strings["tab.ssh"], "/keys/ssh"], [strings["tab.shared"], "/keys/shared"], [strings["tab.keys"], "/keys"]] as const) {
    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(`^${name}`) }, { timeout: 10_000 }));
    await waitFor(() => expect(router.state.location.pathname).toBe(to));
    expect(await screen.findByRole("tab", { name: new RegExp(`^${name}`), selected: true }, { timeout: 10_000 })).toBeInTheDocument();
  }
}, 40_000);
