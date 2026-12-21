// The fixed set of texts a support reply may carry (written by hand or drafted with an AI), for the tests that pin how a
// reply shows on the web and in the terminal: Markdown marks, addresses, line breaks, other scripts and hostile input.
// `links` is every address the reply shows as a link, in order; nothing else in it may ever be one.

export interface ReplySample {
  readonly name: string;
  readonly body: string;
  readonly links: readonly string[];
}

export const REPLY_SAMPLES: readonly ReplySample[] = [
  { name: 'bold', body: 'This is **bold** and __also bold__.', links: [] },
  { name: 'italic', body: 'This is *italic* and _also italic_.', links: [] },
  { name: 'dash list', body: 'Steps:\n- a\n- b', links: [] },
  { name: 'numbered list', body: 'Steps:\n1. a\n2. b', links: [] },
  { name: 'inline code', body: 'Run `hoody computers list` and send us the output.', links: [] },
  { name: 'fenced code', body: 'Try this:\n```bash\nhoody computers restart --id my-box\n```\nThen tell us.', links: [] },
  { name: 'markdown link', body: 'Read [the guide](https://hoody.com/x) first.', links: ['https://hoody.com/x'] },
  { name: 'bare address', body: 'See https://docs.hoody.com/domains for details.', links: ['https://docs.hoody.com/domains'] },
  { name: 'address in brackets', body: '(see https://docs.hoody.com/domains)', links: ['https://docs.hoody.com/domains'] },
  { name: 'address then a full stop', body: 'Open https://docs.hoody.com/domains.', links: ['https://docs.hoody.com/domains'] },
  { name: 'address with a query', body: 'Open https://hoody.com/pricing?plan=pro to compare.', links: [] },
  {
    name: 'long address',
    body: 'Long: https://docs.hoody.com/foundation/servers/reference/very/long/path/that/keeps/going/on/and/on/for/a/while/index-of-every-thing-you-could-want',
    links: ['https://docs.hoody.com/foundation/servers/reference/very/long/path/that/keeps/going/on/and/on/for/a/while/index-of-every-thing-you-could-want'],
  },
  { name: 'paragraphs', body: 'First paragraph.\n\nSecond paragraph.\nA single break inside it.', links: [] },
  { name: 'heading', body: '## Hi\nThanks for writing.', links: [] },
  { name: 'quote', body: '> You wrote: it hangs\nWe fixed it.', links: [] },
  { name: 'emoji', body: 'Done 🎉 👍🏽 — thanks!', links: [] },
  { name: 'arabic', body: 'مرحبا، لقد أعدنا تشغيل الخادم. يرجى المحاولة مرة أخرى.', links: [] },
  { name: 'arabic with an address', body: 'راجع https://docs.hoody.com/domains من فضلك.', links: ['https://docs.hoody.com/domains'] },
  { name: 'english and arabic lines', body: 'Hello, we restarted it.\nمرحبا، أعدنا تشغيله.', links: [] },
  { name: 'html tags', body: '<b>x</b> stays text', links: [] },
  { name: 'script tag', body: '<script>alert(1)</script>', links: [] },
  { name: 'image with a handler', body: '<img src=x onerror=alert(1)>', links: [] },
  { name: 'markdown javascript link', body: '[x](javascript:alert(1))', links: [] },
  { name: 'bare javascript address', body: 'javascript:alert(2)', links: [] },
  { name: 'data address', body: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==', links: [] },
  { name: 'markdown data link', body: '[y](data:text/html,<script>alert(1)</script>)', links: [] },
];
