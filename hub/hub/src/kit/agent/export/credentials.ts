import type { Hide } from './types.js';

const marker = '[hidden]';

// The page's key reader still runs on every string, including encoded keys.
const candidate = /%|pass|pwd|secret|token|key|jwt|credential|authorization|cookie|identified|-[up]|:\/\/|\\|kennwort|frase|schlüssel|geheimnis|clé|contraseña|clave|secreto|senha|chave|segredo|şifre|parola|sandi|المرور|密码|パスワード|비밀번호/i;
const phrases = /(?:mot|phrase) de passe|access key|clé d['’]accès|frase (?:de contraseña|secreta|de acesso|de senha)|clave de acceso|chave de acesso|kata sandi(?:nya)?|كلمة المرور/iy;
const typeName = /^(?:str|string|undefined|none|required|optional|unknown|number|boolean|object|function|symbol|bigint|any|void|never)$/i;

function mixed(value: string, minimum = 6) {
  return value.length >= minimum && /\p{L}/u.test(value) && /[\p{N}!@#$%^*+=~_/-]/u.test(value)
    && !/[()[\]{}<>]|^__\w+__$|^[\w$]+(?:\??\.#?[\w$]+)+$/.test(value);
}

export function secretName(name: string) {
  if (!candidate.test(name)) return false;
  if (/(?:password|passwd|passphrase|secret)$/i.test(name)) return true;
  const key = name.replace(/([A-Z])([A-Z][a-z])/g, '$1_$2').replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[.-]/g, '_').toLowerCase();
  if (/(?:^|_)(?:passwort|kennwort|zugangsschlüssel|geheimnis|passsatz|contraseña|clave|secreto|senha|segredo|şifre|parola|sandi|密码|パスワード|비밀번호)$/.test(key)) return true;
  phrases.lastIndex = 0;
  if (phrases.test(name) && phrases.lastIndex === name.length) return true;
  return /(?:^|_)(?:pass|pwd|passcode|passwords|secrets|credentials?|jwt|(?:access|auth)?token|(?:api|private|secret|access|encryption|signing)_?key|secret_access_key|secret_key_base|client_secret_value|authorization|cookie)$/.test(key);
}

// Return the original value for references and existing markers.
function concealed(value: string) {
  const fallback = /^(\$\{[A-Z_][A-Z_0-9]*:-)([\s\S]*)\}$/.exec(value);
  if (fallback) return fallback[1] + (fallback[2] ? marker : '') + '}';
  if (/^\$(?:[A-Z_][A-Z_0-9]*|\{[A-Z_][A-Z_0-9]*\})$/.test(value)) return value;
  return /^(?:true|false|null|\[hidden\]|\[redacted(?:#\d+)?\]|process\.env\.\w+|os\.environ\[(?:"\w+"|\\"\w+\\"|'\w+')\])?$/i.test(value.trim()) ? value : marker;
}

function spaces(s: string, i: number) {
  while (s[i] === ' ' || s[i] === '\t' || s[i] === '\u00a0' || s[i] === '\u202f') i++;
  return i;
}

// A quoted shell word, JSON string, or JSON string inside another string.
// A run of backslashes belongs to the quote only at the matching escape level.
type Closing = (i: number, quote: string, escaped: boolean) => number;

function closing(s: string, i: number, quote: string, escaped: boolean) {
  let slashes = 0;
  for (; i < s.length; i++) {
    if (s[i] === quote && (escaped ? slashes % 4 === 1 : slashes % 2 === 0)) return i - Number(escaped);
    slashes = s[i] === '\\' ? slashes + 1 : 0;
  }
  return i;
}

function schemeEnd(s: string, start: number, end: number) {
  let j = start;
  while (j < end && /[\w.+-]/.test(s.charAt(j))) j++;
  const next = spaces(s, j);
  return j > start && next > j && next < end ? next : start;
}

export function concealField(name: string, value: string) {
  const start = /^(?:proxy-)?authorization$/i.test(name) ? schemeEnd(value, 0, value.length) : 0;
  return value.slice(0, start) + concealed(value.slice(start));
}

// An inline JSON container is a single assignment. Skip quoted delimiters
// and consume malformed input once, without searching again from each opener.
function containerEnd(s: string, start: number, escaped: boolean, close: Closing) {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === '"') i = close(i + 1, '"', escaped) + Number(escaped);
    else if (c === '[' || c === '{') depth++;
    else if ((c === ']' || c === '}') && --depth === 0) return i + 1;
  }
  return s.length;
}

// Require stronger evidence inside longer lists, where adjacent items
// often just name fields. Use the same rule for JSON and code fragments.
function pair(s: string, start: number, after: number, name: string) {
  let comma = after;
  while (/\s/.test(s.charAt(comma))) comma++;
  if (s[comma] !== ',') return;
  let quote = comma + 1;
  while (/\s/.test(s.charAt(quote))) quote++;
  if (s[quote] !== '"' && s[quote] !== "'") return;
  const end = closing(s, quote + 1, s.charAt(quote), false);
  if (end === s.length) return;
  let next = end + 1;
  while (/\s/.test(s.charAt(next))) next++;
  const right = s[next];
  if (right === ':') return;
  let left = start - 1;
  while (left >= 0 && /\s/.test(s.charAt(left))) left--;
  const two = (s[left] === '[' && right === ']') ||
    (s[left] === '(' && right === ')' && !/\w/.test(s.charAt(left - 1)));
  const value = s.slice(quote + 1, end);
  const env = /^[A-Z0-9]+_[A-Z0-9_]+$/;
  if (env.test(name) && !env.test(value)) return { quote, end };
  // Treat common labels and snake_case identifiers as field names.
  const field = /^(?:id|user|username|name|email|login|signin|state|status|type|key|value|role|host|port|url|code|[a-z]+(?:_[a-z]+)+(?:_[a-z]\d+)?)$/i;
  if (!field.test(value) && !secretName(value) && (mixed(value, 0) || two)) return { quote, end };
}

// Keep a chat command inside a JSON string from consuming the surrounding
// syntax. Preserve the spelling of untouched strings, whitespace and numbers.
function hideJson(s: string, keys: Hide) {
  if (!/^\s*[\[{"]/.test(s)) return;
  try { JSON.parse(s); } catch { return; }
  const parts: string[] = [];
  let from = 0, count = 0;
  const field = /\s*:\s*/y;
  for (let i = 0; i < s.length;) {
    const start = s.indexOf('"', i);
    if (start < 0) break;
    i = closing(s, start + 1, '"', false) + 1;
    const raw: string = JSON.parse(s.slice(start, i));
    field.lastIndex = i;
    const key = field.test(s);
    const secret = secretName(raw);
    if (!key && secret) {
      const item = pair(s, start, i, raw);
      if (item) {
        i = item.end + 1;
        const decoded: string = JSON.parse(s.slice(item.quote, i));
        const shown = concealed(decoded);
        if (shown !== decoded) {
          parts.push(s.slice(from, item.quote), JSON.stringify(shown));
          from = i;
          count++;
        }
        continue;
      }
    }
    if (!key || !secret) {
      const shown = hideText(raw, keys);
      if (shown.count) {
        parts.push(s.slice(from, start), JSON.stringify(shown.text));
        from = i;
        count += shown.count;
      }
      continue;
    }
    const value = field.lastIndex;
    i = value;
    if (s[i] === '"') i = closing(s, i + 1, '"', false) + 1;
    else if (s[i] === '[' || s[i] === '{') i = containerEnd(s, i, false, (j, q) => closing(s, j, q, false));
    else while (i < s.length && !/[\s,}\]]/.test(s.charAt(i))) i++;
    const original = s.slice(value, i);
    const decoded: string = s[value] === '"' ? JSON.parse(original) : original;
    const shown = concealField(raw, decoded);
    if (shown === decoded) continue;
    parts.push(s.slice(from, value), JSON.stringify(shown));
    from = i;
    count++;
  }
  return { text: count ? parts.join('') + s.slice(from) : s, count };
}

function hideCredentials(s: string) {
  // A failed search proves that later openers at this escape level have
  // no closer either. Only scan to the line break on subsequent failures.
  const missing = new Set<string>();
  const close: Closing = (i, quote, escaped) => {
    const kind = escaped ? '\\"' : quote;
    if (!missing.has(kind)) {
      const end = closing(s, i, quote, escaped);
      if (end < s.length) return end;
      missing.add(kind);
    }
    while (i < s.length && !/[\r\n]/.test(s.charAt(i))) i++;
    return i;
  };
  const parts: string[] = [];
  let from = 0, count = 0;
  function mask(start: number, end: number, json = false, escaped = false) {
    const value = s.slice(start, end);
    const replacement = concealed(value);
    if (replacement === value) return;
    const q = json ? (escaped ? '\\"' : '"') : '';
    parts.push(s.slice(from, start), q + replacement + q);
    from = end;
    count++;
  }

  // Consume each identifier once, even when it has no separator. Values and
  // URL authorities advance the same cursor, including on malformed input.
  const tokens = /パスワード(?=は)|비밀번호(?=[는가])|密码(?=[是为])|:\/\/|[\p{L}\p{M}\p{N}_.-]+/gu;
  const copula = /(?:is|ist|lautet|est|es|é|è|adalah|ialah|هي|هو)(?=[ \t:：])/iy;
  const assignment = /[\w.-]+=/y;
  const separator = /===?|!==?|=>|:=|:\*\*|\?:|[:=：]/y;
  const expression = /(?:(?:await|new)[ \t]+)?[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)*\(/y;
  const lookup = /os\.environ\[(?:"\w+"|\\"\w+\\"|'\w+')\]/y;
  let nextAssignment = -1;
  let previous = '', command = '', netrc = false;
  let line = 0, first = spaces(s, 0), cursor = 0;
  for (let match; (match = tokens.exec(s));) {
    phrases.lastIndex = match.index;
    const name = phrases.exec(s)?.[0] ?? match[0];
    let i = tokens.lastIndex = match.index + name.length;
    // Track context once, including line breaks inside consumed values.
    for (; cursor < match.index; cursor++) {
      const c = s[cursor];
      if (c === '\n' || c === '\r') {
        line = cursor + 1;
        first = spaces(s, line);
      }
      if (/[\r\n;|&]/.test(s.charAt(cursor))) {
        previous = command = '';
        if (!/[\r\n]/.test(s.charAt(cursor))) netrc = false;
      }
    }
    const before = previous;
    previous = name.toLowerCase();
    if (match.index === first || name === 'machine') {
      netrc = name === 'machine' || name === 'default' || (netrc && /^(?:login|password|account)$/.test(name));
    }
    if (previous === 'user' && /^(?:create|alter)$/.test(before)) command = 'sql';
    if (/^(?:mysql|sshpass|docker)$/.test(name)) command = name;
    else if (command === 'docker') command = name === 'login' ? 'docker login' : '';
    if (name === '://') {
      let colon = -1, at = -1;
      for (; i < s.length && !/[\s/?#"'<>]/.test(s.charAt(i)); i++) {
        if (s[i] === ':' && colon < 0) colon = i;
        if (s[i] === '@') at = i;
      }
      if (colon >= 0 && at > colon && !/^\$\{\w+\(\w+\)\}$/.test(s.slice(colon + 1, at))) mask(colon + 1, at);
      tokens.lastIndex = i;
      continue;
    }
    const user = name === '-u' || name === '--user';
    const short = /^(?:mysql|sshpass|docker login)$/.test(command) && name.startsWith('-p');
    const flag = short || user || /^--(?:password|pass|token|api-key|secret)$/.test(name);
    const identified = before === 'identified' && previous === 'by';
    if (!flag && !identified && !secretName(name)) continue;
    const outer = s[match.index - 1];
    const escapedKey = s[i] === '\\' && s[i + 1] === '"';
    const quotedKey = !short && (escapedKey ? outer === '"' : outer === s[i] && (outer === '"' || outer === "'"));
    if (!quotedKey && /['"]/.test(outer ?? '') && /[:=]/.test(s.charAt(i)) && s[i + 1] === outer) continue;
    if (quotedKey) i += escapedKey ? 2 : 1;
    if (quotedKey && !escapedKey) {
      const item = pair(s, match.index - 1, i, name);
      if (item) {
        mask(item.quote + 1, item.end);
        tokens.lastIndex = item.end + 1;
        continue;
      }
      const bracket = spaces(s, i);
      if (s[bracket] === ']') {
        const equals = spaces(s, bracket + 1);
        if (s[equals] !== '=' || s[equals + 1] === '=' || s[equals + 1] === '>') continue;
        i = bracket + 1;
      }
    }
    const sep = spaces(s, i);
    const xml = outer === '<' && s[i] === '>';
    let left = match.index;
    while (left > line && /[ \t]/.test(s.charAt(left - 1))) left--;
    if (xml || (s[left - 1] === '|' && s[sep] === '|' && (left - 1 === first || left < match.index))) {
      i = spaces(s, sep + 1);
      let end = i;
      while (end < s.length && s[end] !== (xml ? '<' : '|') && !/[\r\n]/.test(s.charAt(end))) end++;
      if (xml && !s.startsWith('</' + name + '>', end)) continue;
      tokens.lastIndex = end;
      while (end > i && /[ \t]/.test(s.charAt(end - 1))) end--;
      mask(i, end);
      continue;
    }
    separator.lastIndex = sep;
    const op = separator.exec(s)?.[0];
    let indented = false, sentence = false, continued = false, block = false;
    copula.lastIndex = sep;
    if (short && (name.length > 2 || (sep === i && !op))) i = match.index + 2;
    else if (op) {
      i = spaces(s, sep + op.length);
      if (op === ':' && /[|>]/.test(s.charAt(i)) && /[\r\n]/.test(s.charAt(spaces(s, i + 1)))) {
        block = true;
        i = spaces(s, i + 1);
      }
      if (op === ':' && /[\r\n]/.test(s.charAt(i))) {
        if (quotedKey) continue; // Multiline JSON was handled by hideJson.
        const next = i + (s.startsWith('\r\n', i) ? 2 : 1);
        i = spaces(s, next);
        if (i - next <= first - line && !(block && /[\r\n]/.test(s.charAt(i)))) continue;
        indented = true;
      }
    } else if (sep > i && (flag || identified || before === 'setx' ||
        (previous === 'password' && (netrc || before === 'with' || command === 'sql')))) i = sep;
    else if ((name === 'パスワード' && s[sep] === 'は') || (name === '密码' && /[是为]/.test(s.charAt(sep))) ||
             (name === '비밀번호' && /[는가]/.test(s.charAt(sep)))) {
      sentence = true;
      i = sep + 1;
    } else if (sep > i && copula.test(s)) {
      sentence = true;
      i = copula.lastIndex;
    } else if (sep > i && /^(?:şifre|parola|sandi|kata sandi(?:nya)?|كلمة المرور|비밀번호)$/i.test(name)) {
      sentence = true;
      i = sep;
    } else if (sep > i && match.index === first && /^[A-Z0-9]+_[A-Z0-9_]+$/.test(name)) {
      // Bare pairs must occupy the entire line.
      i = sep;
      let j = i;
      while (j < s.length && !/\s/.test(s.charAt(j))) j++;
      if (!/^(?:$|[\r\n])/.test(s.charAt(spaces(s, j)))) continue;
    } else continue;
    if (sentence) {
      i = spaces(s, i);
      if (s[i] === ':' || s[i] === '：') i = spaces(s, i + 1);
    }
    if (s[i] === '\\' && /[\r\n]/.test(s.charAt(i + 1))) {
      continued = true;
      i = spaces(s, i + (s[i + 1] === '\r' && s[i + 2] === '\n' ? 3 : 2));
    }
    // A YAML scalar keeps its indicator and indentation, a list keeps each dash.
    if (block || (indented && s.startsWith('- ', i))) {
      while (i < s.length && (block || s.startsWith('- ', i))) {
        const start = block ? i : spaces(s, i + 1);
        let end = start;
        while (end < s.length && !/[\r\n]/.test(s.charAt(end))) end++;
        tokens.lastIndex = end;
        let last = end;
        while (last > start && /[ \t]/.test(s.charAt(last - 1))) last--;
        if (!block && /['"]/.test(s.charAt(start)) && s[last - 1] === s[start] && last > start + 1) mask(start + 1, last - 1);
        else mask(start, last);
        const next = end + (s.startsWith('\r\n', end) ? 2 : 1);
        i = spaces(s, next);
        if (i - next <= first - line && !/[\r\n]/.test(s.charAt(i))) break;
      }
      continue;
    }
    const header = op === ':' && (match.index === first || /['"]/.test(outer ?? '')) && /^(?:proxy-)?authorization$|^(?:set-)?cookie$/i.test(name);
    const auth = /authorization$/i.test(name);
    const quotedUser = user && (s[i] === '"' || s[i] === "'");
    if (user && !quotedUser) {
      while (i < s.length && !/[:\s]/.test(s.charAt(i))) i++;
      if (s[i] !== ':') continue;
      i++;
    }
    const escaped = s[i] === '\\' && s[i + 1] === '"';
    const opener = s.charAt(i + Number(escaped));
    const quote = sentence && opener === '「' ? '」' : sentence && opener === '“' ? '”' : opener;
    const quoted = quote !== opener || quote === '`' || quote === '"' || quote === "'";
    if (!quoted) {
      if (identified) continue;
      if (!quotedKey && !flag && !indented && s[i] === '[' && match.index !== first && op !== '=') continue;
      expression.lastIndex = lookup.lastIndex = i;
      if (!flag && !quotedKey && op && expression.test(s)) continue;
      if (lookup.test(s) && /^(?:$|[\s,;&'"})])/.test(s.charAt(lookup.lastIndex))) {
        tokens.lastIndex = lookup.lastIndex;
        continue;
      }
    }
    let end = i;
    if (quoted) {
      i += escaped ? 2 : 1;
      end = close(i, quote, escaped);
      tokens.lastIndex = end + (s[end + Number(escaped)] === quote ? 1 + Number(escaped) : 0);
    } else if (s[i] === '[' || (quotedKey && s[i] === '{')) {
      end = containerEnd(s, i, escapedKey, close);
      tokens.lastIndex = end;
    } else {
      if (s.startsWith('${', i)) {
        while (end < s.length && !/[}\r\n]/.test(s.charAt(end))) end++;
        if (s[end] === '}') end++;
      }
      const stop = indented ? /[\r\n]/ : header && !quotedKey
        ? outer === '"' ? /[\r\n"]/ : outer === "'" ? /[\r\n']/ : /[\r\n]/
        : /[\s,;&'"}]/;
      while (end < s.length && !stop.test(s.charAt(end))) end++;
      tokens.lastIndex = end;
      while (end > i && /[ \t]/.test(s.charAt(end - 1))) end--;
    }
    if (auth) i = schemeEnd(s, i, end);
    if (quotedUser) {
      while (i < end && s[i] !== ':') i++;
      if (i === end) continue;
      i++;
    }
    // Keep sentence endings outside the hidden value, even without spaces.
    if (sentence && !quoted) {
      if (s[end - 1] === '。') end--;
      if (name === 'パスワード') end -= /です[.]?$/.exec(s.slice(i, end))?.[0].length ?? 0;
      if (name === '비밀번호') end -= /(?:입니다|이에요|예요)[.]?$/.exec(s.slice(i, end))?.[0].length ?? 0;
    }
    const value = s.slice(i, end);
    if (!quoted && !quotedKey && previous === 'token' && /^\d{1,5}$/.test(value)) continue;
    if (!quoted && op === '=' && /^!\w+$/.test(value) && s.startsWith('&&', spaces(s, end))) continue;
    // Fetch credentials are a policy enum in object literals and comparisons.
    if (quoted && /(?:^|\.)credentials$/.test(previous) && op && /^(?::|==|!=)/.test(op) && !quotedKey && match.index !== first &&
        /^(?:omit|include|same-origin)$/.test(value)) continue;
    if (quoted && op && /^(?:==|!=)/.test(op) && typeName.test(value)) continue;
    if (!quoted && !flag && !quotedKey && (op || sentence)) {
      if (typeName.test(value)) continue;
      if (!header && previous !== 'jwt' && /^[A-Za-z_]+(?:\.[A-Za-z_]+)+$/.test(value) && !value.startsWith('eyJ')) continue;
      const after = spaces(s, end);
      assignment.lastIndex = after;
      const direct = op === '=' && sep === match.index + name.length && i === sep + 1;
      const shell = direct && (match.index === nextAssignment || before === 'export' || outer === '?' || outer === '&' ||
        /^[A-Z_0-9]+$|^[a-z0-9]+_[a-z0-9_]+$/.test(name) || (after > end && assignment.test(s)));
      if (shell) nextAssignment = after;
      const single = match.index === first && /^(?:=|:|：|:=)$/.test(op ?? '') && (!s[after] || /[\r\n#]/.test(s.charAt(after)));
      if (!single && !shell && !header && !continued && !indented && op !== ':**' && !mixed(value, sentence ? 0 : 6)) continue;
    }
    mask(i, end, !quoted && quotedKey, escapedKey);
  }
  return { text: count ? parts.join('') + s.slice(from) : s, count };
}

// Mask assignments before the key reader can consume an entire encoded word
// including its field name. A PEM needs its opening line to find the rest of
// the block, so let the key reader consume that first.
function hideText(value: string, keys: Hide) {
  const first = value.includes('-----BEGIN') ? keys(value) : { text: value, count: 0 };
  const credentials = hideCredentials(first.text);
  const last = keys(credentials.text);
  return { text: last.text, count: first.count + credentials.count + last.count };
}

export function hideForExport(value: string, keys: Hide) {
  if (!candidate.test(value)) return keys(value);
  return hideJson(value, keys) ?? hideText(value, keys);
}
