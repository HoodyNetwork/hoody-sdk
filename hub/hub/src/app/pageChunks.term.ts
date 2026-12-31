// The terminal sibling of pageChunks.ts: a terminal has no document, so no map of page files and nothing to fetch ahead.
import type * as Web from './pageChunks';

export const PAGE_CHUNKS_ID: typeof Web.PAGE_CHUNKS_ID = 'hub-page-chunks';
/** No map in a terminal. */
export const readPageChunks: typeof Web.readPageChunks = () => null;
/** The browser's numbers. Nothing here reads them, but this file must have every name the browser's file has. */
export const FIRST_FILES: typeof Web.FIRST_FILES = { beforeMenu: 4, after: 6 };
/** Asks for no file. */
export const preloadFirstPage: typeof Web.preloadFirstPage = () => [];
/** No links in a terminal. */
export const alreadyLinked: typeof Web.alreadyLinked = () => false;
