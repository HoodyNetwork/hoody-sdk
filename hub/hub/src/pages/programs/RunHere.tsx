// "Run a program" and "Keep a program running" for another page (links.ts RunHere): the same two windows, over the page that
// mounts them. They read the address (?win=run, ?win=keep) and the current computer; closing them leaves that page as it was.
import { Keep } from './keep/Keep';
import { Run } from './runwin/Run';

export function RunHere() {
  return <><Run /><Keep /></>;
}
