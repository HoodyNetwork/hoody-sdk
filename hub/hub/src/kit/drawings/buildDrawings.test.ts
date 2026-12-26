// The check of the finished build (scripts/build-drawings.ts, run by vite.config.mts drawingPlaces): no drawing and no scene
// in what the Hub loads first, no scene in what a page loads to open, and no scene in a file of another page.
import { describe, expect, it } from 'vitest';
import { drawingProblems, type BuiltFile } from '../../../scripts/build-drawings';

const S = '/work/hub/hub/src/';
const file = (fileName: string, modules: readonly string[], o: Partial<BuiltFile> = {}): BuiltFile => ({ fileName, isEntry: false, imports: [], dynamicImports: [], ...o, modules: modules.map((m) => S + m) });

/** A build as it should be: `bots` opens with its words and brings its scene after them; `home` shows a small drawing. */
const good = (): BuiltFile[] => [
  file('index.js', ['app/main.tsx'], { isEntry: true, imports: ['boot.js'] }),
  file('boot.js', ['kit/index.ts', 'kit/drawings/ShellPicture.tsx', 'pages/bots/page.ts', 'pages/home/page.ts'], { dynamicImports: ['bots.js', 'home.js', 'ShellArt.js'] }),
  file('ShellArt.js', ['kit/drawings/ShellArt.tsx'], { imports: ['boot.js', 'drawing.js'] }),
  file('drawing.js', ['kit/drawings/Drawing.tsx', 'kit/drawings/art/helpers.ts'], { imports: ['boot.js'] }),
  file('bots.js', ['pages/bots/view.tsx'], { imports: ['boot.js', 'drawing.js'], dynamicImports: ['Ready.js'] }),
  file('Ready.js', ['pages/bots/ready/Ready.tsx', 'pages/bots/ready/rooms.scene.ts'], { imports: ['boot.js'] }),
  file('home.js', ['pages/home/view.tsx'], { imports: ['boot.js', 'drawing.js'], dynamicImports: ['Customize.js'] }),
  file('Customize.js', ['pages/home/parts/Customize.tsx'], { imports: ['boot.js'] }),
];
const change = (name: string, o: Partial<BuiltFile>): BuiltFile[] => good().map((f) => (f.fileName === name ? { ...f, ...o } : f));

describe('the drawings in a finished build', () => {
  it('nothing to say about a build as it should be', () => {
    expect(drawingProblems(good())).toEqual([]);
  });

  it('a drawing, the shell\'s drawings or a scene in the start, also through a shared file', () => {
    expect(drawingProblems(change('boot.js', { imports: ['drawing.js'] }))).toContain('kit/drawings/art/helpers.ts loads with the start of the Hub');
    expect(drawingProblems(change('boot.js', { modules: [`${S}kit/drawings/ShellArt.tsx`] }))).toContain('kit/drawings/ShellArt.tsx loads with the start of the Hub');
    expect(drawingProblems(change('index.js', { imports: ['boot.js', 'Ready.js'] }))).toContain('pages/bots/ready/rooms.scene.ts loads with the start of the Hub');
  });

  it('a scene that comes with its page\'s first file', () => {
    expect(drawingProblems(change('bots.js', { imports: ['boot.js', 'Ready.js'] }))).toEqual(['pages/bots/ready/rooms.scene.ts loads when bots.js opens, before its words']);
  });

  it('a scene that another page carries, when it opens or in a part of it', () => {
    expect(drawingProblems(change('home.js', { imports: ['boot.js', 'Ready.js'] }))).toEqual([
      'pages/bots/ready/rooms.scene.ts loads when home.js opens, before its words',
      'pages/bots/ready/rooms.scene.ts loads with home.js, which is not of the page bots',
    ]);
    expect(drawingProblems(change('Customize.js', { imports: ['Ready.js'] }))).toEqual(['pages/bots/ready/rooms.scene.ts loads with Customize.js, which is not of the page bots']);
  });

  it('the one-file Hub has no places', () => {
    expect(drawingProblems([file('hub.js', ['app/main.tsx', 'kit/drawings/art/helpers.ts', 'pages/bots/ready/rooms.scene.ts'], { isEntry: true })])).toEqual([]);
  });
});
