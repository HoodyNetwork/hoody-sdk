/**
 * Wire shapes of Bot-to-Bot pairing (hoody-api `/api/v1/bot-peers…`, agent `/api/v1/agent/bots/{id}/messaging` and
 * `/bots/{id}/peers…`), as lib/bot-peers.ts reads and sends them. Browser-safe, types only, and self-contained: the
 * Hub runs a pinned byte copy of this file and of lib/bot-peers.ts, and the Hub never imports `generated/`.
 *
 * Each type names the generated type it stands for (`generated/types.ts`). tests/unit/bot-peers-types.test.ts holds the
 * two together: it fails the type check when a field, an optional mark or a value set here no longer fits the generated
 * type, and it checks the closed value sets (pause and remove reasons) against the published specs. Change a shape here
 * only together with the spec. Field names are the wire names.
 */
export {};
