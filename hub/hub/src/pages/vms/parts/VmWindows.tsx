// A window belongs to the row captured by its existing opener. A link may request that opener once,
// after the rows arrive. It can't reopen a question that a later read withdrew, even if another VM
// takes the name and mounts a fresh tab. No draft, file path or download link goes in the address. The address names the
// computer it was asked on: Back, Forward or a reload on another computer opens nothing there.
import { useCurrentComputer } from '@core';
import { useDrawerParam, useSearchParam } from '@kit';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

interface Address {
  name: string | undefined;
  open: (name: string) => void;
  close: () => boolean;
  claim: () => boolean;
}

const AddressContext = createContext<Address | null>(null);

export function VmWindows({ children }: { children: ReactNode }) {
  // Like New VM, these drawers need a close tied to the opening that started a save.
  const [at, show, close] = useDrawerParam('win');
  const here = useCurrentComputer()?.container.id.slice(-12) ?? '';
  // A short link names no computer: it is about the one shown.
  const [asked, on] = at?.split('~') ?? [];
  const value = on === undefined || on === here ? asked : undefined;
  // A KVM question names its own computer, which need not be the one shown.
  const open = useCallback((name: string) => show(name.startsWith('kvm-') ? name : `${name}~${here}`), [show, here]);
  const [creating] = useSearchParam('new');
  // The installer and the creation hold are the only windows inside New VM.
  const nested = value === 'installer' || value === 'stop-tracking';
  const name = typeof value === 'string' && nested === (creating !== undefined) ? value : undefined;
  const claim = useMemo(() => {
    let used = false;
    return () => {
      if (used) return false;
      used = true;
      return true;
    };
  }, [name]);
  const address = useMemo(() => ({ name, open, close, claim }), [name, open, close, claim]);
  return <AddressContext.Provider value={address}>{children}</AddressContext.Provider>;
}

/** Only return a local opener for an available choice. Never resolve a link to a send. */
export function useVmWindow(active: string | null, cancel: () => void, resolve: (name: string) => (() => void) | undefined) {
  const address = useContext(AddressContext);
  const linked = useRef<string | undefined>(undefined);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (!address) return;
    const last = previous.current;
    previous.current = active;
    if (active) {
      if (address.name === active) address.claim();
      else if (!last) address.open(active);
      else if (last === active && linked.current === active) cancel();
    } else if (last && address.name === last) {
      address.close();
    } else if (address.name) {
      const show = resolve(address.name);
      if (show && address.claim()) show();
    }
    linked.current = address.name;
  }, [address, active, cancel, resolve]);
}
