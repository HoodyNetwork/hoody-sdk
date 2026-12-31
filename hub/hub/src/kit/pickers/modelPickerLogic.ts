export type ModelReady = 'ready' | 'needs_key' | 'unknown';

/** One model as a caller hands it to the one model list (core's providers.list rows fit this shape). */
export interface ModelChoice {
  spec: string;
  label: string;
  providerId: string;
  providerLabel: string;
  ready: ModelReady;
  /** claude_code: a model of Claude's plan (core agent choices). */
  source: 'provider' | 'fusion' | 'claude_code';
  recommended?: boolean;
}
