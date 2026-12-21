// AI /models with no computer, while the owner read is still running: the page keeps today's layout, with no
// "Checking" block and no answer's words before the answer; only an answer from the new API changes it.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { answers, buyerFixtures, freeTierRoute, reply } from '@core';
import availability from '../../kit/states/strings.en.json';
import page from './page';
import strings from './strings.en.json';

describe('AI /models while the owner read runs', () => {
  it('shows the no-computer layout and no checking state until the answer', async () => {
    await renderPage(page, {
      path: '/ai/models', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] },
      rules: [reply(freeTierRoute, answers.slow({ data: { gate_enabled: false } }, 600000)), ...buyerFixtures('buyer')],
    });
    await screen.findAllByText(strings['models.title'], { exact: false }, { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 1500));
    // Neither a checking block nor the answer's own words before the answer.
    expect(document.body.textContent).not.toContain(availability['availability.checking']);
    expect(document.body.textContent).not.toContain(availability['availability.unavailable']);
  }, 60000);
});
