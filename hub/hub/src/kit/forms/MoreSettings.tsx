import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Stack } from '../layouts/Stack';
import { Disclosure } from '../controls/Disclosure';
import { useSettingsFold } from './settingsFold';
import { SettingsFormContext, useSettingsForm } from './SettingsForm.context';
import form from './SettingsForm.module.css';

export interface MoreSettingsProps {
  title: string;
  /** A few words on what is inside, or on what is set there. */
  description?: string;
  /** It holds something the person must see (a field that keeps Save off, a refused value): it is open and stays so. */
  mustSee?: boolean;
  /** Starts open: an address or a button led to what it holds. */
  startOpen?: boolean;
  children: ReactNode;
}

export function MoreSettings({ title, description, mustSee = false, startOpen = false, children }: MoreSettingsProps) {
  const { open: opened, setOpen } = useSettingsFold(children, startOpen);
  const open = opened || mustSee;
  const inForm = useSettingsForm() !== null;
  const body = useRef<HTMLDivElement>(null);
  // An address led here: what it asked for comes into view, after the window around it took its first focus.
  useEffect(() => {
    if (!startOpen) return undefined;
    const id = requestAnimationFrame(() => body.current?.scrollIntoView?.({ block: 'nearest' }));
    return () => cancelAnimationFrame(id);
  }, [startOpen]);
  useLayoutEffect(() => {
    const panel = body.current;
    if (!panel || open) return;
    const check = () => {
      if (panel.querySelector('[aria-invalid="true"], [data-invalid]:not([data-invalid="false"]), [data-dirty]:not([data-dirty="false"]), [data-changed]:not([data-changed="false"])')) setOpen(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(panel, { subtree: true, childList: true, attributeFilter: ['aria-invalid', 'data-invalid', 'data-dirty', 'data-changed'] });
    return () => observer.disconnect();
  }, [open, setOpen]);
  return (
    <Disclosure title={title} description={description} isExpanded={open} onExpandedChange={setOpen} className={inForm ? form.fold : undefined}>
      <div ref={body} onInvalidCapture={() => setOpen(true)} onChangeCapture={() => setOpen(true)}>
        {inForm ? <SettingsFormContext.Provider value="fold">{children}</SettingsFormContext.Provider> : <Stack>{children}</Stack>}
      </div>
    </Disclosure>
  );
}
