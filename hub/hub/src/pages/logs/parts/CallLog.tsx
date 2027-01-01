// Logs of the scheduled web requests: which one, and its runs with what came back (kit/webcalls). They are no lines of the logs
// program, so they have no filters, no Live and no Explain: a source of its own that takes the place of the lines.
import { usePageShortcuts, useStrings, WebCallArea, type WebCallReads, webCallStrings as callStrings, type WebRequests, webRequestsOf } from '@kit';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import type { LogsApi } from '../api';
import { HubLogsScrub } from '../scrub';
import { ThingHead } from './Thing';

const CURL = '/api/v1/curl';

export interface CallLogProps {
  api: LogsApi;
  /** The schedule in the address; undefined: the first one of the computer. */
  call: string | undefined;
  /** The page's source list. */
  source: ReactNode;
  refreshLabel: string;
  onCall: (id: string) => void;
  onBack?: (() => void) | undefined;
  onAll: () => void;
}

export function CallLog({ api, call, source, refreshLabel, onCall, onBack, onAll }: CallLogProps) {
  const t = useStrings(callStrings);
  const [tick, setTick] = useState(0);
  const [list, setList] = useState<WebRequests>('busy');
  useEffect(() => {
    const ac = new AbortController();
    setList((l) => (Array.isArray(l) ? l : 'busy'));
    api.kit('curl', `${CURL}/schedule`, { signal: ac.signal }).then(
      (raw) => { if (!ac.signal.aborted) setList(webRequestsOf(raw)); },
      (error: unknown) => { if (!ac.signal.aborted) setList({ error }); },
    );
    return () => ac.abort();
  }, [api, tick]);
  const reads = useMemo((): WebCallReads => ({
    runs: (schedule, limit, signal) => api.kit('curl', `${CURL}/jobs?schedule_id=${encodeURIComponent(schedule)}&page=1&limit=${limit}`, { signal }),
    job: (id, signal) => api.kit('curl', `${CURL}/jobs/${encodeURIComponent(id)}`, { signal }),
    mask: () => Promise.resolve(HubLogsScrub.stripSnapshot),
  }), [api]);
  const all = Array.isArray(list) ? list : [];
  const shown = call ?? all[0]?.id;
  // A deleted schedule's runs are still kept for a while: its link opens them, without its name.
  const name = all.find((r) => r.id === shown)?.name ?? t('pick');
  const refresh = () => setTick((n) => n + 1);
  usePageShortcuts([{ key: 'r', label: refreshLabel, run: refresh }]);
  return (
    <>
      {call !== undefined && onBack && <ThingHead name={name} onBack={onBack} onAll={onAll} />}
      <WebCallArea list={list} shown={shown} onShow={onCall} reads={reads} tick={tick} refreshLabel={refreshLabel} onRefresh={refresh}>
        {source}
      </WebCallArea>
    </>
  );
}
