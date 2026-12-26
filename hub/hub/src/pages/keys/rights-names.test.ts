// Every right the API knows has a name in every language, and so has its area: without one the picker, the key's panel and
// a share's review show the API's own path ("domains.transfer").
import { describe, expect, it } from "vitest";
import { NO_EFFECT_IN_REALMS } from "./logic";

/** The rights the sample answers of these tests leave out. */
const NAMED = ["domains.read", "domains.manage", "domains.purchase", "domains.transfer", "resources.bot_peers", "resources.support"];

describe("keys: the names of rights", () => {
  const files = Object.entries(import.meta.glob<Record<string, string>>("./strings.*.json", { eager: true, import: "default" }));

  it("the rights for domains and for Bots that talk to each other, and the Domains area, are named in all twelve", () => {
    expect(files).toHaveLength(12);
    for (const [file, words] of files) {
      expect(words["group.domains"], file).toBeTruthy();
      for (const right of NAMED) expect(words[`right.${right}`], `${file} ${right}`).toBeTruthy();
    }
  });

  it("each right said to do nothing on a key limited to realms has a name too", () => {
    for (const [file, words] of files) for (const right of NO_EFFECT_IN_REALMS) expect(words[`right.${right}`], `${file} ${right}`).toBeTruthy();
  });
});
