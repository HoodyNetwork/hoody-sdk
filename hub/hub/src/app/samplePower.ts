// samplePower: in the sample data a computer that is started really comes up. Every page's sample answers "ok" to a start and goes on
// listing the computer as stopped; here the same rules remember the press: for SAMPLE_START_MS the computer is "starting" and its
// agent does not answer, then it runs. Order and conditions of the rules stay as they are.
import type { FixtureAnswer, FixtureRequest, FixtureRule } from '@core';

export const SAMPLE_START_MS = 6_000;

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function samplePower(rules: readonly FixtureRule[], now: () => number = Date.now): FixtureRule[] {
  const pressed = new Map<string, number>();
  const going = (id: string): boolean => now() - (pressed.get(id) ?? -Infinity) < SAMPLE_START_MS;
  const row = (c: unknown): unknown => {
    const r = record(c);
    return r && typeof r.id === 'string' && pressed.has(r.id) ? { ...r, status: going(r.id) ? 'starting' : 'running' } : c;
  };
  /** The computers in an answer: the list's rows, or the one computer it is about. */
  const seen = (a: FixtureAnswer): FixtureAnswer => {
    const body = record(a.body);
    const data = record(body?.data);
    if (!body || !data || pressed.size === 0) return a;
    return { ...a, body: { ...body, data: Array.isArray(data.computers) ? { ...data, computers: data.computers.map(row) } : row(data) } };
  };
  const said = async (r: FixtureRule, req: FixtureRequest): Promise<FixtureAnswer> => (typeof r.answer === 'function' ? await r.answer(req) : r.answer);
  return rules.map((r) => {
    if (r.socket) return r;
    const { path, method, scope } = r.route;
    if (method === 'POST' && path === '/computers/:id/:op') {
      return { ...r, answer: async (req) => {
        const a = await said(r, req);
        const [id, op] = req.path.split('/').slice(-2);
        if ((a.status ?? 200) < 300 && id) {
          if (op === 'start') pressed.set(id, now());
          else pressed.delete(id);
        }
        return a;
      } };
    }
    if (method === 'GET' && (path === '/computers' || path === '/computers/:id')) return { ...r, answer: async (req) => seen(await said(r, req)) };
    if (scope === 'agent' && path === '/version') return { ...r, answer: async (req) => (going(req.target?.container.id ?? '') ? { status: 502, body: {} } : said(r, req)) };
    return r;
  });
}
