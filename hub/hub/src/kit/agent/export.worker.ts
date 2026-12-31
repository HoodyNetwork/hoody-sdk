import { run, type Job } from './exportJob';
import type { Batch } from './exportOutput';

let batch: Batch;
self.onmessage = ({ data }: MessageEvent<{ batch: Batch } | { id: number; job: Job }>) => {
  if ('batch' in data) { batch = data.batch; return; }
  try {
    const result = run(batch, data.job);
    self.postMessage({ id: data.id, result });
  } catch {
    // Keep the batch available if a smaller selection of helpers fits.
    self.postMessage({ id: data.id });
  }
};
