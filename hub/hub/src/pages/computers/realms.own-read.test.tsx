// Save's check of a computer's realms (data.ts readRealmIds with `own`) sends its own request after the press: it never
// takes the answer of a read already out (a hold check, or an earlier opening of the drawer), whose set may predate a
// change made since. A plain read-back still joins one already out.
import { answers, bootFixtureCore, queryClient, reply } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { readRealmIds } from './data';
import { routes } from './routes';

const C = 'c'.repeat(24);
const OLD = ['a'.repeat(24)];
const NEW = ['a'.repeat(24), 'b'.repeat(24)];
const st = { realms: OLD, delay: 0, sent: 0 };

beforeEach(() => {
  st.realms = OLD; st.delay = 0; st.sent = 0;
  bootFixtureCore({ rules: [reply(routes.read, () => { st.sent += 1; return answers.ok({ data: { id: C, realm_ids: st.realms } }, st.delay); })] });
  queryClient.clear();
});

describe("Save's realm check", () => {
  it('sends its own request while an older read is out, and answers what the API holds now', async () => {
    st.delay = 300;
    const older = readRealmIds(C);
    await new Promise((r) => setTimeout(r, 20));
    // A realm is added after the older read went out; Save is pressed now.
    st.realms = NEW; st.delay = 0;
    const save = await readRealmIds(C, { own: true });
    expect(save).toEqual(NEW);
    expect(st.sent).toBe(2);
    // The older read gets no answer it could take for a fresh one.
    expect(await older).toBeNull();
  });
  it('a plain read-back joins the read already out', async () => {
    st.delay = 200;
    const first = readRealmIds(C);
    await new Promise((r) => setTimeout(r, 20));
    st.realms = NEW;
    const joined = await readRealmIds(C);
    expect(joined).toEqual(OLD);
    expect(await first).toEqual(OLD);
    expect(st.sent).toBe(1);
  });
});
