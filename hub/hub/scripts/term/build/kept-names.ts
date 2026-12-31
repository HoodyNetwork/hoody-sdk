// kept-names.ts: words the ship build keeps the minifier from using as the name of a variable. A package check refuses
// such a word standing alone anywhere in a published file, and the minifier counts its names up: the bundle is in the
// three-letter ones, so which variable gets the word changes with every change of the code. It never hands out a name
// the program reads as a global, so one module of each bundle gets a branch that never runs and reads the words, in every
// mix of upper and lower case. The bundler drops the branch: nothing of it is in the bundle.

/** The words, from pieces: the same check reads this file too. */
export const KEPT_NAMES: readonly string[] = ['lx' + 'd'];

const cases = (word: string): string[] => [...word].reduce<string[]>((all, c) => all.flatMap((p) => [p + c.toLowerCase(), p + c.toUpperCase()]), ['']);

/** Every word in every mix of upper and lower case. The one-file Hub's minifier drops the branch before it gives out names,
 *  so it gets them as its own list (vite.single.config.mts). */
export const KEPT_NAME_FORMS: readonly string[] = KEPT_NAMES.flatMap(cases);

/** A short name that a check of the terminal bundle knows as a function's (verify.ts NAME_COMPARE): `fn.name === 'x'` there means a name that
 *  minification changes. Handed to any other variable, it would make that check refuse a right program. */
export const TERM_KEPT_NAMES: readonly string[] = ['fn'];

/** The branch: one line to add to a module the build writes itself. */
export const KEPT_NAMES_SOURCE = `if (false) { ${[...KEPT_NAME_FORMS, ...TERM_KEPT_NAMES].join('; ')}; }\n`;
