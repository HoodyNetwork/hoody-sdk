// lib/usb-share/engine.ts: all of sharing a phone from a browser page, for whoever carries it as one built file.
// scripts/usb-share/build-engine.ts makes engine.gen.js and engine.gen.d.ts from it.

export { phoneObstacle, pickPhone, rememberedPhones, forgetPhones, connectPhone } from './phone.js';
export { sharedUsbDevice, sharePhone, usbLabel, type PhoneShare, type PhoneShareEnd, type SharePhoneOptions } from './share-phone.js';
export { ASK_ON_THE_PHONE, COMPUTER_WITHOUT_ACCESS_RULES } from './policy.js';
export {
  PhoneTrouble, StreamLost, TunnelTooOld,
  type ConnectedPhone, type PhoneBackend, type PhoneIdentity, type PhoneKey, type PhoneScreen, type PhoneSocket,
  type PhoneTroubleKind, type PortShare, type ShareEnd,
} from './types.js';
