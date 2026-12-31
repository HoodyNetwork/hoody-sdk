import { providers } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';

type Catalogue = providers.Catalogue;
type Row = providers.RawModel;

// Extra rows supply names and capabilities. Only the original pair decides readiness.
function join(cat: Catalogue, rows: Row[], gone = cat.gone): Catalogue {
  const bySpec = { ...cat.bySpec };
  const models = [...cat.models];
  for (const row of rows) {
    if (!providers.obj(row) || !providers.str(row.spec) || bySpec[row.spec] || gone?.has(row.spec)) continue;
    models.push(row);
    bySpec[row.spec] = row;
  }
  return { ...cat, models, bySpec, gone };
}

export function useWanted(cat: Catalogue | null, wanted: readonly string[] = []) {
  const [added, setAdded] = useState<{ base: Catalogue; cat: Catalogue }>();
  const key = [...new Set(wanted)].filter((spec) => providers.SPEC_RE.test(spec) && !providers.isClaudeMember(spec) && !providers.isGooglePlan(spec)).join('\n');
  useEffect(() => {
    if (!cat?.model || !key) return;
    let live = true;
    for (const spec of key.split('\n')) {
      if (cat.bySpec[spec] || cat.gone?.has(spec)) continue;
      void cat.model(spec).then((r) => {
        if (!live || (!r.ok && r.err.kind === 'stale')) return;
        const row = r.ok && providers.obj(r.body) ? r.body.model : null;
        if (r.ok ? !providers.obj(row) || row.spec !== spec : r.err.status !== 404) return;
        setAdded((prev) => {
          const base = prev?.base === cat ? prev.cat : cat;
          return { base: cat, cat: r.ok ? join(base, [row as Row]) : join(base, [], new Set(base.gone).add(spec)) };
        });
      });
    }
    return () => { live = false; };
  }, [cat, key]);
  return added?.base === cat ? added.cat : cat;
}

export function useRows(ev: providers.Evidence | null, cat: Catalogue | null) {
  return useMemo(() => {
    if (!cat || ev?.catalogue.state !== 'ok' || ev.catalogue.value.cat === cat) return ev;
    return { ...ev, catalogue: { state: 'ok' as const, value: { ...ev.catalogue.value, cat, sig: providers.catalogueSig(cat) } } };
  }, [ev, cat]);
}

/** null closes the search. An empty provider id asks for all providers. */
export function useMoreModels(cat: Catalogue | null, ids: readonly string[] | null) {
  const more = cat?.more;
  const key = more && ids?.length ? JSON.stringify(ids) : '';
  const [attempt, retry] = useState(0);
  const pressed = useRef(false);
  const [answer, setAnswer] = useState<{ more: Catalogue['more']; key: string; attempt: number; rows: Row[]; err?: providers.Outcome }>();
  useEffect(() => {
    if (!key || !more) return;
    let live = true;
    const fresh = pressed.current;
    pressed.current = false;
    void Promise.all((JSON.parse(key) as string[]).map((id) => more(id || undefined, fresh))).then((results) => {
      if (!live) return;
      const rows = results.flatMap((r) => r.ok ? providers.rows<Row>(r.body, 'models') : []);
      const failed = results.find((r) => !r.ok);
      setAnswer({ more, key, attempt, rows, err: failed?.err });
    });
    return () => { live = false; };
  }, [more, key, attempt]);
  const result = key && answer?.more === more && answer?.key === key && answer.attempt === attempt ? answer : null;
  const expanded = useMemo(() => cat && result ? join(cat, result.rows) : cat, [cat, result]);
  return { cat: expanded, reading: key !== '' && !result, failed: result?.err ?? null, again: () => { pressed.current = true; retry((n) => n + 1); } };
}
