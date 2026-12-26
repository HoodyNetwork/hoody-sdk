// The terminal a plan's sign-in runs in, drawn as a Board tile of it: the Hub's palette, no terminal toolbar, the Board's sandbox
// (a link the program prints opens a new tab). It may read this device's clipboard (paste into it) only when the
// platform says the computer's project is the signed-in account's own; the frame is drawn again when that answer comes.
import { useOwnProject } from '@core';
import type { PlanScreen as Screen } from '@kit';
import type { ComponentProps } from 'react';
import { useInlineProgramUrls } from '../links';
import { Frame } from './Frame';

const noop = () => undefined;

export function PlanScreen({ term, target, title }: ComponentProps<Screen>) {
  const urls = useInlineProgramUrls('terminal', term, target);
  const own = useOwnProject(target.project.id) === true;
  if (!urls) return null;
  // Keyed on the grant: a frame's allow list counts only when it loads.
  return <Frame key={own ? 'own' : 'other'} src={urls.url} title={title} clipboardRead={own} inTabOrder onState={noop} register={noop} />;
}
