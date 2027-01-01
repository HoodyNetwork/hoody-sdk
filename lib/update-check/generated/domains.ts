// Generated file. Do not edit.
// Contains the release signing keys the update check trusts, per domain, and the version constants.
// Bound to package.json version 1.0.12.
// Trust map: 1 domain(s) — hoody.com.
// Version floor: 1.0.12 (rejects channel.json latest < floor).

/**
 * Multi-domain minisign trust map. The runtime selects which domain to
 * verify against via selectDomain() (lib/update-check/domain.ts) — flag
 * → env → config-file → fail-closed. Lookup MUST go through
 * Object.prototype.hasOwnProperty.call() to defend against
 * `__proto__` / `constructor` prototype-pollution probes.
 */
export const HOODY_PINNED_DOMAINS: Record<string, { pubkey: string; previous?: string }> = {
  "hoody.com": { pubkey: "RWRpngXprNcILzU05dVs9Bkws5tS4KqPkg2FVm7vnS1sowCpg42ax3Ek" },
};

/** Binary version, baked from package.json at build time. */
export const HOODY_VERSION = "1.0.12";

/** Version floor. checkForUpdate refuses any channel.json
 *  whose `latest` is strictly less than this value, even when the
 *  signature verifies via `previous`. Stops a compromised previous-key
 *  from signing a downgrade. */
export const HOODY_VERSION_FLOOR = "1.0.12";
