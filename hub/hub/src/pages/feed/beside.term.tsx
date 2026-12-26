// The Feed beside a Bot's conversation in the terminal: it is not drawn there, as the page itself (view.term.tsx). This only keeps
// the web's parts out of the terminal's build.
import { createElement, Fragment } from 'react';
import type * as Web from './beside';

export default function Beside(_: Parameters<typeof Web.default>[0]): ReturnType<typeof Web.default> {
  return createElement(Fragment);
}
