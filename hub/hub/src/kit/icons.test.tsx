// The Hub's page icons are the Hoody brand set (the website's 16 px icons, filled with the
// current text colour, so they follow the theme); action icons stay the kit's 24-grid outlines.
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Icon, ICON_NAMES, type IconName } from './icons';
import { providerLogo } from './pickers/providerLogos';

// The Bots icon keeps its source's 24 grid (the website's sprite); every other page icon is on the 16 grid.
const BOTS: IconName = 'hoody-bots';
const brand = ICON_NAMES.filter((n) => n.startsWith('hoody-'));
const brand16 = brand.filter((n) => n !== BOTS);
const svgOf = (name: IconName) => {
  const { container } = render(<Icon name={name} />);
  return container.querySelector('svg')!;
};

describe('the brand icon group', () => {
  it('holds the twenty page icons', () => {
    expect([...brand].sort()).toEqual(
      [
        'hoody-account', 'hoody-ai', 'hoody-ai-agent', 'hoody-api', 'hoody-balance', 'hoody-bots', 'hoody-canvas', 'hoody-code', 'hoody-cron',
        'hoody-docs', 'hoody-kit', 'hoody-logs', 'hoody-marketplace', 'hoody-network', 'hoody-notes', 'hoody-notifications',
        'hoody-overview', 'hoody-private-key', 'hoody-services', 'hoody-virtual-server',
      ].sort(),
    );
  });

  it.each(brand)('%s is drawn on its grid (16; the Bots icon 24) and filled with the current colour, never a fixed one', (name) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('viewBox')).toBe(name === BOTS ? '0 0 24 24' : '0 0 16 16');
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('class')).not.toMatch(/\bstroke\b/);
    const shapes = svg.querySelectorAll('path');
    expect(shapes.length).toBeGreaterThan(0);
    for (const p of shapes) {
      expect(p.getAttribute('fill')).toBeNull();
      expect(p.getAttribute('stroke')).toBeNull();
      expect(p.getAttribute('d')).toMatch(/^M/);
    }
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}|clip/i);
  });

  it.each(brand)('%s is decorative unless labelled', (name) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
  });

  // Each icon keeps every shape of its source file (one path per black shape; the mark is one evenodd path).
  it('every source shape is kept', () => {
    const counts: Record<string, number> = { 'hoody-services': 4, 'hoody-ai': 5, 'hoody-code': 3, 'hoody-docs': 6, 'hoody-virtual-server': 2 };
    for (const name of brand) expect([name, svgOf(name).querySelectorAll('path').length]).toEqual([name, counts[name] ?? 1]);
  });

  it('the Bots icon is the website\'s Bots icon: a filled square with a "b" cut out, its source path unchanged', () => {
    expect(brand16).not.toContain(BOTS);
    const svg = svgOf(BOTS);
    const paths = svg.querySelectorAll('path');
    expect(paths.length).toBe(1);
    expect(paths[0]!.getAttribute('fill-rule')).toBe('evenodd');
    expect(paths[0]!.getAttribute('d')).toBe('M0 0H24V24H0ZM17 20H7V17H17V20ZM7 10H17V13H7V17H4V4H7V10ZM20 17H17V13H20V17Z');
    // Agents keep the Hoody mark: the two icons never draw the same shape.
    expect(paths[0]!.getAttribute('d')).not.toBe(svgOf('hoody-ai-agent').querySelector('path')!.getAttribute('d'));
  });

  it('the Hoody mark (Agents) is the square with its five parts cut out', () => {
    const p = svgOf('hoody-ai-agent').querySelector('path')!;
    expect(p.getAttribute('fill-rule')).toBe('evenodd');
    expect(p.getAttribute('d')).toBe('M0 0h16v16H0zM14 2H12V9H14V2ZM4 2H2V9H4V2ZM12 11V9H4V11H12ZM4 11H2V14H4V11ZM14 11H12V14H14V11Z');
  });

  it('the bell keeps its hollow (evenodd) and the docs badge its turned bar', () => {
    expect(svgOf('hoody-notifications').querySelector('path')!.getAttribute('fill-rule')).toBe('evenodd');
    const docs = Array.from(svgOf('hoody-docs').querySelectorAll('path')).map((p) => p.getAttribute('d'));
    expect(docs).toContain('M8 11h6v2H8z');
  });
});

describe('the GitHub mark', () => {
  it('is GitHub\'s own 16-grid mark, filled with the current colour and decorative unless labelled', () => {
    const svg = svgOf('github');
    expect(svg.getAttribute('viewBox')).toBe('0 0 16 16');
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const paths = svg.querySelectorAll('path');
    expect(paths.length).toBe(1);
    expect(paths[0]!.getAttribute('fill')).toBeNull();
    // Primer Octicons 19.42.0 mark-github-16.svg: start and end of the official path, unchanged.
    expect(paths[0]!.getAttribute('d')).toMatch(/^M6\.766 11\.328c-2\.063-\.25-3\.516-1\.734-3\.516-3\.656 .*\.266-\.265\.47-\.5\.657-\.656$/);
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}/i);
  });
});

// The chat apps' own marks, unchanged, each on its source's own grid and filled with the current colour.
describe('the chat app marks', () => {
  const marks: [IconName, string, RegExp, number][] = [
    // Simple Icons 16.15.0 telegram.svg (CC0-1.0): the circle with the plane cut out, one path.
    ['telegram', '0 0 24 24', /^M11\.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 .*-1\.627 4\.476-1\.635z$/, 1],
    // Simple Icons 16.15.0 discord.svg (CC0-1.0): the Clyde mark, one path.
    ['discord', '0 0 24 24', /^M20\.317 4\.3698a19\.7913 19\.7913 0 00-4\.8851-1\.5152.*1\.3332-\.946 2\.4189-2\.1568 2\.4189Z$/, 1],
    // Slack's own mark (Slack brand assets, as on the Hoody website): its four parts.
    ['slack', '0 0 127 127', /^M27\.2 80c0 7\.3-5\.9 13\.2-13\.2 13\.2/, 4],
  ];
  it.each(marks)('%s keeps its source grid and every shape, and takes the current colour', (name, box, start, count) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('viewBox')).toBe(box);
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const paths = svg.querySelectorAll('path');
    expect(paths.length).toBe(count);
    expect(paths[0]!.getAttribute('d')).toMatch(start);
    for (const p of paths) expect(p.getAttribute('fill')).toBeNull();
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}|clip/i);
  });

  // Every path compared in full with its source file (Simple Icons 16.15.0 telegram.svg and discord.svg; the Hoody website's Slack mark).
  const SOURCE: Record<'telegram' | 'discord' | 'slack', string[]> = {
    telegram: [
      'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z',
    ],
    discord: [
      'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z',
    ],
    slack: [
      'M27.2 80c0 7.3-5.9 13.2-13.2 13.2C6.7 93.2.8 87.3.8 80c0-7.3 5.9-13.2 13.2-13.2h13.2V80zm6.6 0c0-7.3 5.9-13.2 13.2-13.2 7.3 0 13.2 5.9 13.2 13.2v33c0 7.3-5.9 13.2-13.2 13.2-7.3 0-13.2-5.9-13.2-13.2V80z',
      'M47 27c-7.3 0-13.2-5.9-13.2-13.2C33.8 6.5 39.7.6 47 .6c7.3 0 13.2 5.9 13.2 13.2V27H47zm0 6.7c7.3 0 13.2 5.9 13.2 13.2 0 7.3-5.9 13.2-13.2 13.2H13.9C6.6 60.1.7 54.2.7 46.9c0-7.3 5.9-13.2 13.2-13.2H47z',
      'M99.9 46.9c0-7.3 5.9-13.2 13.2-13.2 7.3 0 13.2 5.9 13.2 13.2 0 7.3-5.9 13.2-13.2 13.2H99.9V46.9zm-6.6 0c0 7.3-5.9 13.2-13.2 13.2-7.3 0-13.2-5.9-13.2-13.2V13.8C66.9 6.5 72.8.6 80.1.6c7.3 0 13.2 5.9 13.2 13.2v33.1z',
      'M80.1 99.8c7.3 0 13.2 5.9 13.2 13.2 0 7.3-5.9 13.2-13.2 13.2-7.3 0-13.2-5.9-13.2-13.2V99.8h13.2zm0-6.6c-7.3 0-13.2-5.9-13.2-13.2 0-7.3 5.9-13.2 13.2-13.2h33.1c7.3 0 13.2 5.9 13.2 13.2 0 7.3-5.9 13.2-13.2 13.2H80.1z',
    ],
  };
  it.each(Object.keys(SOURCE) as ('telegram' | 'discord' | 'slack')[])('%s keeps every path of its source, unchanged and in order', (name) => {
    expect(Array.from(svgOf(name).querySelectorAll('path')).map((p) => p.getAttribute('d'))).toEqual(SOURCE[name]);
  });

  it('a label names a mark for a page that shows it alone', () => {
    const { getByRole } = render(<Icon name="telegram" label="Telegram" />);
    expect(getByRole('img', { name: 'Telegram' })).toBeInTheDocument();
  });
});

// The coding agents' own marks, unchanged, each on its source's own grid and filled with the current colour.
describe('the coding agent marks', () => {
  // Every path compared in full with its source file.
  const SOURCE: Record<'claude' | 'openai' | 'gemini' | 'opencode', { box: string; d: string[] }> = {
    // Simple Icons 16.15.0 claude.svg (CC0-1.0).
    claude: { box: '0 0 24 24', d: ['m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z'] },
    // Simple Icons 13.21.0 openai.svg (CC0-1.0).
    openai: { box: '0 0 24 24', d: ['M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z'] },
    // Simple Icons 16.15.0 googlegemini.svg (CC0-1.0).
    gemini: { box: '0 0 24 24', d: ['M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81'] },
    // sst/opencode packages/ui/src/assets/favicon/favicon.svg (MIT): the frame (evenodd) and the inner block, on its 512
    // grid, the view cut to the mark.
    opencode: { box: '96 96 320 320', d: ['M384 416H128V96H384V416ZM320 160H192V352H320V160Z', 'M320 224V352H192V224H320Z'] },
  };
  it.each(Object.keys(SOURCE) as (keyof typeof SOURCE)[])('%s keeps its source grid and every path, unchanged, and takes the current colour', (name) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('viewBox')).toBe(SOURCE[name].box);
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const paths = Array.from(svg.querySelectorAll('path'));
    expect(paths.map((p) => p.getAttribute('d'))).toEqual(SOURCE[name].d);
    for (const p of paths) expect(p.getAttribute('fill')).toBeNull();
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}|clip/i);
  });

  it('OpenCode keeps its two tones in one colour: the frame cut out (evenodd), the inner block at half strength', () => {
    const [frame, inner] = Array.from(svgOf('opencode').querySelectorAll('path'));
    expect(frame!.getAttribute('fill-rule')).toBe('evenodd');
    expect(frame!.getAttribute('opacity')).toBeNull();
    expect(inner!.getAttribute('opacity')).toBe('0.5');
  });
});

// Hoody's own programs: the website's official kit marks, each on its source's own grid, filled with the current colour.
describe('the marks of Hoody\'s programs', () => {
  const GRID: Partial<Record<IconName, string>> = {
    agent: '2 2 24 24', terminal: '0 0 32 32', display: '0 0 32 32', browser: '0 0 32 32', logs: '0 0 32 32',
    'kit-files': '0 0 32 32', 'kit-code': '0 0 32 32', 'kit-notes': '0 0 32 32', 'kit-sqlite': '0 0 32 32', 'kit-exec': '0 0 32 32',
    'kit-cron': '0 0 32 32', 'kit-curl': '0 0 32 32', 'kit-daemon': '0 0 32 32', 'kit-tunnel': '0 0 24 24', 'kit-pipe': '0 0 32 32',
    'kit-vm': '0 0 32 32', 'kit-notifications': '0 0 32 32', 'kit-run': '0 0 32 32', 'kit-watch': '0 0 32 32', 'kit-egress': '0 0 24 24',
  };
  const marks = Object.keys(GRID) as IconName[];

  it('are the twenty of the website, and every kit-* name is one of them', () => {
    expect(marks).toHaveLength(20);
    expect(ICON_NAMES.filter((n) => n.startsWith('kit-'))).toEqual(marks.filter((n) => n.startsWith('kit-')));
  });

  it.each(marks)('%s keeps its source grid and takes the current colour', (name) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('viewBox')).toBe(GRID[name]);
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('class')).not.toMatch(/\bstroke\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const shapes = Array.from(svg.querySelectorAll('path, rect'));
    expect(shapes.length).toBeGreaterThan(0);
    for (const p of shapes) {
      expect(p.getAttribute('fill')).toBeNull();
      expect(p.getAttribute('stroke')).toBeNull();
    }
    // Two marks are lines in the source, on one group: in the current colour too.
    for (const g of Array.from(svg.querySelectorAll('g'))) expect(g.getAttribute('stroke')).toBe('currentColor');
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}|clip/i);
  });

  it('a mark that fills its box has a margin beside the line icons; the page Files is the same mark at full size', () => {
    const margin = (name: IconName) => /\bmargin\b/.test(svgOf(name).getAttribute('class')!);
    expect(marks.filter((n) => !margin(n))).toEqual(['agent', 'logs', 'kit-tunnel', 'kit-pipe', 'kit-vm', 'kit-run', 'kit-watch', 'kit-egress']);
    expect(ICON_NAMES.filter((n) => margin(n) && !marks.includes(n))).toEqual([]);
    expect(svgOf('page-files').innerHTML).toBe(svgOf('kit-files').innerHTML);
  });

  it('a program is never drawn like the thing it works with', () => {
    const drawing = (name: IconName) => svgOf(name).innerHTML;
    const things: [IconName, IconName][] = [['kit-files', 'files'], ['kit-notes', 'notes'], ['kit-sqlite', 'database'], ['kit-code', 'file-code'], ['kit-notifications', 'bell'], ['kit-watch', 'eye'], ['browser', 'globe']];
    for (const [program, thing] of things) expect([program, drawing(program) === drawing(thing)]).toEqual([program, false]);
    expect(new Set(marks.map(drawing)).size).toBe(marks.length);
  });
});

// The sign-in providers' marks on the one-file Hub's "Continue with …" buttons: GitHub's Octicon (above) and Google's
// mark, the same source path the AI provider list draws (providerLogos.ts), on its own 24 grid, in the current colour.
describe('the Google mark', () => {
  it('is Simple Icons 16.37.0 google.svg unchanged, the same path as the provider list, in the current colour', () => {
    const svg = svgOf('google');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    const paths = Array.from(svg.querySelectorAll('path'));
    expect(paths.map((p) => p.getAttribute('d'))).toEqual([providerLogo('google')!.paths[0]!.d]);
    expect(paths[0]!.getAttribute('d')).toMatch(/^M12\.48 10\.92v3\.28h7\.84/);
    for (const p of paths) expect(p.getAttribute('fill')).toBeNull();
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}|clip/i);
  });
});

// The mark of the network at x.com. Its name and its shape are not the close sign's (`x`, a stroke icon).
describe('the X mark', () => {
  it('is Simple Icons 16.15.0 x.svg unchanged, in the current colour, and never the close sign', () => {
    const svg = svgOf('x-com');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const paths = Array.from(svg.querySelectorAll('path'));
    expect(paths.map((p) => p.getAttribute('d'))).toEqual([
      'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z',
    ]);
    expect(paths[0]!.getAttribute('fill')).toBeNull();
    expect(svgOf('x').getAttribute('class')).toMatch(/\bstroke\b/);
    expect(svgOf('x').querySelector('path')!.getAttribute('d')).not.toBe(paths[0]!.getAttribute('d'));
  });
});

describe('action icons stay outlines', () => {
  it.each(['plus', 'x', 'check', 'search', 'chevron-down', 'trash', 'copy', 'database'] as IconName[])('%s keeps the 24-grid stroke', (name) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('class')).toMatch(/\bstroke\b/);
    expect(svg.childElementCount).toBeGreaterThan(0); // an unknown name draws an empty svg
  });

  // One hand: straight lines 2 wide with square ends and mitred corners. A round shape is drawn with corners cut at 45
  // degrees, so no outline holds a curve.
  it('every outline is made of straight lines', () => {
    const outlines = ICON_NAMES.map((name) => [name, svgOf(name)] as const).filter(([, svg]) => /\bstroke\b/.test(svg.getAttribute('class') ?? ''));
    expect(outlines.length).toBeGreaterThan(90);
    const curved = outlines.filter(([, svg]) => svg.querySelector('circle, ellipse') !== null || Array.from(svg.querySelectorAll('path')).some((p) => /[aAcCsSqQtT]/.test(p.getAttribute('d') ?? '')));
    expect(curved.map(([name]) => name)).toEqual([]);
  });

  it('the line is 2 wide, its ends square, its corners mitred', () => {
    const css = readFileSync(join(__dirname, 'icons.module.css'), 'utf8');
    const rule = /\.stroke\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/stroke-width: 2;/);
    expect(rule).toMatch(/stroke-linecap: square;/);
    expect(rule).toMatch(/stroke-linejoin: miter;/);
  });

  // The website's Hub mark and Host icon, filled on the 16 grid with their parts cut out.
  it.each([
    ['logo', 'M0 0h16v16H0zM2.5 2.5h2v6h-2zM2.5 10.5h2v3h-2zM4.5 8.5h9v5h-2v-3h-7z'],
    ['host', 'M1 1h14v9H1zm2 2v5h10V3zM1 12h9v3H1zm11 0h3v3h-3z'],
  ] as const)('%s is the 16-grid filled mark, decorative, one evenodd path', (name, d) => {
    const svg = svgOf(name);
    expect(svg.getAttribute('viewBox')).toBe('0 0 16 16');
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    const paths = svg.querySelectorAll('path');
    expect(paths).toHaveLength(1);
    expect(paths[0]!.getAttribute('d')).toBe(d);
    expect(paths[0]!.getAttribute('fill-rule')).toBe('evenodd');
  });

  it('the Hub mark paints exactly the website icon\'s drawing (its arch is the website\'s bar and leg joined)', () => {
    // Polygons of a path made of M/m, H/h, V/v and Z (all the two drawings use), filled evenodd.
    const polys = (d: string) => {
      const out: [number, number][][] = [];
      let x = 0, y = 0, sx = 0, sy = 0, cur: [number, number][] = [];
      for (const [, c, a] of d.matchAll(/([MmHhVvZz])([^MmHhVvZz]*)/g)) {
        const n = (a!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
        if (c === 'M' || c === 'm') { if (cur.length) out.push(cur); x = c === 'm' ? x + n[0]! : n[0]!; y = c === 'm' ? y + n[1]! : n[1]!; sx = x; sy = y; cur = [[x, y]]; }
        else if (c === 'h' || c === 'H') { x = c === 'h' ? x + n[0]! : n[0]!; cur.push([x, y]); }
        else if (c === 'v' || c === 'V') { y = c === 'v' ? y + n[0]! : n[0]!; cur.push([x, y]); }
        else { x = sx; y = sy; out.push(cur); cur = []; }
      }
      if (cur.length) out.push(cur);
      return out;
    };
    const filled = (d: string, px: number, py: number) => {
      let crossings = 0;
      for (const poly of polys(d))
        for (let i = 0; i < poly.length; i++) {
          const [x1, y1] = poly[i]!;
          const [x2, y2] = poly[(i + 1) % poly.length]!;
          if (y1 > py !== y2 > py && px < x1 + ((py - y1) * (x2 - x1)) / (y2 - y1)) crossings++;
        }
      return crossings % 2 === 1;
    };
    const site = 'M0 0h16v16H0zM2.5 2.5h2v6h-2zm0 8h2v3h-2zm2-2h9v2h-9zm7 2h2v3h-2z'; // brand/icons/hoody-icon-hub.svg
    const ours = svgOf('logo').querySelector('path')!.getAttribute('d')!;
    for (let x = 0.25; x < 16; x += 0.5) for (let y = 0.25; y < 16; y += 0.5) expect(filled(ours, x, y), `(${x}, ${y})`).toBe(filled(site, x, y));
    // and the h is really cut: the stem's middle is a hole, the square's corner is ink
    expect(filled(ours, 3.5, 5)).toBe(false);
    expect(filled(ours, 14.5, 1.5)).toBe(true);
  });

  it('a label still makes any icon meaningful', () => {
    const { getByRole } = render(<Icon name="hoody-canvas" label="Board" />);
    expect(getByRole('img', { name: 'Board' })).toBeInTheDocument();
  });
});

describe('the sprout icon (the Free plan\'s mark)', () => {
  it('is a stroke icon on the 24 grid with one path: a stem in the ground and two leaves', () => {
    expect(ICON_NAMES).toContain('sprout');
    const svg = svgOf('sprout');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('class')).toMatch(/\bstroke\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const paths = svg.querySelectorAll('path');
    expect(paths.length).toBe(1);
    expect(paths[0]?.getAttribute('d')).toBe('M12 21v-9M12 12V8l3-3h4v4l-3 3zM12 16H9l-3-3v-3h3l3 3M8 21h8');
  });
});

describe('the video icon (Broadcast)', () => {
  it('is a stroke icon on the 24 grid with one path: a camera body and its lens', () => {
    expect(ICON_NAMES).toContain('video');
    const svg = svgOf('video');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('class')).toMatch(/\bstroke\b/);
    const paths = svg.querySelectorAll('path');
    expect(paths.length).toBe(1);
    expect(paths[0]?.getAttribute('d')).toBe('M3 6h12v12H3zM15 10l6-3v10l-6-3');
  });
});

// The colours the pages' Icon classes set, as one prop with exactly those tones.
// No tone keeps the current text colour, so an Icon without one draws as before. `flex: none` is the kit's own default.
describe('Icon tone', () => {
  const css = readFileSync(join(__dirname, 'icons.module.css'), 'utf8');
  const rule = (cls: string) => css.match(new RegExp(`\\.${cls}\\s*\\{([^}]*)\\}`))?.[1]?.replace(/\s+/g, ' ').trim();
  const TONES = { ink: 'toneInk', muted: 'toneMuted', faint: 'toneFaint', ok: 'toneOk', warn: 'toneWarn', danger: 'toneDanger' } as const;
  const TOKEN = { ink: '--hx-ink', muted: '--hx-muted', faint: '--hx-faint', ok: '--hx-ok', warn: '--hx-warn', danger: '--hx-danger' } as const;

  it.each(Object.keys(TONES) as (keyof typeof TONES)[])('%s sets only the colour, from its own token', (tone) => {
    const { container } = render(<Icon name="check" tone={tone} />);
    expect(container.querySelector('svg')!.getAttribute('class')).toMatch(new RegExp(`\\b${TONES[tone]}\\b`));
    expect(rule(TONES[tone])).toBe(`color: var(${TOKEN[tone]});`);
  });

  it('without a tone no tone class is added, so the icon keeps the current text colour', () => {
    const { container } = render(<Icon name="check" className="page" />);
    const cls = container.querySelector('svg')!.getAttribute('class')!;
    expect(cls).not.toMatch(/\btone/);
    expect(cls.split(' ').at(-1)).toBe('page');
  });

  it('every icon is a fixed-size flex item by default', () => {
    expect(rule('icon')).toMatch(/flex: none;/);
  });
});

// The distro marks for a computer's image, each Simple Icons 16.15.0 path unchanged on the 24 grid,
// filled with the current colour. Every path is compared in full with its source file (icons/<file>.svg).
describe('the distro marks', () => {
  const SOURCE: Record<string, [string, string]> = {
    debian: ['debian.svg', 'M13.88 12.685c-.4 0 .08.2.601.28.14-.1.27-.22.39-.33a3.001 3.001 0 01-.99.05m2.14-.53c.23-.33.4-.69.47-1.06-.06.27-.2.5-.33.73-.75.47-.07-.27 0-.56-.8 1.01-.11.6-.14.89m.781-2.05c.05-.721-.14-.501-.2-.221.07.04.13.5.2.22M12.38.31c.2.04.45.07.42.12.23-.05.28-.1-.43-.12m.43.12l-.15.03.14-.01V.43m6.633 9.944c.02.64-.2.95-.38 1.5l-.35.181c-.28.54.03.35-.17.78-.44.39-1.34 1.22-1.62 1.301-.201 0 .14-.25.19-.34-.591.4-.481.6-1.371.85l-.03-.06c-2.221 1.04-5.303-1.02-5.253-3.842-.03.17-.07.13-.12.2a3.551 3.552 0 012.001-3.501 3.361 3.362 0 013.732.48 3.341 3.342 0 00-2.721-1.3c-1.18.01-2.281.76-2.651 1.57-.6.38-.67 1.47-.93 1.661-.361 2.601.66 3.722 2.38 5.042.27.19.08.21.12.35a4.702 4.702 0 01-1.53-1.16c.23.33.47.66.8.91-.55-.18-1.27-1.3-1.48-1.35.93 1.66 3.78 2.921 5.261 2.3a6.203 6.203 0 01-2.33-.28c-.33-.16-.77-.51-.7-.57a5.802 5.803 0 005.902-.84c.44-.35.93-.94 1.07-.95-.2.32.04.16-.12.44.44-.72-.2-.3.46-1.24l.24.33c-.09-.6.74-1.321.66-2.262.19-.3.2.3 0 .97.29-.74.08-.85.15-1.46.08.2.18.42.23.63-.18-.7.2-1.2.28-1.6-.09-.05-.28.3-.32-.53 0-.37.1-.2.14-.28-.08-.05-.26-.32-.38-.861.08-.13.22.33.34.34-.08-.42-.2-.75-.2-1.08-.34-.68-.12.1-.4-.3-.34-1.091.3-.25.34-.74.54.77.84 1.96.981 2.46-.1-.6-.28-1.2-.49-1.76.16.07-.26-1.241.21-.37A7.823 7.824 0 0017.702 1.6c.18.17.42.39.33.42-.75-.45-.62-.48-.73-.67-.61-.25-.65.02-1.06 0C15.082.73 14.862.8 13.8.4l.05.23c-.77-.25-.9.1-1.73 0-.05-.04.27-.14.53-.18-.741.1-.701-.14-1.431.03.17-.13.36-.21.55-.32-.6.04-1.44.35-1.18.07C9.6.68 7.847 1.3 6.867 2.22L6.838 2c-.45.54-1.96 1.611-2.08 2.311l-.131.03c-.23.4-.38.85-.57 1.261-.3.52-.45.2-.4.28-.6 1.22-.9 2.251-1.16 3.102.18.27 0 1.65.07 2.76-.3 5.463 3.84 10.776 8.363 12.006.67.23 1.65.23 2.49.25-.99-.28-1.12-.15-2.08-.49-.7-.32-.85-.7-1.34-1.13l.2.35c-.971-.34-.57-.42-1.361-.67l.21-.27c-.31-.03-.83-.53-.97-.81l-.34.01c-.41-.501-.63-.871-.61-1.161l-.111.2c-.13-.21-1.52-1.901-.8-1.511-.13-.12-.31-.2-.5-.55l.14-.17c-.35-.44-.64-1.02-.62-1.2.2.24.32.3.45.33-.88-2.172-.93-.12-1.601-2.202l.15-.02c-.1-.16-.18-.34-.26-.51l.06-.6c-.63-.74-.18-3.102-.09-4.402.07-.54.53-1.1.88-1.981l-.21-.04c.4-.71 2.341-2.872 3.241-2.761.43-.55-.09 0-.18-.14.96-.991 1.26-.7 1.901-.88.7-.401-.6.16-.27-.151 1.2-.3.85-.7 2.421-.85.16.1-.39.14-.52.26 1-.49 3.151-.37 4.562.27 1.63.77 3.461 3.011 3.531 5.132l.08.02c-.04.85.13 1.821-.17 2.711l.2-.42M9.54 13.236l-.05.28c.26.35.47.73.8 1.01-.24-.47-.42-.66-.75-1.3m.62-.02c-.14-.15-.22-.34-.31-.52.08.32.26.6.43.88l-.12-.36m10.945-2.382l-.07.15c-.1.76-.34 1.511-.69 2.212.4-.73.65-1.541.75-2.362M12.45.12c.27-.1.66-.05.95-.12-.37.03-.74.05-1.1.1l.15.02M3.006 5.142c.07.57-.43.8.11.42.3-.66-.11-.18-.1-.42m-.64 2.661c.12-.39.15-.62.2-.84-.35.44-.17.53-.2.83'],
    ubuntu: ['ubuntu.svg', 'M17.61.455a3.41 3.41 0 0 0-3.41 3.41 3.41 3.41 0 0 0 3.41 3.41 3.41 3.41 0 0 0 3.41-3.41 3.41 3.41 0 0 0-3.41-3.41zM12.92.8C8.923.777 5.137 2.941 3.148 6.451a4.5 4.5 0 0 1 .26-.007 4.92 4.92 0 0 1 2.585.737A8.316 8.316 0 0 1 12.688 3.6 4.944 4.944 0 0 1 13.723.834 11.008 11.008 0 0 0 12.92.8zm9.226 4.994a4.915 4.915 0 0 1-1.918 2.246 8.36 8.36 0 0 1-.273 8.303 4.89 4.89 0 0 1 1.632 2.54 11.156 11.156 0 0 0 .559-13.089zM3.41 7.932A3.41 3.41 0 0 0 0 11.342a3.41 3.41 0 0 0 3.41 3.409 3.41 3.41 0 0 0 3.41-3.41 3.41 3.41 0 0 0-3.41-3.41zm2.027 7.866a4.908 4.908 0 0 1-2.915.358 11.1 11.1 0 0 0 7.991 6.698 11.234 11.234 0 0 0 2.422.249 4.879 4.879 0 0 1-.999-2.85 8.484 8.484 0 0 1-.836-.136 8.304 8.304 0 0 1-5.663-4.32zm11.405.928a3.41 3.41 0 0 0-3.41 3.41 3.41 3.41 0 0 0 3.41 3.41 3.41 3.41 0 0 0 3.41-3.41 3.41 3.41 0 0 0-3.41-3.41z'],
    alpine: ['alpinelinux.svg', 'M5.998 1.607L0 12l5.998 10.393h12.004L24 12 18.002 1.607H5.998zM9.965 7.12L12.66 9.9l1.598 1.595.002-.002 2.41 2.363c-.2.14-.386.252-.563.344a3.756 3.756 0 01-.496.217 2.702 2.702 0 01-.425.111c-.131.023-.25.034-.358.034-.13 0-.242-.014-.338-.034a1.317 1.317 0 01-.24-.072.95.95 0 01-.2-.113l-1.062-1.092-3.039-3.041-1.1 1.053-3.07 3.072a.974.974 0 01-.2.111 1.274 1.274 0 01-.237.073c-.096.02-.209.033-.338.033-.108 0-.227-.009-.358-.031a2.7 2.7 0 01-.425-.114 3.748 3.748 0 01-.496-.217 5.228 5.228 0 01-.563-.343l6.803-6.727zm4.72.785l4.579 4.598 1.382 1.353a5.24 5.24 0 01-.564.344 3.73 3.73 0 01-.494.217 2.697 2.697 0 01-.426.111c-.13.023-.251.034-.36.034-.129 0-.241-.014-.337-.034a1.285 1.285 0 01-.385-.146c-.033-.02-.05-.036-.053-.04l-1.232-1.218-2.111-2.111-.334.334L12.79 9.8l1.896-1.897zm-5.966 4.12v2.529a2.128 2.128 0 01-.356-.035 2.765 2.765 0 01-.422-.116 3.708 3.708 0 01-.488-.214 5.217 5.217 0 01-.555-.34l1.82-1.825Z'],
    fedora: ['fedora.svg', 'M12.001 0C5.376 0 .008 5.369.004 11.992H.002v9.287h.002A2.726 2.726 0 0 0 2.73 24h9.275c6.626-.004 11.993-5.372 11.993-11.997C23.998 5.375 18.628 0 12 0zm2.431 4.94c2.015 0 3.917 1.543 3.917 3.671 0 .197.001.395-.03.619a1.002 1.002 0 0 1-1.137.893 1.002 1.002 0 0 1-.842-1.175 2.61 2.61 0 0 0 .013-.337c0-1.207-.987-1.672-1.92-1.672-.934 0-1.775.784-1.777 1.672.016 1.027 0 2.046 0 3.07l1.732-.012c1.352-.028 1.368 2.009.016 1.998l-1.748.013c-.004.826.006.677.002 1.093 0 0 .015 1.01-.016 1.776-.209 2.25-2.124 4.046-4.424 4.046-2.438 0-4.448-1.993-4.448-4.437.073-2.515 2.078-4.492 4.603-4.469l1.409-.01v1.996l-1.409.013h-.007c-1.388.04-2.577.984-2.6 2.47a2.438 2.438 0 0 0 2.452 2.439c1.356 0 2.441-.987 2.441-2.437l-.001-7.557c0-.14.005-.252.02-.407.23-1.848 1.883-3.256 3.754-3.256z'],
    rocky: ['rockylinux.svg', 'M23.332 15.957c.433-1.239.668-2.57.668-3.957 0-6.627-5.373-12-12-12S0 5.373 0 12c0 3.28 1.315 6.251 3.447 8.417L15.62 8.245l3.005 3.005zm-2.192 3.819l-5.52-5.52L6.975 22.9c1.528.706 3.23 1.1 5.025 1.1 3.661 0 6.94-1.64 9.14-4.224z'],
    alma: ['almalinux.svg', 'M23.994 15.133c.079 1.061-.668 1.927-1.69 2.005a1.8 1.8 0 0 1-1.928-1.651c-.078-1.062.63-1.849 1.691-1.967 1.023-.078 1.849.59 1.927 1.613zm-12.623 4.955c-.944 0-1.73.786-1.73 1.809 0 1.14.747 1.848 1.887 1.848.904-.04 1.691-.865 1.691-1.809 0-.983-.904-1.848-1.848-1.848zm1.061-9.675c-.039-.865-.078-1.73.08-2.556.156-.944.314-1.887.904-2.674.707-.983 1.809-.944 2.399.118.314.511.432 1.062.471 1.652 0 .354.158.432.472.393.944-.157 1.888-.157 2.792.197.118.039.236.118.394 0 .314-.276.393-1.652.196-2.006-.354-.63-.904-.55-1.455-.55-.629.039-1.18-.158-1.612-.67-.393-.471-.511-1.06-.59-1.65-.04-.276-.079-.512-.315-.709-.55-.55-1.809-.432-2.477.118-2.556 2.045-2.989 5.467-1.534 8.18.04.118.118.236.275.157zm7.984 3.658c.354-.511.865-.747 1.415-.983a.973.973 0 0 0 .59-.472c.354-.669-.078-1.81-.747-2.36-2.595-2.006-5.938-1.612-8.18.433-.118.078-.157.196-.078.314.786-.236 1.612-.472 2.477-.51.905-.08 1.848-.158 2.753.235 1.14.472 1.337 1.534.472 2.36-.393.393-.905.668-1.455.825-.315.08-.354.236-.236.551.354.865.59 1.77.472 2.753-.04.157-.079.275.078.393.354.236 1.691 0 1.967-.275.511-.472.314-1.023.196-1.534-.157-.63-.078-1.219.276-1.73zm-7.197-2.045c-.118-.079-.197-.118-.315 0 .472.708.905 1.455 1.259 2.241.314.866.668 1.73.55 2.714-.118 1.18-1.1 1.69-2.123 1.101-.511-.275-.905-.669-1.22-1.14-.196-.276-.393-.276-.629-.08-.747.63-1.533 1.102-2.516 1.26-.158 0-.315 0-.394.157-.118.393.472 1.612.826 1.809.59.354 1.062 0 1.534-.276.55-.314 1.101-.432 1.73-.236.59.197.983.63 1.337 1.102.158.196.315.353.63.432.747.197 1.77-.59 2.084-1.376 1.18-3.028-.157-6.135-2.753-7.708zm-2.556 2.438c.472-.669.826-1.416.983-2.202-.157-.04-.197.04-.315.078-.904.944-1.848 1.849-3.067 2.478-.472.236-.983.433-1.534.433-.865 0-1.376-.551-1.298-1.416a2.92 2.92 0 0 1 .787-1.849c.236-.275.236-.432-.04-.668-.786-.55-1.494-1.22-1.848-2.124-.078-.275-.275-.275-.51-.157a4.293 4.293 0 0 0-.434.236c-1.022.63-1.14 1.416-.275 2.28.63.63.944 1.338.708 2.203-.118.433-.354.747-.63 1.101a.95.95 0 0 0-.235.787c.079.747.826 1.494 1.73 1.573 2.517.236 4.562-.63 5.978-2.753zm-4.68-5.152c1.376 1.18 3.067 1.455 4.837 1.377.157 0 .315 0 .354-.118.04-.197-.157-.197-.275-.236-.826-.354-1.691-.63-2.438-1.14S6.848 8.25 6.534 7.266c-.236-.747.078-1.415.825-1.651.669-.236 1.337-.236 1.967 0 .393.157.55.078.629-.354.118-.747.354-1.455.826-2.085.55-.786.55-.865-.354-1.376-.04 0-.04-.04-.079-.04-.865-.471-1.534-.196-1.848.709-.472 1.376-1.377 1.887-2.832 1.612-.196-.04-.393-.079-.472-.079-.747.118-1.18.55-1.297 1.14-.158 1.81.786 3.107 2.084 4.17zm-2.32 3.658c-.079-.944-1.023-1.652-2.045-1.534-.905.079-1.691 1.022-1.613 1.966.08.983 1.023 1.77 1.967 1.652 1.14-.079 1.73-1.18 1.69-2.084zm15.18-8.298c.943-.079 1.73-.983 1.651-1.927-.078-.983-1.022-1.77-2.005-1.691-1.023.079-1.73.983-1.652 1.966s.983 1.73 2.006 1.652zm-12.27-.826c1.062-.157 1.77-1.023 1.652-2.045C8.107.897 7.163.149 6.18.267c-1.062.118-1.691.944-1.573 2.085.118.865 1.061 1.612 1.966 1.494z'],
    arch: ['archlinux.svg', 'M11.39.605C10.376 3.092 9.764 4.72 8.635 7.132c.693.734 1.543 1.589 2.923 2.554-1.484-.61-2.496-1.224-3.252-1.86C6.86 10.842 4.596 15.138 0 23.395c3.612-2.085 6.412-3.37 9.021-3.862a6.61 6.61 0 01-.171-1.547l.003-.115c.058-2.315 1.261-4.095 2.687-3.973 1.426.12 2.534 2.096 2.478 4.409a6.52 6.52 0 01-.146 1.243c2.58.505 5.352 1.787 8.914 3.844-.702-1.293-1.33-2.459-1.929-3.57-.943-.73-1.926-1.682-3.933-2.713 1.38.359 2.367.772 3.137 1.234-6.09-11.334-6.582-12.84-8.67-17.74zM22.898 21.36v-.623h-.234v-.084h.562v.084h-.234v.623h.331v-.707h.142l.167.5.034.107a2.26 2.26 0 01.038-.114l.17-.493H24v.707h-.091v-.593l-.206.593h-.084l-.205-.602v.602h-.091'],
    centos: ['centos.svg', 'M12.076.066L8.883 3.28H3.348v5.434L0 12.01l3.349 3.298v5.39h5.374l3.285 3.236 3.285-3.236h5.43v-5.374L24 12.026l-3.232-3.252V3.321H15.31zm0 .749l2.49 2.506h-1.69v6.441l-.8.805-.81-.815V3.28H9.627zm-8.2 2.991h4.483L6.485 5.692l4.253 4.279v.654H9.94L5.674 6.423l-1.798 1.77zm5.227 0h1.635v5.415l-3.509-3.53zm4.302.043h1.687l1.83 1.842-3.517 3.539zm2.431 0h4.404v4.394l-1.83-1.842-4.241 4.267h-.764v-.69l4.261-4.287zm2.574 3.3l1.83 1.843v1.676h-5.327zm-12.735.013l3.515 3.462H3.876v-1.69zM3.348 9.454v1.697h6.377l.871.858-.782.77H3.35v1.786L.753 12.01zm17.42.068l2.488 2.503-2.533 2.55v-1.796h-6.41l-.75-.754.825-.83h6.38zm-9.502.978l.81.815.186-.188.614-.618v.686h.768l-.825.83.75.754h-.719v.808l-.842-.83-.741.73v-.707h-.7l.781-.77-.188-.186-.682-.672h.788zm-7.39 2.807h5.402l-3.603 3.55-1.798-1.772zm6.154 0h.708v.7l-4.404 4.338 1.852 1.824h-4.31v-4.342l1.798 1.77zm3.348 0h.715l4.317 4.343.186-.187 1.599-1.61v4.316h-4.366l1.853-1.825-.188-.185-4.116-4.054zm1.46 0h5.357v1.798l-1.785 1.796zm-2.83.191l.842.829v6.37h1.691l-2.532 2.495-2.533-2.495h1.79V14.23zm-1.27 1.251v5.42H8.939l-1.852-1.823zm2.64.097l3.552 3.499-1.853 1.825h-1.7z'],
    linux: ['linux.svg', 'M12.504 0c-.155 0-.315.008-.48.021-4.226.333-3.105 4.807-3.17 6.298-.076 1.092-.3 1.953-1.05 3.02-.885 1.051-2.127 2.75-2.716 4.521-.278.832-.41 1.684-.287 2.489a.424.424 0 00-.11.135c-.26.268-.45.6-.663.839-.199.199-.485.267-.797.4-.313.136-.658.269-.864.68-.09.189-.136.394-.132.602 0 .199.027.4.055.536.058.399.116.728.04.97-.249.68-.28 1.145-.106 1.484.174.334.535.47.94.601.81.2 1.91.135 2.774.6.926.466 1.866.67 2.616.47.526-.116.97-.464 1.208-.946.587-.003 1.23-.269 2.26-.334.699-.058 1.574.267 2.577.2.025.134.063.198.114.333l.003.003c.391.778 1.113 1.132 1.884 1.071.771-.06 1.592-.536 2.257-1.306.631-.765 1.683-1.084 2.378-1.503.348-.199.629-.469.649-.853.023-.4-.2-.811-.714-1.376v-.097l-.003-.003c-.17-.2-.25-.535-.338-.926-.085-.401-.182-.786-.492-1.046h-.003c-.059-.054-.123-.067-.188-.135a.357.357 0 00-.19-.064c.431-1.278.264-2.55-.173-3.694-.533-1.41-1.465-2.638-2.175-3.483-.796-1.005-1.576-1.957-1.56-3.368.026-2.152.236-6.133-3.544-6.139zm.529 3.405h.013c.213 0 .396.062.584.198.19.135.33.332.438.533.105.259.158.459.166.724 0-.02.006-.04.006-.06v.105a.086.086 0 01-.004-.021l-.004-.024a1.807 1.807 0 01-.15.706.953.953 0 01-.213.335.71.71 0 00-.088-.042c-.104-.045-.198-.064-.284-.133a1.312 1.312 0 00-.22-.066c.05-.06.146-.133.183-.198.053-.128.082-.264.088-.402v-.02a1.21 1.21 0 00-.061-.4c-.045-.134-.101-.2-.183-.333-.084-.066-.167-.132-.267-.132h-.016c-.093 0-.176.03-.262.132a.8.8 0 00-.205.334 1.18 1.18 0 00-.09.4v.019c.002.089.008.179.02.267-.193-.067-.438-.135-.607-.202a1.635 1.635 0 01-.018-.2v-.02a1.772 1.772 0 01.15-.768c.082-.22.232-.406.43-.533a.985.985 0 01.594-.2zm-2.962.059h.036c.142 0 .27.048.399.135.146.129.264.288.344.465.09.199.14.4.153.667v.004c.007.134.006.2-.002.266v.08c-.03.007-.056.018-.083.024-.152.055-.274.135-.393.2.012-.09.013-.18.003-.267v-.015c-.012-.133-.04-.2-.082-.333a.613.613 0 00-.166-.267.248.248 0 00-.183-.064h-.021c-.071.006-.13.04-.186.132a.552.552 0 00-.12.27.944.944 0 00-.023.33v.015c.012.135.037.2.08.334.046.134.098.2.166.268.01.009.02.018.034.024-.07.057-.117.07-.176.136a.304.304 0 01-.131.068 2.62 2.62 0 01-.275-.402 1.772 1.772 0 01-.155-.667 1.759 1.759 0 01.08-.668 1.43 1.43 0 01.283-.535c.128-.133.26-.2.418-.2zm1.37 1.706c.332 0 .733.065 1.216.399.293.2.523.269 1.052.468h.003c.255.136.405.266.478.399v-.131a.571.571 0 01.016.47c-.123.31-.516.643-1.063.842v.002c-.268.135-.501.333-.775.465-.276.135-.588.292-1.012.267a1.139 1.139 0 01-.448-.067 3.566 3.566 0 01-.322-.198c-.195-.135-.363-.332-.612-.465v-.005h-.005c-.4-.246-.616-.512-.686-.71-.07-.268-.005-.47.193-.6.224-.135.38-.271.483-.336.104-.074.143-.102.176-.131h.002v-.003c.169-.202.436-.47.839-.601.139-.036.294-.065.466-.065zm2.8 2.142c.358 1.417 1.196 3.475 1.735 4.473.286.534.855 1.659 1.102 3.024.156-.005.33.018.513.064.646-1.671-.546-3.467-1.089-3.966-.22-.2-.232-.335-.123-.335.59.534 1.365 1.572 1.646 2.757.13.535.16 1.104.021 1.67.067.028.135.06.205.067 1.032.534 1.413.938 1.23 1.537v-.043c-.06-.003-.12 0-.18 0h-.016c.151-.467-.182-.825-1.065-1.224-.915-.4-1.646-.336-1.77.465-.008.043-.013.066-.018.135-.068.023-.139.053-.209.064-.43.268-.662.669-.793 1.187-.13.533-.17 1.156-.205 1.869v.003c-.02.334-.17.838-.319 1.35-1.5 1.072-3.58 1.538-5.348.334a2.645 2.645 0 00-.402-.533 1.45 1.45 0 00-.275-.333c.182 0 .338-.03.465-.067a.615.615 0 00.314-.334c.108-.267 0-.697-.345-1.163-.345-.467-.931-.995-1.788-1.521-.63-.4-.986-.87-1.15-1.396-.165-.534-.143-1.085-.015-1.645.245-1.07.873-2.11 1.274-2.763.107-.065.037.135-.408.974-.396.751-1.14 2.497-.122 3.854a8.123 8.123 0 01.647-2.876c.564-1.278 1.743-3.504 1.836-5.268.048.036.217.135.289.202.218.133.38.333.59.465.21.201.477.335.876.335.039.003.075.006.11.006.412 0 .73-.134.997-.268.29-.134.52-.334.74-.4h.005c.467-.135.835-.402 1.044-.7zm2.185 8.958c.037.6.343 1.245.882 1.377.588.134 1.434-.333 1.791-.765l.211-.01c.315-.007.577.01.847.268l.003.003c.208.199.305.53.391.876.085.4.154.78.409 1.066.486.527.645.906.636 1.14l.003-.007v.018l-.003-.012c-.015.262-.185.396-.498.595-.63.401-1.746.712-2.457 1.57-.618.737-1.37 1.14-2.036 1.191-.664.053-1.237-.2-1.574-.898l-.005-.003c-.21-.4-.12-1.025.056-1.69.176-.668.428-1.344.463-1.897.037-.714.076-1.335.195-1.814.12-.465.308-.797.641-.984l.045-.022zm-10.814.049h.01c.053 0 .105.005.157.014.376.055.706.333 1.023.752l.91 1.664.003.003c.243.533.754 1.064 1.189 1.637.434.598.77 1.131.729 1.57v.006c-.057.744-.48 1.148-1.125 1.294-.645.135-1.52.002-2.395-.464-.968-.536-2.118-.469-2.857-.602-.369-.066-.61-.2-.723-.4-.11-.2-.113-.602.123-1.23v-.004l.002-.003c.117-.334.03-.752-.027-1.118-.055-.401-.083-.71.043-.94.16-.334.396-.4.69-.533.294-.135.64-.202.915-.47h.002v-.002c.256-.268.445-.601.668-.838.19-.201.38-.336.663-.336zm7.159-9.074c-.435.201-.945.535-1.488.535-.542 0-.97-.267-1.28-.466-.154-.134-.28-.268-.373-.335-.164-.134-.144-.333-.074-.333.109.016.129.134.199.2.096.066.215.2.36.333.292.2.68.467 1.167.467.485 0 1.053-.267 1.398-.466.195-.135.445-.334.648-.467.156-.136.149-.267.279-.267.128.016.034.134-.147.332a8.097 8.097 0 01-.69.468zm-1.082-1.583V5.64c-.006-.02.013-.042.029-.05.074-.043.18-.027.26.004.063 0 .16.067.15.135-.006.049-.085.066-.135.066-.055 0-.092-.043-.141-.068-.052-.018-.146-.008-.163-.065zm-.551 0c-.02.058-.113.049-.166.066-.047.025-.086.068-.14.068-.05 0-.13-.02-.136-.068-.01-.066.088-.133.15-.133.08-.031.184-.047.259-.005.019.009.036.03.03.05v.02h.003z'],
  };
  it.each(Object.keys(SOURCE))('%s keeps its source path, unchanged, and takes the current colour', (name) => {
    const svg = svgOf(name as IconName);
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('class')).toMatch(/\bfilled\b/);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const paths = Array.from(svg.querySelectorAll('path'));
    expect(paths.map((p) => p.getAttribute('d'))).toEqual([SOURCE[name]![1]]);
    for (const p of paths) expect(p.getAttribute('fill')).toBeNull();
    expect(svg.innerHTML).not.toMatch(/black|white|#[0-9a-f]{3,6}|clip/i);
  });

  it('every distro core names has a mark, and linux is the mark for an unknown one', () => {
    // core's DistroId values (core/computer.ts); the Overview names a mark by them, so tsc ties the two sets.
    const core: IconName[] = ['debian', 'ubuntu', 'alpine', 'fedora', 'rocky', 'alma', 'arch', 'centos'];
    for (const d of core) expect(ICON_NAMES).toContain(d);
    expect(ICON_NAMES).toContain('linux');
  });
});
