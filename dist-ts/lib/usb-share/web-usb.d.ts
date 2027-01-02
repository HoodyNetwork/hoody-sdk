import { type Phones } from './phones.js';
/**
 * The browser forgets a chosen phone for all pages of a site at once, also for one that is sharing it. So a page holds this
 * lock (navigator.locks) from before the choice until the browser has forgotten the phone: one share at a time for a site.
 * The Hub and Pipe's page hold the same one, so its name must not change here alone.
 */
export declare const USB_LOCK = "hoody-usb-share";
/** The phones of this page. */
export declare function webPhones(): Phones;
