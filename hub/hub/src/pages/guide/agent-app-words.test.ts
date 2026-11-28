// Vitest: the Chat apps door points to the Hub's own Bots page (its Chat apps tab), never to the agent's own app: the
// Hub links to no agent page.
import { describe, expect, it } from 'vitest';
import strings from './strings.en.json';

describe('Guide strings send Chat apps to the Bots page', () => {
  it('agent_app_words_guide_chat_door', () => {
    expect(strings['door.chat.note']).toMatch(/^On the Bots page, /);
    expect(strings['door.chat.note']).not.toMatch(/Agent app/);
    expect(strings['door.chat.path']).toMatch(/^Bots → /);
  });
});
