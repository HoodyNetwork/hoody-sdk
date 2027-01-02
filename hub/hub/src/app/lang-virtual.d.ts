// The translations this build holds (vite.config.mts hubLanguages): one loader per language, each its own chunk.
declare module 'virtual:hub-languages' {
  const languages: Readonly<Record<string, () => Promise<{ default: Readonly<Record<string, Readonly<Record<string, string>>>> }>>>;
  export default languages;
}
// Loads the module that waits for the second part (app/lang-later.ts); null where a translation is one part.
declare module 'virtual:hub-languages/wait' {
  const wait: (() => Promise<unknown>) | null;
  export default wait;
}
// The second part of each (scripts/lang-tables.ts languageParts). Empty where a translation is one part: in dev and in tests.
declare module 'virtual:hub-languages/pages' {
  const languages: Readonly<Record<string, () => Promise<{ default: Readonly<Record<string, Readonly<Record<string, string>>>> }>>>;
  export default languages;
}
