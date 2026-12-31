// The one "this page needs a running computer" state: no computer chosen, the chosen one is
// stopped, or reading it failed. Pages that work on the current computer (programs, schedules, apps,
// logs, scripts) render this instead of hand-rolling the three states, so the words, the layout (the
// page's own header in a PageFrame, the state centred under it) and the way out match.
// Open Computers goes through the page links: while this load hides Computers there is no button,
// never a dead route. The states and their words live in ComputerRequired.shared.tsx (the terminal
// draws the same ones, ComputerRequired.term.tsx).
import { useLayoutEffect, useRef } from 'react';
import { useRouter } from '@tanstack/react-router';
import { PageFrame } from '@kit/layouts/Layouts';
import { PageHeader, PrimaryButton } from '@kit/layouts/PageHeader';
import { LookPage, PageLead } from '@kit/look';
import { windowArea, windowAreas } from '@kit/overlays/windowAreas';
import { type ComputerRequiredProps, useComputerRequiredContent } from './ComputerRequired.shared';
import { focusPage } from './focusPage';

export type { ComputerRequiredProps } from './ComputerRequired.shared';

/** The page behind this state opens by itself once a starting computer runs. A focus that stood here (on Open Computers, a
 *  header button) goes with it, and the keyboard would start again at the top of the Hub: it moves to the page's title. */
function useFocusStaysOnPage(starting: boolean): void {
  const waits = useRef(starting);
  waits.current = starting;
  useLayoutEffect(() => () => {
    if (!waits.current) return;
    const held = document.activeElement;
    if (!(held instanceof HTMLElement) || held === document.body || !held.closest('#hub-main')) return;
    // After the new page is in: only a focus that went with this one, and that nothing took since, is moved.
    setTimeout(() => {
      if (!held.isConnected && (document.activeElement === null || document.activeElement === document.body)) focusPage();
    }, 0);
  }, []);
}

/** Offers the available ways to choose or obtain a computer for the page. */
export function ComputerRequired(props: ComputerRequiredProps) {
  const { top, className } = props;
  const content = useComputerRequiredContent(props);
  const pathname = useRouter({ warn: false })?.state.location.pathname ?? '';
  useFocusStaysOnPage(props.state === 'stopped' && props.lifecycle === 'starting');
  if (props.inline) {
    return (
      <div {...(className ? { className } : {})}>
        {top}
        {content}
      </div>
    );
  }
  const { title, subtitle, actions, menu, primary, primaryQuiet, ...rest } = props.header;
  // The head every page has now: its sign and its name at 24 px. A header that says more than that keeps its own.
  if (typeof title === 'string' && (subtitle === undefined || typeof subtitle === 'string') && Object.values(rest).every((v) => v === undefined || v === false)) {
    return (
      <LookPage {...(className ? { className } : {})}>
        <PageLead
          title={title}
          sign={windowAreas[windowArea(pathname)][2]}
          why={subtitle}
          more={actions || menu ? <>{actions}{menu}</> : undefined}
          action={primary ? <PrimaryButton action={primary} quiet={primaryQuiet ?? false} /> : undefined}
        />
        {top}
        {content}
      </LookPage>
    );
  }
  return (
    <PageFrame {...(className ? { className } : {})}>
      <PageHeader {...props.header} />
      {top}
      {content}
    </PageFrame>
  );
}
