import { isBrowserRuntime, kitAuthForNamespace } from './kit-ws-auth.js';
import { OLD_COMPUTER, UsbError } from './usb-share/phones.js';
import { sharedUsbDevice } from './usb-share/share-phone.js';
export { UsbError } from './usb-share/phones.js';
/** Where sharing looks for a free port in the computer. No sign of a USB device: other programs can have these ports too. */
const PORTS = [5600, 5601, 5602, 5603, 5604, 5605, 5606, 5607];
const HOST = '127.0.0.1';
/** The tunnel's list, from a tunnel that keeps labels: an older one does not say which port is a USB device's. `tooOld`: what to say then. */
async function bindingsOf(computer, tooOld) {
    const { capabilities, bindings } = await computer.bindings();
    if (!capabilities?.includes('bind-label'))
        throw new UsbError('old-computer', tooOld);
    return bindings;
}
function sharesIn(bindings) {
    return bindings.flatMap(({ port, mode, kind, bindAddr, label, sessionId, clientLost }) => {
        const device = sharedUsbDevice(label);
        if (device === undefined || mode !== 'pull' || kind !== 'tcp' || (bindAddr ?? HOST) !== HOST)
            return [];
        return [{ port, address: `${HOST}:${port}`, kind: device.kind, name: device.name, sessionId, ...(clientLost ? { lost: true } : {}) }];
    });
}
export function createUsbService(computer, phones) {
    return {
        devices: { list: () => phones.list() },
        share: (options = {}) => share(computer, phones, options),
        async list() {
            return sharesIn(await bindingsOf(computer, OLD_COMPUTER.find))
                .sort((a, b) => Number(a.lost ?? false) - Number(b.lost ?? false) || a.port - b.port);
        },
        async stop({ port }) {
            const bindings = await bindingsOf(computer, OLD_COMPUTER.find);
            const shared = sharesIn(bindings).find((share) => share.port === port);
            if (!shared)
                throw new UsbError('not-shared', `No USB device is shared at port ${port} of this computer.`);
            if (bindings.filter(({ sessionId }) => sessionId === shared.sessionId).length > 1) {
                throw new UsbError('other-tunnels', `The session that holds port ${port} holds another tunnel too, so this is no shared USB device. Nothing was ended.`);
            }
            try {
                await computer.closeSession(shared.sessionId);
            }
            catch (error) {
                // It has ended meanwhile, which is what was asked for.
                if (error?.status !== 404)
                    throw error;
            }
        },
    };
}
async function share(computer, phones, { device, signal }) {
    // Says at once when the client has no computer, or no login for it. It asks nobody, so a click still counts after it.
    let connection = await computer.connection();
    const phone = await phones.open(device, {
        signal,
        async ready() {
            await bindingsOf(computer, OLD_COMPUTER.share);
            // Once more: the login can have been renewed meanwhile.
            connection = await computer.connection();
        },
    });
    const name = phone.identity.model;
    const shared = await phones.share({
        ...connection, phone, ports: PORTS, label: name, endSession: (id) => computer.closeSession(id), ...(signal ? { signal } : {}),
    });
    return {
        kind: 'android',
        name,
        address: `${shared.host}:${shared.port}`,
        port: shared.port,
        get state() { return shared.state; },
        onState: (listener) => shared.onState(listener),
        stop: () => shared.end(),
        ended: shared.ended.then((end) => (end.why === 'phone' ? { why: 'device-gone' } : end)),
    };
}
function computerOf(client) {
    const { tunnel } = client;
    // The bare path when the client has no computer to fill the host with.
    const url = () => tunnel
        .buildTemplateUrl('/api/v1/tunnel/connect', {});
    const check = () => {
        if (!/^https?:\/\//i.test(url())) {
            throw new UsbError('no-computer', 'usb needs a computer-scoped client: const box = await hoody.withComputer(computer), then box.usb.');
        }
    };
    return {
        async connection() {
            check();
            // Read for each use: onKitAuthExpired replaces the client's kitAuth in place.
            const { kitAuth } = client;
            // The tunnel would refuse it too, but only after the phone has asked its person.
            if (isBrowserRuntime() && kitAuthForNamespace(kitAuth, 'tunnel')?.type === 'computerClaim') {
                throw new UsbError('wrong-login', 'A page cannot share a USB device with a computerClaim login. Give the client a kitAuth of the type token or jwt.');
            }
            return { url: url().replace(/^http/i, 'ws'), ...(kitAuth ? { kitAuth } : {}) };
        },
        async bindings() {
            check();
            return (await tunnel.bindings.list()).data;
        },
        closeSession: (sessionId) => tunnel.sessions.close(sessionId),
    };
}
const USB_BY_CLIENT = new WeakMap();
/**
 * Define `usb` on the HoodyClient prototype, built once per client: a getter, because withComputer()/withRealm() promote
 * instances by prototype swap and no constructor runs for them.
 */
export function patchUsbPrototype(HoodyClientClass, phones) {
    Object.defineProperty(HoodyClientClass.prototype, 'usb', {
        configurable: true,
        enumerable: false,
        get() {
            let usb = USB_BY_CLIENT.get(this);
            if (usb === undefined) {
                usb = createUsbService(computerOf(this), phones);
                USB_BY_CLIENT.set(this, usb);
            }
            return usb;
        },
    });
}
