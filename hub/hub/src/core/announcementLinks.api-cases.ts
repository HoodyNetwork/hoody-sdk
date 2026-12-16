/**
 * @file One case table for the notification link rule, the same one the API tests its own rule with, copied
 * as is. Data only: no imports, no tests.
 */

export const OFFICIAL_ACCEPTED: ReadonlyArray<[string, 'X' | 'Telegram' | 'GitHub']> = [
  ['https://x.com/Hoody_AI', 'X'],
  ['https://t.me/hoody', 'Telegram'],
  ['https://t.me/hoody/1', 'Telegram'],
  ['https://t.me/hoody/5', 'Telegram'],
  ['https://t.me/hoody/1234567890', 'Telegram'],
  ['https://t.me/hoody/9999999999', 'Telegram'],
  ['https://github.com/HoodyNetwork', 'GitHub'],
];

export const OFFICIAL_REFUSED: readonly string[] = [
  // Trailing slash, query, fragment, status links, longer names.
  'https://x.com/Hoody_AI/', 'https://x.com/Hoody_AI?s=20', 'https://x.com/Hoody_AI#x', 'https://x.com/Hoody_AI/status/1',
  'https://x.com/Hoody_AI/status/1234567890123456789', 'https://x.com/Hoody_AIx', 'https://x.com/Hoody_AI_',
  // Case and host spelling.
  'https://x.com/hoody_ai', 'https://x.com/HOODY_AI', 'https://X.com/Hoody_AI', 'HTTPS://x.com/Hoody_AI', 'https://x.com./Hoody_AI',
  'https://x.com:443/Hoody_AI', 'https://x.com:8443/Hoody_AI', 'https://user@x.com/Hoody_AI', 'https://user:pw@x.com/Hoody_AI',
  'https://www.x.com/Hoody_AI', 'https://mobile.x.com/Hoody_AI', 'https://twitter.com/Hoody_AI', 'https://www.twitter.com/Hoody_AI',
  'https://t.co/abc', 'https://x.com/i/redirect?url=https://evil.example', 'https://x.com/intent/follow?screen_name=Hoody_AI',
  'http://x.com/Hoody_AI', '//x.com/Hoody_AI', 'x.com/Hoody_AI', 'https://x.com', 'https://x.com/',
  'https://x.com@evil.example/Hoody_AI', 'https://evil.example/x.com/Hoody_AI', 'https://x.com.evil.example/Hoody_AI',
  // Telegram: other chats, previews, deep links, invites, bad post numbers.
  'https://t.me/Hoody', 'https://t.me/HOODY', 'https://t.me/hoody/', 'https://t.me/s/hoody', 'https://t.me/s/hoody/5',
  'https://t.me/hoody?start=1', 'https://t.me/hoody?startapp=1', 'https://t.me/hoody#5', 'https://t.me/+abc', 'https://t.me/joinchat/x',
  'https://t.me/share/url?url=https://evil.example', 'https://t.me/iv?url=https://evil.example', 'https://t.me/hoody/0',
  'https://t.me/hoody/01', 'https://t.me/hoody/12345678901', 'https://t.me/hoody/1/2', 'https://t.me/hoody/5/', 'https://t.me/hoody/-1',
  'https://t.me/hoody/1e3', 'https://t.me/hoody/5?single', 'https://t.me/hoodyx', 'https://t.me/hoody_', 'https://t.me/other',
  'https://telegram.me/hoody', 'https://www.t.me/hoody', 'https://telegram.dog/hoody', 'tg://resolve?domain=hoody', 'https://t.me:443/hoody',
  // GitHub: only the exact organisation page (the SDK repository has its own rule).
  'https://github.com/HoodyNetwork/', 'https://github.com/HoodyNetwork/other', 'https://github.com/hoodynetwork',
  'https://github.com/HoodyNetwork?tab=repositories', 'https://github.com/HoodyNetwork#x', 'https://www.github.com/HoodyNetwork',
  'https://github.com/orgs/HoodyNetwork', 'https://gist.github.com/HoodyNetwork',
  // Look-alikes, escapes, dot segments, backslash, invisible and direction characters, length.
  'https://xn--x-3pb.com/Hoody_AI', 'https://x.com/Hoody_AΙ', 'https://х.com/Hoody_AI', 'https://x.com/%48oody_AI',
  'https://x.com/Hoody%5FAI', 'https://x.com/./Hoody_AI', 'https://x.com/a/../Hoody_AI', 'https://x.com/%2e%2e/Hoody_AI',
  'https://t.me/hoody/%35', 'https://t.me/hoody/./5', 'https://x.com\\Hoody_AI', 'https://x.com/Hoody_AI\\',
  'https://x.com/Hoody_AI​', '​https://x.com/Hoody_AI', 'https://x.com/‮IA_ydooH', 'https://x.com/Hoody_AI⁦',
  ' https://x.com/Hoody_AI', 'https://x.com/Hoody_AI ', 'https://x.com/Hoody_AI\n', '',
  `https://t.me/hoody/${'1'.repeat(10)}${'?'.repeat(0)}x`, `https://x.com/Hoody_AI${'a'.repeat(512 - 'https://x.com/Hoody_AI'.length + 1)}`,
];

/**
 * Two buttons of one notice: every link here is allowed on its own (default host list). A SAME pair goes to one
 * place (scheme and host in any case, a default port and an empty path change nothing; a web link's path, and a Hub
 * path's query and anchor, as the URL parser reads them; a Hub path's path part exactly as written; an empty `?` or `#`
 * on a Hub path is nothing): the API refuses it on write, drops the second link on read, and the Hub and the panel show one
 * button. A DIFFERENT pair is two buttons everywhere.
 */
export const SAME_DESTINATION_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['https://hoody.com/plans', 'https://hoody.com:443/plans'],
  ['https://hoody.com', 'https://hoody.com/'],
  ['https://hoody.com', 'https://hoody.com:443'],
  ['https://HOODY.com/x', 'https://hoody.com/x'],
  ['HTTPS://hoody.com/x', 'https://hoody.com/x'],
  ['Https://Docs.Hoody.Com/guide', 'https://docs.hoody.com/guide'],
  ['https://hoody.com?x=1', 'https://hoody.com/?x=1'],
  ['https://hoody.com:/x', 'https://hoody.com/x'],
  ['https://x.com/Hoody_AI', 'https://x.com/Hoody_AI'],
  ['https://t.me/hoody/5', 'https://t.me/hoody/5'],
  ['/plans', '/plans'],
  ['/plans', '/plans?'],
  ['/plans', '/plans#'],
  ['/billing?view=wallet', '/billing?view=wallet#'],
  // A web link's path is read by the URL parser (`{`, `}` and `"` are escaped there); a Hub path's query and anchor too.
  ['https://hoody.com/{x}', 'https://hoody.com/%7Bx%7D'],
  ['https://hoody.com/"x', 'https://hoody.com/%22x'],
  ['/plans?q="a', '/plans?q=%22a'],
  ['/plans#"a', '/plans#%22a'],
];

export const DIFFERENT_DESTINATION_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['https://hoody.com/plans', 'https://hoody.com/plans/'],
  ['https://hoody.com/Plans', 'https://hoody.com/plans'],
  ['https://hoody.com/x', 'https://www.hoody.com/x'],
  ['https://hoody.com/x?a=1', 'https://hoody.com/x?a=2'],
  ['https://hoody.com/x?a=1', 'https://hoody.com/x?A=1'],
  ['https://hoody.com/x#top', 'https://hoody.com/x'],
  ['/plans', 'https://hoody.com/plans'],
  ['/plans', '/plans/'],
  ['/plans', '/plans#pricing'],
  ['/plans', '/plans?x=1'],
  ['https://t.me/hoody', 'https://t.me/hoody/5'],
  ['https://x.com/Hoody_AI', 'https://t.me/hoody'],
  ['https://x.com/Hoody_AI', 'https://github.com/HoodyNetwork'],
  ['https://github.com/HoodyNetwork', 'https://github.com/HoodyNetwork/hoody-sdk'],
  // A Hub path is kept exactly as written: an escaped spelling of its path is another path.
  ['/plans/{tier}', '/plans/%7Btier%7D'],
  ['/guide/"', '/guide/%22'],
  // The URL parser leaves `{` and `}` as written in a query: two spellings, two places.
  ['/plans?q={a}', '/plans?q=%7Ba%7D'],
];
