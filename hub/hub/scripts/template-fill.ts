// The one fill of a page template (hub:new-page, check-templates.ts and term/template-proof.ts): __ID__, __TITLE__ and __PASCAL__ replaced in
// one pass with a replacer function (so `$&`, `$$` and the like in a title stay literal text), each value encoded for
// where it lands: in a .json file the title is JSON string content; in any other file it is JS string content (both
// quote kinds, backticks and `${` escaped), so a title can never end the string it sits in.

export interface TemplateVars { readonly id: string; readonly title: string; readonly pascal: string }

// JSON.stringify leaves U+2028 and U+2029 raw (legal JSON, but a line break to some tools and refused in sources by
// conformance 'no raw line or paragraph separators'): both are written as escapes.
const jsonContent = (s: string): string => JSON.stringify(s).slice(1, -1).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const jsContent = (s: string): string => jsonContent(s).replace(/'/g, '\\u0027').replace(/`/g, '\\u0060').replace(/\$/g, '\\u0024');

export function fillTemplate(text: string, file: string, v: TemplateVars): string {
  const title = file.endsWith('.json') ? jsonContent(v.title) : jsContent(v.title);
  return text.replace(/__ID__|__TITLE__|__PASCAL__/g, (m) => (m === '__ID__' ? v.id : m === '__TITLE__' ? title : v.pascal));
}
