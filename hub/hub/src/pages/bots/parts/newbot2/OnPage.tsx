// The New Bot form with no window around it, for a page that shows it as its own part (NewBotHere). It takes what the form gives a window
// (kit Drawer) and draws it in the page: a way back from a step inside the form, the form, its foot. What a window asks before it closes
// is asked here before the page is left, but only for a key that is shown once: the typed words stay with the page.
import { type DrawerProps, IconButton, NavGuard, Stack, ConfirmDialog, useStrings } from '@kit';
import { useRef, useState } from 'react';
import strings from '../../strings.en.json';
import w from './window.module.css';

export function OnPage({ title, onBack, backLabel, dirty, discardText, discardLabel, footer, children }: DrawerProps) {
  const t = useStrings(strings);
  const [asks, setAsks] = useState(false);
  const steps = useRef<{ go: () => void; stay: () => void } | null>(null);
  const answer = (go: boolean) => {
    const at = steps.current;
    steps.current = null;
    setAsks(false);
    if (go) at?.go();
    else at?.stay();
  };
  return (
    <section aria-label={title}>
      <Stack gap={4}>
        {onBack && <div className={w.back}><IconButton icon="chevron-left" size="sm" label={backLabel ?? t('newBot.model.back')} onPress={onBack} /><h2>{title}</h2></div>}
        {children}
        {footer}
      </Stack>
      {dirty && discardText !== undefined && <NavGuard onBlock={(go, stay) => { steps.current = { go, stay }; setAsks(true); }} />}
      <ConfirmDialog overlayId="new-bot-here-leave" isOpen={asks} onOpenChange={(open) => { if (!open) answer(false); }} title={title} body={discardText ?? ''} confirmLabel={discardLabel ?? t('ui.close')} onConfirm={() => answer(true)} />
    </section>
  );
}
