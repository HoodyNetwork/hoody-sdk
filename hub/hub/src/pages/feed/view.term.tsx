// The Feed in the terminal: it is not drawn there. Its manifest hands it to the browser (page.ts `handoff`), so the shell
// shows the sentence and the link, and this view is never seen. It only keeps the web's view out of the terminal's build.
import { createElement, Fragment } from 'react';
import type * as Web from './view';

export default function FeedPage(): ReturnType<typeof Web.default> {
  return createElement(Fragment);
}
