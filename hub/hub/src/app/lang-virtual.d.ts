// The translations this build holds (vite.config.mts hubLanguages): one loader per language, each its own chunk.
declare module 'virtual:hub-languages' {
  const languages: Readonly<Record<string, () => Promise<{ default: Readonly<Record<string, Readonly<Record<string, string>>>> }>>>;
  export default languages;
}
