import { copyText } from '../data/Ids';
import { localWriter, type run, type Job } from './exportJob';
import type { Batch } from './exportOutput';

type Result = ReturnType<typeof run>;
export function writer(batch: Batch, signal: AbortSignal): (job: Job) => Promise<Result> {
  const local = localWriter(batch, signal);
  if (typeof Worker === 'undefined') return local;
  let worker: Worker;
  // A file of the Hub's own, never `?worker&inline`: the page's worker-src is 'self', which refuses a blob: worker. The one-file
  // Hub puts its inline form here (vite.single.config.mts).
  try { worker = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module', name: 'hub-export' }); } catch { return local; }
  let seq = 0;
  const pending = new Map<number, { job: Job; resolve: (value: Result | Promise<Result>) => void; reject: () => void }>();
  let failed = false;
  function stop() {
    worker.terminate();
    for (const call of pending.values()) {
      if (signal.aborted) call.reject();
      else call.resolve(local(call.job));
    }
    pending.clear();
  }
  signal.addEventListener('abort', stop, { once: true });
  worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: Result }>) => {
    const call = pending.get(data.id);
    if (data.result === undefined) call?.reject();
    else call?.resolve(data.result);
    pending.delete(data.id);
  };
  worker.onerror = () => { failed = true; stop(); };
  try { worker.postMessage({ batch }); } catch { stop(); return local; }
  return job => failed ? local(job) : new Promise<Result>((resolve, reject) => {
    signal.throwIfAborted();
    pending.set(++seq, { job, resolve, reject });
    worker.postMessage({ id: seq, job });
  });
}

export const canSave: boolean = true;
export const copyLimit: number = 16 * 1024 * 1024;
export const copyAll = (text: string) => copyText(text, true);
export function download(name: string, data: string | Uint8Array) {
  const file = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], {
    type: typeof data === 'string' ? 'text/plain;charset=utf-8' : 'application/zip',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.hidden = true;
  document.body.appendChild(a);
  try { a.click(); } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
}
