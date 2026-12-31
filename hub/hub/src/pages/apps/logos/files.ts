// The makers' logos kept as files here, one list for all (list.json, sources in SOURCES.md): the programs of the library, and the
// services people connect. The terminal's twin is empty (files.term.ts): it draws no logo.
import list from './list.json';

/** `dark` is the kind of the file for the dark ground, or "white" or "invert" where the style makes it from the one file. */
export type LogoFile = { file: string; dark?: string; plate?: string; also?: readonly string[] };
export const LOGO_FILES: Readonly<Record<string, LogoFile>> = { ...list.services, ...list.logos };
