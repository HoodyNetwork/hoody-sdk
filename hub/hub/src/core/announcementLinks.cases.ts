// announcementLinks.cases.ts: test data only (imported by tests, never by the Hub). The case table of Hoody's official
// pages a notice may link to, as the API's own tests list it: what opens, and spellings that must not.
export const OFFICIAL_ACCEPTED = [
  'https://x.com/Hoody_AI',
  'https://t.me/hoody',
  'https://t.me/hoody/1',
  'https://t.me/hoody/1234567890',
  'https://github.com/HoodyNetwork',
] as const;
export const OFFICIAL_REFUSED = [
  // X: only the account page, written exactly.
  'https://x.com/Hoody_AI/', 'https://x.com/Hoody_AI?s=20', 'https://x.com/Hoody_AI#x', 'https://x.com/Hoody_AI/status/1', 'https://x.com/Hoody_AIx',
  'https://x.com/hoody_ai', 'https://X.com/Hoody_AI', 'https://x.com./Hoody_AI', 'https://x.com:443/Hoody_AI', 'https://user@x.com/Hoody_AI',
  'https://www.x.com/Hoody_AI', 'https://mobile.x.com/Hoody_AI', 'https://twitter.com/Hoody_AI', 'https://t.co/abc',
  'https://x.com/i/redirect?url=https://evil.example', 'https://x.com/intent/follow?screen_name=Hoody_AI', 'http://x.com/Hoody_AI', 'https://x.com/someoneelse',
  // Telegram: the chat, or one of its posts.
  'https://t.me/Hoody', 'https://t.me/s/hoody', 'https://t.me/hoody?start=1', 'https://t.me/hoody?startapp=1', 'https://t.me/+abc', 'https://t.me/joinchat/x',
  'https://t.me/share/url?url=https://evil.example', 'https://t.me/iv?url=https://evil.example', 'https://t.me/hoody/0', 'https://t.me/hoody/01',
  'https://t.me/hoody/12345678901', 'https://t.me/hoody/1/2', 'https://t.me/hoody/', 'https://telegram.me/hoody', 'tg://resolve?domain=hoody',
  // GitHub: the organisation page only (its SDK repository has its own rule).
  'https://github.com/HoodyNetwork/', 'https://github.com/HoodyNetwork/other-repo', 'https://github.com/hoodynetwork',
  // Look-alikes, escapes and hidden characters.
  'https://xn--x-1fa.com/Hoody_AI', 'https://х.com/Hoody_AI', 'https://x.com/Hoody_AI%2e', 'https://x.com/Hoody_AI/../Hoody_AI', 'https://x.com\\Hoody_AI',
  'https://x.com/Hoody_AI​', 'https://x.com/Hoody_AI‮', `https://t.me/hoody/${'1'.repeat(500)}`,
] as const;
