// Vitest: the address of "Run a program" as other places build it (links.pure.ts, the folder's public file). Programs'
// run/Run.tsx reads these keys; what it does with them is tested there (programs/run/run.test.tsx).
import { describe, expect, it } from 'vitest';
import { GH_PARAM, LAUNCH_PARAM, LAUNCH_Q, RUN_WAY, RUN_WIN, launchSearch, links } from './links';

const keys = (href: string) => Object.fromEntries(new URL(href, 'https://x.invalid').searchParams);

describe('Run a program in the address', () => {
  it('is win=run, with launchq only when there are words', () => {
    expect([RUN_WIN, RUN_WAY, LAUNCH_PARAM, LAUNCH_Q, GH_PARAM]).toEqual(['run', 'way', 'launch', 'launchq', 'gh']);
    expect(launchSearch()).toEqual({ win: 'run' });
    expect(launchSearch('')).toEqual({ win: 'run' });
    expect(launchSearch('jupyter')).toEqual({ win: 'run', launchq: 'jupyter' });
  });

  it('every link to it is written with those keys, the words encoded', () => {
    expect(links.launch).toBe('/programs?win=run');
    expect(links.run('app')).toBe('/programs?win=run');
    expect(links.run('image')).toBe('/programs?win=run&way=image');
    expect(keys(links.find('jupyter lab/2'))).toMatchObject(launchSearch('jupyter lab/2'));
    expect(keys(links.github('octo/demo'))).toMatchObject({ win: 'run', gh: 'octo/demo' });
  });
});
