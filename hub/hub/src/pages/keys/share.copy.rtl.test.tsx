// The share message and the agent prompt on an Arabic page: both are built with t(), which draws the address and the
// token in isolates for the eye; they are data (held, copied, pasted elsewhere), so the copy carries none of the page's
// marks. The held text is copied byte for byte (a secret), so the marks are taken out before it is held, and the raw
// values in it (the realm's name, the addresses, the token) go in after that, byte for byte (ShareDrawer rawFilled).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { installLanguage } from "@kit/lang";
import { renderPage, screen, waitFor, within } from "@app/testing";
import { REALM_A, createBodies } from "./fixtures";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";
import type * as Words from "./parts/words";

type WordsModule = typeof Words;

const LRI = String.fromCharCode(0x2066);
const PDI = String.fromCharCode(0x2069);
const MARKS = new RegExp(`[${LRI}-${PDI}]`);
const TOKEN = /hdy_[0-9a-f_]+/;
// A realm named with its own directional marks around a run the page would isolate too.
const ALIAS = `${LRI}--prod${PDI}`;

const world = vi.hoisted(() => ({ alias: null as string | null }));
vi.mock("./parts/words", async (orig) => {
  const real = await orig<WordsModule>();
  return { ...real, realmName: (...a: Parameters<WordsModule["realmName"]>) => world.alias ?? real.realmName(...a) };
});

beforeEach(() => {
  createBodies.length = 0;
  world.alias = null;
  installLanguage("ar", {}, ["ar"]);
});
afterEach(() => {
  installLanguage("en", null, []);
});

/** Make a share, then Copy the message and the agent prompt with the token; what each wrote. */
async function copies(): Promise<{ message: string; prompt: string }> {
  const write = vi.fn(async (_: string) => undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
  await renderPage(page, { state: "shared", realm: "all", path: links.shareRealm(REALM_A) });
  const d = await screen.findByRole("dialog", {}, { timeout: 8000 });
  const go = await within(d).findByRole("button", { name: strings["share.review"] });
  await waitFor(() => expect(go).toBeEnabled(), { timeout: 8000 });
  await userEvent.click(go);
  await userEvent.click(await within(d).findByRole("button", { name: strings["share.create"] }));
  await within(d).findByText(strings["share.qrTitle"], {}, { timeout: 8000 });
  // The message's own Copy.
  await userEvent.click(within(d).getByRole("button", { name: strings["share.copy"] }));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  // The agent prompt with the token, in the fold under the message.
  await userEvent.click(within(d).getByRole("button", { name: new RegExp(`^${strings["share.moreTitle"]}`) }));
  await userEvent.click(within(d).getByRole("switch", { name: strings["share.withToken"] }));
  const copy = within(within(d).getByTestId("share-prompt-masked").parentElement!).getByRole("button", { name: strings["share.promptCopy"] });
  await userEvent.click(copy);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  return { message: String(write.mock.calls[0]?.[0] ?? ""), prompt: String(write.mock.calls[1]?.[0] ?? "") };
}

it("on an RTL page the message and the prompt with the token are copied without the page's isolates", async () => {
  const { message, prompt } = await copies();
  expect(message).toMatch(TOKEN);
  expect(message).not.toMatch(MARKS);
  expect(prompt).toMatch(TOKEN);
  expect(prompt).toContain(`https://${REALM_A}.api.fixture.invalid/api/v1`);
  expect(prompt).not.toMatch(MARKS);
});

it("a realm whose name holds its own marks keeps them byte for byte in both copies; the page's marks are still gone", async () => {
  world.alias = ALIAS;
  const { message, prompt } = await copies();
  for (const text of [message, prompt]) {
    expect(text).toContain(ALIAS);
    expect(text).toMatch(TOKEN);
    // Every mark in the copy is the name's own.
    expect(text.split(ALIAS).join("")).not.toMatch(MARKS);
  }
});
