// A provider key write sent and answered 503 is an unknown outcome to the person: the AI tab shows "This may have
// gone through" (err.notConfirmed), never "The computer could not save this" (err.store), whatever the 503's body
// names. Driven through core's real provider call and the tab's own error words.
import { describe, expect, it } from 'vitest';
import { providers } from '@core';
import { boot, onFetch, R1 } from '@core/test/env';
import { errorText } from './words';

describe('a sent provider key write answered 503', () => {
  it('reads as may-have-gone-through, also when the body says store_failed', async () => {
    boot({ realm: R1 });
    for (const body of [{ error: 'store_failed', message: 'x' }, {}]) {
      onFetch(() => ({ status: 503, body }));
      const r = await providers.providersApi().keyPut('anthropic', { api_key: 'sk-test', check: true });
      expect(r.ok).toBe(false);
      if (r.ok) continue;
      expect(errorText(r.err, { write: true }).key).toBe('err.notConfirmed');
    }
  });
});
