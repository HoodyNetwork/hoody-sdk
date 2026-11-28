// Keys > SSH key: a security key's PUBLIC line (sk-ssh-ed25519) pasted into the box (the shared
// paste classifier core/ssh-paste.ts). It is never treated as private: the box keeps it as pasted, and Save answers that it is
// not a key the Hub takes (the API refuses sk-* keys); nothing is sent. The Computers drawer gives the same verdict
// (computers/ssh-other-types.test.ts).
import { describe, expect, it, vi } from "vitest";
import { renderPage, screen, userEvent, waitFor } from "@app/testing";
import { transport } from "@core/transport";
import page from "./page";
import strings from "./strings.en.json";

const SK = "sk-ssh-ed25519@openssh.com AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29tAAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4fAAAABHNzaDo= me@yubi";
const box = () => screen.getByLabelText(strings["ssh.field"]) as HTMLTextAreaElement;

describe("keys: a security key's public line in the SSH key box", () => {
  it("stays in the box when pasted, is never called private, and Save says it is not a key it takes", async () => {
    await renderPage(page);
    await userEvent.click(await screen.findByRole("tab", { name: new RegExp(strings["tab.ssh"]) }));
    await userEvent.click(await screen.findByRole("button", { name: strings["ssh.replace"] }));
    await userEvent.click(box());
    await userEvent.paste(SK);
    expect(box()).toHaveValue(SK);
    expect(screen.queryByText(strings["ssh.e.private"])).toBeNull();
    // Every request the page sends from here on, by method: Save must send none.
    const tr = transport();
    const real = tr.fetch.bind(tr);
    const sent: string[] = [];
    vi.spyOn(tr, "fetch").mockImplementation((url, init, meta) => {
      sent.push(String(init?.method ?? "GET"));
      return real(url, init, meta);
    });
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^(${strings["ssh.save"]}|${strings["ssh.saveReplace"]})$`) }));
    expect(await screen.findByText(strings["ssh.e.notkey"])).toBeInTheDocument();
    // A refused Save empties the box for every refusal, on this tab and in the Computers drawer alike (a refused text
    // never stays): the verdict is notkey, never private.
    await waitFor(() => expect(box()).toHaveValue(""));
    expect(screen.queryByText(strings["ssh.e.private"])).toBeNull();
    expect(sent.filter((m) => m !== "GET")).toEqual([]);
    vi.restoreAllMocks();
  }, 40000);
});
