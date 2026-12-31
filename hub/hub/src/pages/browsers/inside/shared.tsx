// What the windows of an opened browser share: one read when a window opens, one change at a time, and faults in words.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { outcomeOf } from '@core';
import { Band, Button, Dialog, Row, Skeleton, showErrorToast, showToast, useStrings, type PixelSignName } from '@kit';
import type { Entry } from '../data';
import { CODES } from './api';
import strings from './strings.en.json';

export interface WindowProps { entry: Entry; title: string; close: (open: boolean) => void }

const codeOf = (error: unknown) => error && typeof error === 'object' && 'code' in error ? error.code : undefined;
/** The fault in words. A change whose answer was lost may have worked: it says so. */
export function useFault() {
  const t = useStrings(strings);
  return (error: unknown, change = false) => {
    const code = codeOf(error);
    if (code === 'NOT_A_FILE') return t('err.NOT_A_FILE');
    if (code === 'TOO_LARGE' || code === 'MAXBYTES_INVALID') return t('err.TOO_LARGE');
    const known = CODES.find(row => row === code);
    if (known) return t(`err.${known}`);
    return t(change && outcomeOf(error, true) === 'pending' ? 'err.unknown' : 'err.other');
  };
}

/** Reads once when it is first shown, and again on `reload`. An answer that comes after a newer question is dropped. */
export function useRead<T>(read: () => Promise<T>) {
  const now = useRef(read);
  now.current = read;
  const turn = useRef(0);
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(true);
  const reload = useCallback(async (other?: () => Promise<T>) => {
    const mine = ++turn.current;
    setBusy(true);
    setError(undefined);
    try {
      const value = await (other ?? now.current)();
      if (mine === turn.current) setData(value);
    } catch (reason) {
      if (mine === turn.current) setError(reason);
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void reload();
    return () => { turn.current++; };
  }, [reload]);
  return { data, error, busy, reload };
}

/** One change at a time. `which`: the one under way. */
export function useChange() {
  const fault = useFault();
  const [which, setWhich] = useState<string>();
  const run = (id: string, change: () => Promise<unknown>) => {
    if (which) return;
    setWhich(id);
    // A file that is no sign-in file was never sent: nothing to say about the connection.
    void change().catch(error => { if (codeOf(error) === 'NOT_A_FILE') showToast({ tone: 'error', title: fault(error) }); else showErrorToast(fault(error, true), error); }).finally(() => setWhich(undefined));
  };
  return { which, run };
}

/** What was read, or its waiting lines, or why not. */
export function Got<T>({ of, lines = 4, children }: { of: ReturnType<typeof useRead<T>>; lines?: number; children: (data: T) => ReactNode }) {
  const t = useStrings(strings);
  const fault = useFault();
  if (of.error) return <>
    <Band tone="warn" error={of.error}>{fault(of.error)}</Band>
    <Row><Button size="sm" busy={of.busy} onPress={() => { void of.reload(); }}>{t('again')}</Button></Row>
  </>;
  if (of.data === undefined) return <Skeleton rows={lines} />;
  return <>{children(of.data)}</>;
}

export function InsideDialog({ name, sign, title, why, close, size = 'lg', footer, children }: {
  name: 'signins' | 'save' | 'identity' | 'network' | 'speed' | 'captcha'; sign: PixelSignName; title: string; why?: string; close: (open: boolean) => void; size?: 'lg' | 'xl'; footer?: ReactNode; children: ReactNode;
}) {
  const t = useStrings(strings);
  return <Dialog isOpen onOpenChange={close} cancelLabel={t('close')} overlayId="browsers-inside" size={size} sign={sign} title={t(name)} meta={title}
    {...(why ? { why } : {})} footer={footer}>{children}</Dialog>;
}
