// An older notice opened, followed to another page, and Back: the notice is open again. Opening it marked it read, and the page
// lists only the newest 100 read ones, so it is in no list any more. It is marked read once, never again on the way back.
import { beforeEach, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, notificationSummaryRoute, reply } from '@core';
import { routes } from './data';
import page from './page';

const T = { timeout: 10000 };
const id = (k: number) => `4f${String(k).padStart(22, '0')}`;
const OLD = id(250);
const marks: string[] = [];
// 300 notices, newest first, one an hour: all read but the 250th, which waits for the person.
const all = Array.from({ length: 300 }, (_, k) => ({
  id: id(k), title: k === 250 ? 'Server in hold: action required' : `Notice ${k}`, message: k === 250 ? 'Renew it or its data is deleted.' : 'x',
  severity: k === 250 ? 'WARNING' : 'INFO', type: 'STATUS_UPDATE', created_at: new Date(Date.now() - k * 3_600_000).toISOString(),
}));
const isRead = (n: { id: string }) => n.id !== OLD || marks.includes(n.id);
const rules = [
  reply(routes.list, (req) => {
    const read = req.query.unread_only !== 'true';
    const box = all.filter((n) => isRead(n) === read);
    return answers.ok({ data: box.slice(0, Number(req.query.limit)).map((n) => ({ ...n, is_read: read })), pagination: { total: box.length, totalPages: Math.ceil(box.length / 100) } });
  }),
  reply(notificationSummaryRoute, () => answers.ok({ data: { unread_count: marks.length ? 0 : 1, is_capped: false, unread_cap: 99, latest_id: id(0), latest_created_at: all[0]!.created_at, poll_interval_seconds: 300 } })),
  reply(routes.markRead, (req) => { marks.push(/\/notifications\/([^/]+)\/read/.exec(req.path)![1]!); return answers.ok({ ok: true }); }),
];
beforeEach(() => { marks.length = 0; });

it('Back to an older notice that was opened and followed shows it again', async () => {
  const { router } = await renderPage(page, { state: 'many', path: '/notifications', rules });
  // It needs the person, so it stands above the list; its name opens it.
  await userEvent.click(await screen.findByRole('link', { name: /server in hold: action required/i }, T));
  expect(await screen.findByRole('heading', { name: /server in hold: action required/i }, T)).toBeInTheDocument();
  await waitFor(() => expect(marks).toEqual([OLD]));
  await act(async () => { await router.navigate({ href: '/computers/servers' } as never); });
  await waitFor(() => expect(screen.queryByRole('table')).toBeNull(), T);
  await act(async () => { router.history.back(); });
  await screen.findByRole('row', { name: /Notice 0/ }, T);
  expect(router.state.location.href).toContain(OLD);
  expect(await screen.findByRole('heading', { name: /server in hold: action required/i }, T)).toBeInTheDocument();
  expect(screen.getByText('Renew it or its data is deleted.')).toBeInTheDocument();
  expect(marks).toEqual([OLD]);
}, 60000);
