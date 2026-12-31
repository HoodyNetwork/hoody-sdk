// Test-only entry of the Computers page: sample access rules and the words of the sentence that says who can open a link, for the pages
// that show it. hub/page-boundaries allows this file only from a page's fixtures.ts and test/spec files.
export { noProjectRules, openToAll, privateRules } from './linkWho/fixtures';
export { default as linkWhoStrings } from './linkWho/strings.en.json';
