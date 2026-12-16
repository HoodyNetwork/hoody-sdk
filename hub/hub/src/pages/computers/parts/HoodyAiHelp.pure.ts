// The Hoody AI endpoint a computer's programs call, as the explainer shows it (HoodyAiHelp.tsx). Pure: no React, no page.
//   - The AI service sits beside the Hub's own API host (kit platformHosts): api.<domain> gives ai.<domain>; any other
//     host, or none, gives ai.hoody.com.
//   - The key is not a secret: any value starting with `computer-` (the service knows the computer by its address).
//   - The example names the free model by the id the Hub shows for it everywhere else (core providers FREE).
import type { PlatformHosts } from '@kit/pure';

/** The Hub's API host, its domain captured. */
const PLATFORM_API_HOST = /^api\.(hoody\.[a-z]{2,})$/;

/** The key a program sends: any value starting with this works. */
export const HOODY_AI_KEY_PREFIX = 'computer-';
/** The example key shown. */
export const HOODY_AI_EXAMPLE_KEY = 'computer-dev';

/** ai.<domain> beside the Hub's API host; ai.hoody.com for any other host. */
export function hoodyAiHost(hosts: Pick<PlatformHosts, 'api'>): string {
  const platform = PLATFORM_API_HOST.exec(hosts.api.toLowerCase())?.[1];
  return 'ai.' + (platform ?? 'hoody.com');
}

/** The base URL an OpenAI-compatible client is given. */
export function hoodyAiBaseUrl(hosts: Pick<PlatformHosts, 'api'>): string {
  return `https://${hoodyAiHost(hosts)}/api/v1`;
}

/** A first request, to paste into the computer's terminal. */
export function hoodyAiCurl(base: string, model: string): string {
  // Spaced as a person writes it, so a narrow box wraps it between fields.
  const body = `{"model": ${JSON.stringify(model)}, "messages": [{"role": "user", "content": "Say hello"}]}`;
  return [
    `curl ${base}/chat/completions \\`,
    `  -H "Authorization: Bearer ${HOODY_AI_EXAMPLE_KEY}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '${body}'`,
  ].join('\n');
}
