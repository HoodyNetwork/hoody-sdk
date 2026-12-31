import { capture, errorInfo } from '@core';
import { showToast } from '@kit';
import type { BoardComputer } from '../computers';
import { browserUp, startBrowser } from './browserStart';
import type { T } from './text';

/** Session picks and ready layouts use the same read before a browser start. `from`: the realm of the press, Check again belongs to it;
 *  who awaits anything before this call gives it along. */
export async function prepareBrowser(c: BoardComputer, session: number, active: () => boolean, t: T, from = capture()) {
  const up = await browserUp(c, session);
  if (!active()) return;
  const label = t('tile.name', { program: 'browser', session });
  if (up === null) showToast({ title: t('browser.readFailed', { name: label }), tone: 'info' });
  if (up === 'down') {
    const result = await startBrowser(c, session, { start: true, showBrowser: true, noViewport: true });
    if (!active()) return;
    if (result !== 'started') {
      const check = { from, label: t('outside.check'), onAction: () => browserUp(c, session).then((u) => u === 'up') };
      if ('pending' in result) showToast({
        title: t('browser.unknown', { name: label }),
        tone: 'unknown' /* noDetails: the browser's start receipt did not arrive */,
        action: check,
      });
      else showToast({ title: t('browser.pickFailed', { name: label }), tone: 'error', details: errorInfo(result.cause), action: check });
    }
  }
}
