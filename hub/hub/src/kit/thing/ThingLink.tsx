// A thing's name as a link to it. A computer's card and menu come from the computers the shell has listed, whatever the page itself
// knows of it, so a computer has the same places on every page.
import { computerByHandle } from '@core';
import { useShellData } from '../../shell/context';
import { useComputerThing } from './computerThing';
import { NameLink, type ThingLinkProps } from './Thing';

/** The computer an address of its page names. */
const selOf = (href = ''): string | null => new URLSearchParams(href.split('#')[0]!.split('?')[1] ?? '').get('sel');

function ComputerName({ href, children, sign, inText, dots, ...own }: ThingLinkProps) {
  const { computers } = useShellData();
  const thingOf = useComputerThing();
  const listed = computerByHandle(computers, selOf(href));
  // What the page knows of it counts only for one the list does not hold (yet): never for one that is being deleted.
  const thing = listed ? thingOf(listed) ?? { kind: own.kind } : own;
  return <NameLink {...thing} name={own.name} {...{ href, children, sign, inText, dots }} />;
}

/** A thing's name: a link to it, with its card on hover and on keyboard focus. */
export function ThingLink(props: ThingLinkProps) {
  return props.kind === 'computer' && props.href ? <ComputerName {...props} /> : <NameLink {...props} />;
}
