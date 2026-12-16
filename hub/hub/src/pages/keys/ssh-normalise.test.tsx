// the Keys tab's SSH key box takes a key pasted with full-width spaces (U+3000, a CJK input method),
// non-breaking spaces or a tab between its parts and a CRLF after it as pasted; Save sends it with one ASCII space
// between its parts, the form the API stores, and shows that in the box. A zero-width space, a direction override, a
// BOM inside or NUL is never dropped: Save refuses the text and nothing is sent. A text over the size, or a key body
// that is no key, is refused as it comes in and the box keeps none of it. The key is a real ed25519 public key line
// (the API takes it). Characters are built with String.fromCharCode (no invisible ones here).
import { describe, expect, it } from "vitest";
import { renderPage, screen, userEvent, waitFor } from "@app/testing";
import page from "./page";
import { sent, sshSetBodies } from "./fixtures";
import { checkSshKey } from "./ssh-logic";
import strings from "./strings.en.json";

const ch = (code: number): string => String.fromCharCode(code);
const IDEO = ch(0x3000);
const NBSP = ch(0x00a0);
const PUB = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIeWgk0NqcsBos3j2bM4U3Xpses/AuBLHQuHNq5lveFW me@laptop";
const box = () => screen.getByLabelText(strings["ssh.field"]) as HTMLTextAreaElement;

describe("Keys tab, a pasted key's spaces", () => {
  it("the check answers the one-spaced key for U+3000, NBSP and tab pastes", () => {
    const [type = "", body = "", comment = ""] = PUB.split(" ");
    for (const text of [`${type}${IDEO}${body}${IDEO}${comment}\r\n`, `${type}${NBSP}${body}\t${comment}`, `${IDEO}${PUB}${IDEO}`])
      expect(checkSshKey(text), JSON.stringify(text)).toEqual({ ok: true, key: PUB });
    expect(checkSshKey(`${type}${ch(0x200b)}${body} ${comment}`).ok).toBe(false);
  });

  async function openBox(): Promise<number> {
    sshSetBodies.length = 0;
    await renderPage(page, { state: "sshMakeUse" });
    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(strings["tab.ssh"]) }));
    await userEvent.click(await screen.findByRole("button", { name: strings["ssh.set"] }));
    await userEvent.click(box());
    return sent.setSsh;
  }

  it("a U+3000 paste with a CRLF is sent one-spaced by Save", async () => {
    const before = await openBox();
    const [type = "", body = "", comment = ""] = PUB.split(" ");
    const text = `${type}${IDEO}${body}${IDEO}${comment}\r\n`;
    await userEvent.paste(text);
    expect(box().value).toBe(text);
    await userEvent.click(screen.getByRole("button", { name: strings["ssh.save"] }));
    await waitFor(() => expect(sent.setSsh).toBe(before + 1));
    expect(sshSetBodies).toEqual([PUB]);
  }, 40000);

  it("a zero-width space between the parts leaves a key body off a key line: cleared as it comes in, nothing sent", async () => {
    const before = await openBox();
    const [type = "", body = "", comment = ""] = PUB.split(" ");
    await userEvent.paste(`${type}${ch(0x200b)}${body} ${comment}`);
    expect(await screen.findByText(strings["ssh.e.private"])).toBeInTheDocument();
    expect(box()).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: strings["ssh.save"] }));
    expect(sent.setSsh).toBe(before);
    expect(sshSetBodies).toEqual([]);
  }, 40000);

  it.each([
    ["a direction override in the comment", (t: string, b: string, c: string) => `${t} ${b} ${c}${ch(0x202e)}x`],
    ["a BOM inside the comment", (t: string, b: string, c: string) => `${t} ${b} me${ch(0xfeff)}${c}`],
    ["NUL in the comment", (t: string, b: string, c: string) => `${t} ${b} ${c}${ch(0)}`],
    ['one "=" more than the body encodes (the API refuses that spelling)', (t: string, b: string, c: string) => `${t} ${b}= ${c}`],
  ])("%s is refused by Save: nothing is sent", async (_what, make) => {
    const before = await openBox();
    const [type = "", body = "", comment = ""] = PUB.split(" ");
    await userEvent.paste(make(type, body, comment));
    await userEvent.click(screen.getByRole("button", { name: strings["ssh.save"] }));
    expect(await screen.findByText(strings["ssh.e.notkey"])).toBeInTheDocument();
    expect(sent.setSsh).toBe(before);
    expect(sshSetBodies).toEqual([]);
  }, 40000);

  it.each([
    ["a text over the size", `${PUB}${" ".repeat(20000)}`, "ssh.e.notkey"],
    ['"ssh-ed25519 " and 68 "A" (a key body that is no key)', `ssh-ed25519 ${"A".repeat(68)}`, "ssh.e.private"],
    ['a comment "PRIVATE  KEY" (two spaces: it would be sent as PRIVATE KEY)', `${PUB.split(" ").slice(0, 2).join(" ")} PRIVATE  KEY`, "ssh.e.private"],
    ['a comment "PRIVATE" U+3000 U+3000 "KEY"', `${PUB.split(" ").slice(0, 2).join(" ")} PRIVATE${IDEO}${IDEO}KEY`, "ssh.e.private"],
  ])("%s is refused as it comes in, the box keeps none of it, and Save sends nothing", async (_what, text, words) => {
    const before = await openBox();
    await userEvent.paste(text);
    expect(await screen.findByText(strings[words as "ssh.e.notkey"])).toBeInTheDocument();
    expect(box()).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: strings["ssh.save"] }));
    expect(sent.setSsh).toBe(before);
    expect(sshSetBodies).toEqual([]);
  }, 40000);
});
