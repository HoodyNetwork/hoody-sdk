// lib/usb-share/phones.ts: what the USB service needs from a way to phones, the same in Node (the local adb) and in a page (WebUSB).
/** What `old-computer` says: to somebody who wants to share a USB device, and to somebody who looks for a shared one. */
export const OLD_COMPUTER = {
    share: 'This computer runs an older Hoody version that cannot use a shared USB device. Restart it to update, then try again.',
    find: 'No shared USB device found. This computer may still run an older Hoody version that cannot tell: restart it to update.',
};
/** Its message is a whole sentence for a person. */
export class UsbError extends Error {
    code;
    name = 'UsbError';
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
/**
 * The errors of connecting and sharing as UsbErrors. `classes` must come from where the work does: a built engine has classes
 * of its own, and `instanceof` with those of `types.ts` is false for its errors.
 */
export async function inWords(work, classes, words) {
    try {
        return await work;
    }
    catch (error) {
        if (error instanceof classes.TunnelTooOld)
            throw new UsbError('old-computer', OLD_COMPUTER.share);
        throw error instanceof classes.PhoneTrouble ? words(error.kind) : error;
    }
}
