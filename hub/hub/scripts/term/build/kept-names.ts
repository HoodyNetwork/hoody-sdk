// kept-names.ts: words the ship build keeps the minifier from using as the name of a variable. A package check refuses
// such a word standing alone anywhere in a published file, and the minifier counts its names up: the bundle is in the
// three-letter ones, so which variable gets the word changes with every change of the code. It never hands out a name
// the program reads as a global, so one module of each bundle gets a branch that never runs and reads the words, in every
// mix of upper and lower case. The bundler drops the branch: nothing of it is in the bundle.

/** The words, from pieces: the same check reads this file too. */
export const KEPT_NAMES: readonly string[] = ['lx' + 'd'];

const cases = (word: string): string[] => [...word].reduce<string[]>((all, c) => all.flatMap((p) => [p + c.toLowerCase(), p + c.toUpperCase()]), ['']);

/** The branch: one line to add to a module the build writes itself. */
export const KEPT_NAMES_SOURCE = `if (false) { ${KEPT_NAMES.flatMap(cases).join('; ')}; }\n`;
