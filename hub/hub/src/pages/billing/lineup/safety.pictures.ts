// The six Security signs, one family of illustrations (kit/illus), 34 px high: small, side by side, so they change together or not at all.
import type { Art } from '@kit/drawings/shapes';

const sign = (illus: NonNullable<Art['illus']>): Art => ({ size: [42, 34], parts: [], illus });

/** Nobody else on it: the machine, locked. */
export const artAlone = sign('alone');
/** Encrypted disks: a drive, locked. */
export const artLockedDrive = sign('disklock');
/** The firewall: a shield before a wall. */
export const artFirewall = sign('shield');
/** Who gets in: three people. */
export const artWhoGetsIn = sign('people');
/** HTTPS: an address, locked. */
export const artSafeAddress = sign('weblock');
/** SSH: a key. */
export const artSshKey = sign('key');
