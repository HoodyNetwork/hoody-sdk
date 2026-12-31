// Own layout = one page stylesheet declaration deciding spacing, size, grid or flex
// (including direction and wrapping), alignment, position, border, radius, shadow
// or type that a shared part should own, including page variables feeding them.
// Count each such style value and every class on a shared part. Ignore values that
// only remove something (0, none, auto, inherit, initial, unset). This definition
// is fixed. A new idea gets a new rule with its own number.
'use strict';
const started = performance.now();
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const installed = path.resolve(__dirname, '../..');
const comparing = require.main === module && process.argv.includes('--compare');
// The parsers: from the node_modules beside this tree, else from the folder HUB_LINT_MODULES names. Comparing two lists needs none.
const parsers = ['typescript', 'postcss', 'postcss-value-parser'];
const modules = [path.resolve(installed, '../node_modules'), process.env.HUB_LINT_MODULES && path.resolve(process.env.HUB_LINT_MODULES)].find(p => p && parsers.every(n => fs.existsSync(path.join(p, n))));
if (!comparing && !modules) {
  const missing = `Nothing was checked: ${parsers.join(', ')} not found. Install the packages beside this tree, or set HUB_LINT_MODULES to a node_modules folder that has them.`;
  if (require.main !== module) throw Error(missing);
  console.error(missing);
  process.exit(2);
}
const ts = !comparing && require(path.join(modules, 'typescript'));
const postcss = !comparing && require(path.join(modules, 'postcss'));
const parseValue = !comparing && require(path.join(modules, 'postcss-value-parser'));

// The import is always derived from the same public name as the JSX.
const examples = {
  lazyPanel: "const CodeSheet = lazyPanel(() => import('./parts/CodeSheet'), 'CodeSheet');",
  SignText: `<SignText sign={{ icon: 'home' }}>Home</SignText>`,
  ItemList: `<ItemList label="Computers" items={[{ id: 'a', title: 'Atlas', status: { tone: 'ok', label: 'Online' } }]} />`,
  ListRow: `<ListRow id="a" name="Atlas" line="Computer" state={{ tone: 'ok', label: 'Online' }} />`,
  GroupHead: '<GroupHead name="Computers" count="2 online" />',
  WayRow: '<WayRow id="a" name="Atlas" onOpen={openComputer} />',
  DataTable: `<DataTable label="Computers" data={[{ name: 'Atlas' }]} columns={[{ accessorKey: 'name', header: 'Computer' }]} search />`,
  ListBar: '<ListBar search={search} />',
  ListDetailPage: '<ListDetailPage list={computers} detail={null} />',
  ListPane: '<ListPane foot="2 online">{computers}</ListPane>',
  SettingRow: '<SettingRow fact label="Computer">Atlas</SettingRow>',
  ValueRow: '<ValueRow label="Computer" value="Atlas" />',
  SettingSwitch: '<><SettingSwitch label="Bot updates" isSelected={on} onChange={setOn} />{on && updates}</>',
  SwitchRow: '<SwitchRow name="Bot updates" line="Show new messages." isOn={on} onChange={setOn}>{updates}</SwitchRow>',
  AnatomySection: '<AnatomySection id="keys" title="Keys">{keys}</AnatomySection>',
  Section: '<Section title="Keys">{keys}</Section>',
  PageHeader: '<PageHeader title="Computers" />',
  Drawer: '<Drawer resizeKey="keys" overlayId="keys" title="Keys" isOpen={on} onOpenChange={setOn}>{keys}</Drawer>',
  FieldRow: '<FieldRow><TextField label="Computer" /></FieldRow>',
  FormRow: '<FormRow label="Computer"><input name="computer" /></FormRow>',
  ModelLine: '<ModelLine model={model} level={level} />',
  EmptyState: '<EmptyState title="No keys yet" />',
  Button: '<Button onPress={openComputer}>Open computer</Button>',

  // Other public parts that carry page classes. Keep the part and drop the override.
  Band: '<Band>Computer offline</Band>',
  CardGrid: `<CardGrid label="Computers" items={['Atlas']} keyOf={x => x} textOf={x => x} renderCard={x => x} onPick={pick} />`,
  Checkbox: '<Checkbox label="Show keys" />',
  CheckboxGroup: '<CheckboxGroup label="Computers">{options}</CheckboxGroup>',
  CodeLine: '<CodeLine value="atlas" />',
  ComputerMark: '<ComputerMark color={null} />',
  ComputerPicker: '<ComputerPicker label="Computer" computers={[]} value={undefined} onChange={pick} />',
  CutFrame: '<CutFrame>{computers}</CutFrame>',
  DashboardPage: `<DashboardPage header={{ title: 'Computers' }}>{computers}</DashboardPage>`,
  DetailHeader: '<DetailHeader title="Atlas" />',
  DetailPage: `<DetailPage header={{ title: 'Atlas' }}>{keys}</DetailPage>`,
  Disclosure: '<Disclosure title="Keys">{keys}</Disclosure>',
  Facts: `<Facts label="Details" items={[{ label: 'Computer', value: 'Atlas' }]} />`,
  FormSection: '<FormSection title="Computer">{fields}</FormSection>',
  Icon: '<Icon name="plus" />',
  IconButton: '<IconButton icon="plus" label="Add key" onPress={addKey} />',
  InfoTip: '<InfoTip subject="Key" text="The key identifies this computer." />',
  Link: '<Link href="/computers">Computers</Link>',
  LinkButton: '<LinkButton href="/computers">Computers</LinkButton>',
  Meter: '<Meter label="Storage" value={40} />',
  Monogram: '<Monogram name="Atlas" />',
  Popover: '<Popover label="Keys" trigger={<button>Show keys</button>}>{keys}</Popover>',
  RadioGroup: `<RadioGroup label="Computer" options={[{ value: 'a', label: 'Atlas' }]} value="a" onChange={pick} />`,
  Row: '<Row>{actions}</Row>',
  ScrollRegion: '<ScrollRegion label="Keys">{keys}</ScrollRegion>',
  SearchField: '<SearchField label="Search computers" />',
  Skeleton: '<Skeleton />',
  Splitter: '<Splitter orientation="vertical" label="Computers" value={50} onStep={move} onEqualise={centre} />',
  Stack: '<Stack>{computers}</Stack>',
  StatusPill: '<StatusPill tone="ok">Online</StatusPill>',
  StatusToggle: '<StatusToggle isPressed={on} onPress={() => setOn(!on)}>Updates</StatusToggle>',
  Switch: '<Switch label="Bot updates" isSelected={on} onChange={setOn} />',
  Tag: '<Tag>Computer</Tag>',
  TextButton: '<TextButton onPress={openComputer}>Open computer</TextButton>',
  TextField: '<TextField label="Computer" />',
  Toolbar: '<Toolbar label="Computers" start={actions} />',
  Widget: '<Widget title="Computers">{computers}</Widget>',
};
const previous = {
  ListRow: 'ItemList', WayRow: 'ItemList', ListBar: 'DataTable', ListPane: 'ListDetailPage',
  SwitchRow: 'SettingSwitch', ValueRow: 'SettingRow', Section: 'AnatomySection',
  FormRow: 'FieldRow',
};
const PARTS = { ...Object.fromEntries(Object.keys(examples).map(k => [k, k])), ...previous, GroupHead: 'ItemList' };
const disabledButton = '<Button isDisabled disabledReason="Choose a computer first" onPress={openComputer}>Open computer</Button>';
const lineFor = (name, code = examples[name]) => `    import { ${name === 'FieldRow' ? 'FieldRow, TextField' : name} } from '@kit';\n    ${code}`;
function examplePart(parts, role) {
  const name = parts[role];
  return name === 'FieldRow' && !parts.TextField ? undefined : name;
}
function advice(reason, name, code) {
  if (!name) return reason + ' This Hub exports no suitable part. See HUB-GUIDE.md, “How a page is built”.';
  return reason + ` Use ${name}:\n` + lineFor(name, code);
}
const levels = {
  'part.factsInRow': 'stop', 'part.labelTwice': 'hint', // Hints: code alone can't tell whether an action or an empty list really waits for the switch beside it.
  'part.offButShown': 'hint', 'part.offNoWay': 'hint',
  'page.ownLayout': 'stop', 'page.inlineLayout': 'stop', 'page.partClass': 'stop', 'page.ownHead': 'stop',
  'kit.rawLayout': 'hint', 'kit.repeatedLayout': 'hint',
  'load.reactLazy': 'stop',
  'page.signInText': 'stop',
};
const pageRules = Object.keys(levels).filter(r => !r.startsWith('kit.'));
const kitRules = Object.keys(levels).filter(r => r.startsWith('kit.'));
function partsFor(barrel) {
  const exports = new Set();
  for (const s of ts.createSourceFile('index.ts', barrel, ts.ScriptTarget.Latest).statements) {
    if (ts.isExportDeclaration(s) && !s.isTypeOnly && s.exportClause && ts.isNamedExports(s.exportClause)) {
      for (const item of s.exportClause.elements) if (!item.isTypeOnly) {
        // The anatomy gate forbids these legacy exports on pages.
        const origin = s.moduleSpecifier?.text;
        if (origin === './controls/Tabs' && item.name.text === 'Tabs') continue;
        if (origin === './layouts/Layouts' && ['Section', 'Panel', 'PageFrame'].includes(item.name.text)) continue;
        exports.add(item.name.text);
      }
    }
    if (!s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) exports.add(s.name?.text);
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) exports.add(d.name.text);
  }
  const parts = Object.create(null);
  for (const name of exports) parts[name] = name;
  for (const [name, old] of Object.entries(previous)) parts[name] ||= parts[old];
  parts.GroupHead ||= parts.ListRow;
  return parts;
}

// Fixed CSS spelling pairs. A shorthand is always its own property.
const logical = new Map([
  ['width', 'inline-size'], ['height', 'block-size'],
  ['min-width', 'min-inline-size'], ['min-height', 'min-block-size'],
  ['max-width', 'max-inline-size'], ['max-height', 'max-block-size'],
  ['border-top-left-radius', 'border-start-start-radius'],
  ['border-top-right-radius', 'border-start-end-radius'],
  ['border-bottom-left-radius', 'border-end-start-radius'],
  ['border-bottom-right-radius', 'border-end-end-radius'],
]);
for (const [edge, side] of Object.entries({ left: 'inline-start', right: 'inline-end', top: 'block-start', bottom: 'block-end' })) {
  logical.set(edge, 'inset-' + side);
  for (const prefix of ['margin-', 'padding-']) logical.set(prefix + edge, prefix + side);
  for (const suffix of ['', '-width', '-style']) logical.set('border-' + edge + suffix, 'border-' + side + suffix);
}
const propertyKind = prop => prop.startsWith('--') ? '--*' : logical.get(prop) || prop;

const reset = /^(?:(?:[+-]?(?:0+\.?0*|\.0+)(?:[a-z]+|%)?|none|auto|normal|static|nowrap|inherit|initial|unset|revert|revert-layer)(?:\s+|$))+$/i;
// A colour alone is no layout, also on a border.
const layout = /^(?!.*-color$)(?:(?:padding|margin|grid|inset|border|font).*|(?:row-|column-)?gap|(?:min-|max-)?(?:width|height|inline-size|block-size)|flex(?:-.*)?|(?:align|justify|place)-.*|position|top|bottom|left|right|.*radius|box-shadow|line-height|letter-spacing)$/;
const display = /^(?:inline-)?(?:flex|grid)$/i;
const length = /^(?:px|r?em|r?ch|r?ex|r?cap|r?ic|r?lh|fr|cm|mm|in|pc|pt|q|%|[lds]?v(?:[hwib]|min|max)|cq(?:[hwib]|min|max))$/i;
function measured(value, tokens = true) {
  let yes = false;
  parseValue(value).walk(n => {
    if (n.type === 'function' && !/^(?:calc|var|clamp|min|max|minmax|repeat|fit-content)$/i.test(n.value)) return false;
    if (n.type !== 'word') return;
    const unit = parseValue.unit(n.value);
    if ((unit && length.test(unit.unit) && Number(unit.number)) || tokens && /^--(?:sp|gap|radius|fs|t|tracking|bw)(?:-|$)/.test(n.value)) yes = true;
  });
  return yes;
}
function declarations(rows, emit) {
  // Follow local variables backwards, including unitless factors of calc().
  const used = new Set();
  const defs = new Map();
  const follow = value => {
    for (const m of value.matchAll(/var\(\s*(--[\w-]+)/gi)) used.add(m[1]);
  };
  for (const row of rows) {
    const { prop, value } = row;
    if (reset.test(value) || !value) continue;
    if (prop.startsWith('--')) {
      if (!defs.has(prop)) defs.set(prop, []);
      defs.get(prop).push(row);
      if (measured(value) || display.test(value)) used.add(prop);
    } else if (layout.test(prop) || (prop === 'display' && display.test(value))) {
      emit(row);
      follow(value);
    }
  }
  for (const name of used) for (const row of defs.get(name) || []) follow(row.value);
  for (const name of used) for (const row of defs.get(name) || []) emit(row);
}
function css(text, emit) {
  const rows = [];
  postcss.parse(text, { from: undefined }).walkDecls(d => {
    const { line, column } = d.source.start;
    let scope = d.parent;
    while (scope && !scope.selector) scope = scope.parent;
    rows.push({ original: d.prop, selector: scope?.selector, prop: d.prop.startsWith('--') ? d.prop : d.prop.toLowerCase(), value: d.value.trim(), kind: d.parent.selector || '', line, column });
  });
  declarations(rows, emit);
}

function unwrap(n) {
  while (n && (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n)
    || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n))) n = n.expression;
  return n;
}
function keyOf(n) {
  if (ts.isComputedPropertyName(n)) {
    const k = unwrap(n.expression);
    return ts.isStringLiteralLike(k) ? k.text : undefined;
  }
  return n.text;
}
const K = ts.SyntaxKind;
// Lower ranks win even when different importers share a selector.
const roles = ['GroupHead', 'ListRow', 'SwitchRow', 'PageHeader', 'Section', 'FormRow', 'ListBar', 'Drawer', 'ValueRow', 'Section'];
const isMap = n => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'map';
function children(tag) {
  return ts.isJsxOpeningElement(tag) ? tag.parent.children.filter(n =>
    !(ts.isJsxText(n) && n.containsOnlyTriviaWhiteSpaces || ts.isJsxExpression(n) && !n.expression)) : [];
}
function groupHead(tag, info) {
  const node = tag.parent.openingElement === tag ? tag.parent : tag;
  const siblings = node.parent.children;
  if (!siblings || info.part === 'h1' || info.toggle) return false;
  if (!(info.heading || info.part === 'header' || info.role === 'heading' ||
        children(tag)[0]?.openingElement?.tagName.text === 'strong')) return false;
  const next = siblings.slice(siblings.indexOf(node) + 1).find(n => !ts.isJsxText(n) && !(ts.isJsxExpression(n) && !n.expression));
  if (!next) return false;
  if (ts.isJsxExpression(next)) return next.expression && isMap(unwrap(next.expression));
  const t = next.openingElement || next;
  return ['ul', 'ol', 'tbody', 'li', 'tr'].includes(t.tagName?.text) ||
    ts.isJsxOpeningElement(t) && children(t).some(c => ts.isJsxExpression(c) && isMap(unwrap(c.expression)));
}
function roleOf(tag, elements) {
  const e = elements.get(tag);
  if (groupHead(tag, e)) return 0;
  if (e.repeated || e.part === 'li' || e.part === 'tr') return 1;
  if (e.toggle) return 2;
  if (e.heading) return e.heading === 'h1' ? 3 : 4;
  const parent = elements.get(e.parent);
  if (e.controls === 1 && (e.label || parent?.label)) return 5;
  if (e.part === 'label' && parent?.controls === 1) return 5;
  if (e.search || e.filters > 1 || e.filters && parent?.filters > 1) return 6;
  if (e.drawer) return 7;
  const pair = children(tag);
  const first = pair[0]?.openingElement?.tagName.text;
  if (e.part === 'ValueRow' || e.part === 'SettingRow' && e.attrs.has('fact') ||
      pair.length === 2 && ['dt', 'label', 'span', 'strong', 'b'].includes(first) &&
      (ts.isJsxExpression(pair[1]) || ['dd', 'span', 'code', 'output', 'strong', 'b'].includes(pair[1]?.openingElement?.tagName.text))) return 8;
  return 9;
}

// Find the function that actually returns this node. An event handler or a
// discarded JSX expression in a map callback is not a repeated row.
function rendered(n, column) {
  let returns = false;
  for (let p = n.parent; p; n = p, p = p.parent) {
    if (ts.isReturnStatement(p)) returns = true;
    if (!ts.isFunctionLike(p)) continue;
    if (!returns && (p.body !== n || ts.isBlock(n))) return {};
    let outer = p.parent;
    while (ts.isParenthesizedExpression(outer)) outer = outer.parent;
    if (isMap(outer) && unwrap(outer.arguments[0]) === p) return { repeated: true };
    // A table cell is a renderer called once per record, including on a rail.
    if (ts.isPropertyAssignment(outer) && keyOf(outer.name) === 'cell') {
      const call = outer.parent.parent;
      if (ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) &&
          column(call.expression.expression) === 'createColumnHelper') return { repeated: true };
    }
    return { owner: p.name?.text || (ts.isVariableDeclaration(outer) && outer.name.text) };
  }
  return {};
}

function arrange(elements, column) {
  for (const [tag, e] of elements) {
    const { part, attrs } = e;
    const literal = name => {
      const value = attrs.get(name);
      return value && ts.isStringLiteralLike(value) ? value.text : undefined;
    };
    e.role = literal('role');
    e.toggle = ['Switch', 'SettingSwitch', 'SwitchRow', 'StatusToggle', 'PresentationSwitch'].includes(part);
    e.heading = /^h[1-4]$/.test(part) ? part : undefined;
    e.search = part === 'SearchField' || part === 'input' && literal('type') === 'search' ||
      e.role === 'searchbox' || part === 'DataTable' && attrs.has('search');
    const control = ['input', 'textarea', 'select', 'Select', 'Checkbox', 'Combobox', 'RadioGroup', 'FormRow'].includes(part) || part?.endsWith('Field');
    e.controls = control && !e.search ? 1 : 0;
    e.label = part === 'label' || attrs.has('label') || attrs.has('aria-label') || attrs.has('aria-labelledby');
    e.filters = part === 'FilterChips' || part === 'DataTable' && attrs.has('filters') ? 2 :
      Number(['select', 'Select', 'Combobox', 'FiltersButton', 'FilterChip'].includes(part));
    for (let p = tag.parent; p && !ts.isFunctionLike(p); p = p.parent) {
      if (ts.isJsxElement(p) && p.openingElement !== tag) { e.parent = p.openingElement; break; }
    }
    const parent = elements.get(e.parent);
    e.drawer = part === 'Drawer' || parent?.drawer;
    const where = parent || rendered(tag, column);
    e.repeated = where.repeated;
    e.owner = where.owner;
    // Pass evidence up in source order, so the first heading stays first.
    for (let a = parent; a; a = elements.get(a.parent)) {
      a.toggle ||= e.toggle;
      a.heading ||= e.heading;
      a.search ||= e.search;
      a.filters += e.filters;
      a.controls += e.controls;
      a.label ||= e.label;
    }
  }
}

const signFile = f => /^src\/(?:pages|shell)\/.*\.tsx$/.test(f) &&
  !/[/.](?:term|test|spec|scenarios?)\.|\/(?:__tests__|__mocks__|fixtures|scenarios?|tests|term)\//.test(f);
const signNames = new Set(['Icon', 'PixelSign', 'Monogram', 'BotMark', 'ComputerMark', 'CountryFlag', 'IconMark']);
const signPattern = new RegExp('\\b(?:' + [...signNames].join('|') + ')\\b');
const inlineWords = new Set(['span', 'bdi', 'bdo', 'b', 'strong', 'em', 'i', 'small', 'code', 'kbd', 'time', 'mark', 'a', 'u', 's', 'sub', 'sup', 'RowNote', 'InfoTip', 'Tag', 'Link', 'SignText']);

function signsInText(source, kit, at, hit, parts) {
  const nameOf = tag => kit(tag) || tag.getText(source);
  const visible = n => ts.isJsxText(n) ? n.text.trim() : !ts.isJsxExpression(n) || n.expression;
  function read(n, signs) {
    n = unwrap(ts.isJsxExpression(n) ? n.expression : n);
    if (!n) return false;
    if (ts.isJsxText(n) || ts.isStringLiteralLike(n)) return !!n.text.trim();
    if (ts.isTemplateExpression(n)) return true;
    if (ts.isCallExpression(n)) return ts.isIdentifier(n.expression) && n.expression.text === 't';
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return read(n.right, signs);
    if (ts.isConditionalExpression(n)) {
      const yes = read(n.whenTrue, signs);
      const no = read(n.whenFalse, signs);
      return yes || no;
    }
    const tag = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
    const name = tag && nameOf(tag.tagName);
    if (signNames.has(name)) {
      signs.push({ tag, name });
      return false;
    }
    const fragment = ts.isJsxFragment(n) || name === 'Fragment' || name === 'React.Fragment';
    if (fragment || name === 'span' && !tag.attributes.properties.length) {
      const children = n.children?.filter(visible) || [];
      if (children.length === 1) {
        const before = signs.length;
        const words = read(children[0], signs);
        return words || !fragment && signs.length === before;
      }
      if (fragment) return children.some(child => read(child, []));
    }
    return inlineWords.has(name);
  }
  function visit(n) {
    if (ts.isJsxAttribute(n) && ['mark', 'lead', 'leading'].includes(n.name.text)) return;
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      const children = n.children.filter(visible);
      if (children.length > 1) {
        const siblings = children.map(child => {
          const signs = [];
          return { signs, words: read(child, signs) };
        });
        for (const child of siblings) if (child.signs.length && siblings.some(other => other !== child && other.words)) {
          for (const { tag, name } of child.signs) {
            hit('page.signInText', at(tag), name, advice(name + ' stands beside words without a sign slot.', parts.SignText));
          }
        }
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(source);
}

function jsx(file, text, hit, emit, parts, index) {
  const signs = hit && signFile(file) && signPattern.test(text);
  if (file.startsWith('src/shell/') && !signs) return;
  const kitFile = file.startsWith('src/kit/');
  const heads = hit && !kitFile && (/\b(?:h1|PageHeader|data-hub-title)\b/.test(text) ||
    (text.includes('.module.css') && /\b(?:head|header|(?:page|column|screen)Head(?:er)?)\b/.test(text)));
  const semantic = hit && !kitFile && /\b(?:SettingRow|SettingSwitch|SwitchRow|ValueRow|isDisabled|disabledReason)\b/.test(text);
  const context = index && (text.includes('.css') || text.includes('createColumnHelper'));
  if (!signs && !heads && !semantic && !/\bstyle\b/.test(text) && !context) {
    if (kitFile) return;
    if (!text.includes('className') || !text.includes('@kit')) return;
    // A class on an intrinsic tag alone cannot restyle a kit component.
    if (!text.replace(/<[a-z][\w-]*\s+className\s*=/g, '').includes('className')) return;
  }
  // Install parents during the same pass that indexes declarations.
  const source = ts.createSourceFile(file, text, { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone });
  const sheetNames = new Set();
  const scopes = new Map(), tags = [], specs = [], calls = [], actionTypes = new Set();
  function bind(scope, name, data) {
    if (!ts.isIdentifier(name)) {
      for (const e of name.elements || []) if (e.name) bind(scope, e.name, {});
      return;
    }
    if (!scopes.has(scope)) scopes.set(scope, new Map());
    scopes.get(scope).set(name.text, { id: name.pos, ...data });
  }
  function visit(n, scope) {
    // Passing the whole module to another expression can hide any class.
    if (sheetNames.size && ts.isIdentifier(n) && sheetNames.has(n.text)) {
      const parent = n.parent;
      const sheet = binding(n)?.sheet;
      if (sheet && (parent.name !== n || ts.isShorthandPropertyAssignment(parent) || ts.isExportSpecifier(parent))) {
        let name = '*';
        if (ts.isPropertyAccessExpression(parent) && parent.expression === n) name = parent.name.text;
        if (ts.isElementAccessExpression(parent) && parent.expression === n && ts.isStringLiteralLike(parent.argumentExpression)) name = parent.argumentExpression.text;
        index.uses.push([sheet, name, 9]);
      }
    }
    if (n.kind <= K.LastToken || (n.kind >= K.FirstTypeNode && n.kind <= K.LastTypeNode)) return;
    if (index && ts.isExportDeclaration(n) && n.moduleSpecifier?.text?.endsWith('.css')) {
      index.uses.push([path.join(path.dirname(file), n.moduleSpecifier.text), '*', 9]);
    }
    if (ts.isImportDeclaration(n)) {
      const c = n.importClause, b = c?.namedBindings;
      const spec = n.moduleSpecifier.text;
      if ((index || heads && spec.endsWith('.module.css')) && c && !c.isTypeOnly && spec.startsWith('.')) {
        const target = path.join(path.dirname(file), spec);
        const sheet = target.endsWith('.css');
        const local = c.name || (b && ts.isNamespaceImport(b) && b.name);
        if (sheet && local) {
          if (index) sheetNames.add(local.text);
          bind(scope, local, { sheet: target });
        }
        if (sheet && !local && index) index.uses.push([target, '*', 9]);
        if (!sheet) for (const i of b?.elements || []) {
          bind(scope, i.name, { component: target.replace(/\.tsx?$/, '') + '.tsx#' + (i.propertyName || i.name).text });
        }
      }
      if (!c || !/^@kit(?:\/|$)/.test(n.moduleSpecifier.text)) return;
      for (const i of b?.elements || []) if ((i.propertyName || i.name).text === 'ActionSpec') actionTypes.add(i.name.text);
      if (c.isTypeOnly) return;
      if (c.name) bind(scope, c.name, { kit: 'default' });
      if (b && ts.isNamespaceImport(b)) bind(scope, b.name, { kit: '*' });
      else for (const item of b?.elements || []) if (!item.isTypeOnly) bind(scope, item.name, { kit: (item.propertyName || item.name).text });
      return;
    }
    if ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name) bind(scope, n.name, {});
    if (ts.isBlock(n) || ts.isFunctionLike(n) || ts.isForStatement(n) || ts.isForOfStatement(n) || ts.isForInStatement(n) || ts.isCatchClause(n)) scope = n;
    if (ts.isParameter(n) || ts.isVariableDeclaration(n)) bind(scope, n.name, {
      init: ts.isVariableDeclarationList(n.parent) && n.parent.flags & ts.NodeFlags.Const ? n.initializer : undefined,
    });
    if (context && ts.isCallExpression(n) && ts.isIdentifier(n.expression)) calls.push(n);
    if (semantic && n.type && (ts.isVariableDeclaration(n) || ts.isSatisfiesExpression(n) || ts.isAsExpression(n))) specs.push(n);
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) tags.push(n);
    ts.forEachChild(n, child => { child.parent = n; visit(child, scope); });
  }
  visit(source, source);
  if (signs) signsInText(source, kit, at, hit, parts);
  if (file.startsWith('src/shell/')) return;
  function binding(n, start = n.parent) {
    for (let p = start; p; p = p.parent) {
      const b = scopes.get(p)?.get(n.text);
      if (b) return b;
    }
  }
  function resolve(n) {
    n = unwrap(n);
    for (let i = 0; n && ts.isIdentifier(n) && i < 16; i++) {
      const init = binding(n)?.init;
      if (!init) break;
      n = unwrap(init);
    }
    return n;
  }
  function kit(n) {
    n = resolve(n);
    if (ts.isIdentifier(n)) return binding(n)?.kit;
    if (ts.isConditionalExpression(n)) {
      const a = resolve(n.whenTrue), b = resolve(n.whenFalse);
      if (ts.isIdentifier(a) && ts.isIdentifier(b) && binding(a)?.kit && binding(b)?.kit) {
        const left = binding(a).kit, right = binding(b).kit;
        return left === right ? left : [left, right].sort().join('|');
      }
    }
    if (ts.isPropertyAccessExpression(n)) {
      const root = resolve(n.expression);
      if (ts.isIdentifier(root) && binding(root)?.kit === '*') return n.name.text;
    }
  }
  function column(n) {
    const init = resolve(n);
    if (ts.isCallExpression(init)) return kit(init.expression);
  }
  function at(n) {
    const p = source.getLineAndCharacterOfPosition(n.getStart(source));
    return { line: p.line + 1, column: p.character + 1 };
  }
  function variants(n, fn, seen = new Set(), guards = []) {
    n = resolve(n);
    if (!n || seen.has(n)) return;
    seen.add(n);
    if (ts.isConditionalExpression(n)) {
      variants(n.whenTrue, fn, seen, [...guards, [n.condition, true]]);
      variants(n.whenFalse, fn, seen, [...guards, [n.condition, false]]);
    } else if (ts.isBinaryExpression(n) && [K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken].includes(n.operatorToken.kind)) {
      if (n.operatorToken.kind !== K.AmpersandAmpersandToken) variants(n.left, fn, seen, guards);
      variants(n.right, fn, seen, n.operatorToken.kind === K.AmpersandAmpersandToken ? [...guards, [n.left, true]] : guards);
    } else fn(n, guards);
  }
  function properties(n, fn, seen = new Set(), guards = []) {
    variants(n, (obj, tests) => {
      if (!ts.isObjectLiteralExpression(obj)) return;
      for (const p of obj.properties) {
        if (ts.isSpreadAssignment(p)) properties(p.expression, fn, seen, tests);
        else if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) fn(keyOf(p.name), p.initializer || p.name, p, tests);
      }
    }, seen, guards);
  }
  // The value as written in the code; undefined when it is only known while the page runs.
  function written(expr) {
    const n = resolve(expr);
    if (!n) return;
    if (ts.isStringLiteralLike(n) || ts.isNumericLiteral(n)) return n.text;
    if (ts.isPrefixUnaryExpression(n) && n.operator === K.MinusToken && ts.isNumericLiteral(n.operand)) return '-' + n.operand.text;
    if (!ts.isTemplateExpression(n)) return;
    let text = n.head.text;
    for (const s of n.templateSpans) {
      const value = written(s.expression);
      if (value === undefined) return;
      text += value + s.literal.text;
    }
    return text;
  }
  const styles = new Map();
  function style(name, expr, node, tag) {
    if (!name) return;
    const prop = name.startsWith('--') ? name : name.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
    variants(expr, v => {
      // A place or size worked out from data (a tile, a bar, a frame) can't come from a shared part.
      const value = written(v);
      if (value === undefined) return;
      if (!reset.test(value) && (prop !== 'display' || display.test(value))) styles.set(node, { prop, original: name, tag, value: value.trim(), kind: tag.tagName.getText(source), ...at(node) });
    });
  }
  const elements = new Map(), actions = new Map();
  function setAttr(attrs, k, v, guards) {
    attrs.set(k, v);
    if ((k === 'isDisabled' || k === 'disabledReason') && guards?.length) attrs.tests = guards;
  }
  for (const tag of tags) {
    const imported = kit(tag.tagName);
    const part = imported || (ts.isIdentifier(tag.tagName) && /^[a-z]/.test(tag.tagName.text) ? tag.tagName.text : undefined);
    const attrs = new Map();
    function attr(name, expr, node, guards) {
      setAttr(attrs, name, expr || node, guards);
      if (emit && name === 'style') properties(expr, (k, v, p) => style(k, v, p, tag));
      if (hit && !kitFile && imported && (name === 'style' || name === 'className') && !absent(expr)) {
        const owner = examplePart(parts, imported) || (['Panel', 'PageFrame'].includes(imported) ? parts.Section : undefined);
        const code = owner && !Object.hasOwn(examples, owner) ? `<${owner} {...props} />` : undefined;
        hit('page.partClass', at(node), imported, advice(`The page overrides ${tag.tagName.getText(source)} with ${name}. Remove ${name}.`, owner, code));
      }
    }
    for (const a of tag.attributes.properties) {
      if (ts.isJsxSpreadAttribute(a)) properties(a.expression, attr);
      else {
        const v = a.initializer;
        attr(a.name.text, v && ts.isJsxExpression(v) ? v.expression : v, a);
      }
    }
    elements.set(tag, { part, attrs, node: tag });
    if (semantic && (part === 'button' || part === 'Action' || part?.endsWith('Button'))) action(tag, attrs);
  }
  if (heads) countHeads();
  if (styles.size || context) {
    arrange(elements, column);
    if (context) collect();
    if (styles.size) declarations([...styles.values()], row => emit({ ...row, rank: roleOf(row.tag, elements) }));
  }
  // One site even when an h1 also carries the focus marker. Only trust a class read
  // from a page stylesheet. A plain "head" also needs a title inside it (cards,
  // toolbars and section toggles all use the same short class name).
  function countHeads() {
    function ownClass(tag) {
      const n = resolve(elements.get(tag)?.attrs.get('className'));
      if (!n || !(ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n))) return;
      const base = resolve(n.expression);
      const sheet = ts.isIdentifier(base) && binding(base)?.sheet;
      if (sheet && sheet.startsWith('src/pages/') && sheet.endsWith('.module.css')) return n.name?.text ?? written(n.argumentExpression);
    }
    const explicit = new Set();
    for (const [tag, { part, attrs }] of elements) {
      if (part === 'h1' || part === 'PageHeader' || tag.tagName.text === 'PageHeader' || attrs.has('data-hub-title')) explicit.add(tag);
    }
    const found = new Set(explicit);
    for (const [tag, { part }] of elements) {
      if (explicit.has(tag) || !['header', 'div', 'section'].includes(part)) continue;
      const name = ownClass(tag);
      let title = /^(?:page|column|screen)Head(?:er)?$/.test(name);
      if (!title && name !== 'head' && name !== 'header') continue;
      let marked = false;
      const seen = new Set();
      function visitChild(n) {
        if (!n || seen.has(n) || ts.isFunctionLike(n)) return;
        seen.add(n);
        if (ts.isJsxExpression(n)) return variants(n.expression, visitChild);
        if (ts.isJsxElement(n)) {
          marked ||= explicit.has(n.openingElement);
          title ||= /^(?:pageName|pageTitle|title)$/.test(ownClass(n.openingElement));
          n.children.forEach(visitChild);
        } else if (ts.isJsxFragment(n)) n.children.forEach(visitChild);
        else if (ts.isJsxSelfClosingElement(n)) marked ||= explicit.has(n);
      }
      if (ts.isJsxElement(tag.parent)) tag.parent.children.forEach(visitChild);
      if (title && !marked) found.add(tag);
    }
    for (const tag of found) hit('page.ownHead', at(tag), 'head', 'Hand header to the page layout, or use ColumnHead for a list column.');
  }
  function collect() {
    const id = name => name && file + '#' + name;
    function link(n, context) {
      if (!ts.isIdentifier(n)) return;
      const target = binding(n)?.component;
      if (target && (context.owner || context.repeated)) index.links.push([id(context.owner), target, context.repeated]);
    }
    for (const call of calls) {
      if (ts.isIdentifier(call.expression) && binding(call.expression)?.component) link(call.expression, rendered(call, column));
    }
    for (const [tag, e] of elements) {
      link(tag.tagName, e);
      if (!e.attrs.has('className')) continue;
      const seen = new Set();
      function use(expr) {
        const n = resolve(expr);
        if (!n || seen.has(n) || ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) return;
        seen.add(n);
        if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) {
          const base = resolve(n.expression);
          const sheet = ts.isIdentifier(base) && binding(base)?.sheet;
          if (sheet) {
            const key = resolve(n.argumentExpression);
            const name = n.name?.text ?? (key && ts.isStringLiteralLike(key) ? key.text : '*');
            index.uses.push([sheet, name, roleOf(tag, elements), id(e.owner)]);
            return;
          }
        }
        ts.forEachChild(n, use);
      }
      use(e.attrs.get('className'));
    }
  }

  if (!semantic) return;
  for (const n of specs) {
    if (ts.isTypeReferenceNode(n.type) && actionTypes.has(n.type.typeName.text)) {
      variants(n.initializer || n.expression, obj => {
        if (ts.isObjectLiteralExpression(obj)) action(obj, attrsOf(obj));
      });
    }
  }
  // Compare syntax with lexical bindings, so equal spellings in nested scopes stay distinct.
  function key(expr, depth = 0) {
    const n = resolve(expr);
    if (!n || depth > 12) return '';
    const sub = e => key(e, depth + 1);
    if (ts.isIdentifier(n)) return n.text + '#' + (binding(n)?.id ?? '');
    if (ts.isStringLiteralLike(n)) return n.text && JSON.stringify(n.text);
    if (ts.isPropertyAccessExpression(n)) return sub(n.expression) + (n.questionDotToken ? '?.' : '.') + n.name.text;
    if (ts.isCallExpression(n)) return sub(n.expression) + '(' + n.arguments.map(sub).join(',') + ')';
    if (ts.isPrefixUnaryExpression(n)) return n.operator + ':' + sub(n.operand);
    if (ts.isBinaryExpression(n)) return '(' + sub(n.left) + n.operatorToken.getText(source) + sub(n.right) + ')';
    if (ts.isConditionalExpression(n)) return '(' + sub(n.condition) + '?' + sub(n.whenTrue) + ':' + sub(n.whenFalse) + ')';
    return n.getText(source);
  }
  function absent(n) {
    n = resolve(n);
    return !n || n.kind === K.NullKeyword || n.kind === K.FalseKeyword || n.kind === K.VoidExpression ||
      (ts.isIdentifier(n) && n.text === 'undefined') || (ts.isStringLiteralLike(n) && !n.text);
  }
  // Which switch value makes this test true? Only follow simple boolean tests.
  function polarity(expr, x, depth = 0) {
    const n = resolve(expr);
    if (!n || depth > 12) return 0;
    if (key(n) === x) return 1;
    const sign = e => polarity(e, x, depth + 1);
    if (ts.isPrefixUnaryExpression(n) && n.operator === K.ExclamationToken) return -sign(n.operand);
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      if (op === K.AmpersandAmpersandToken || op === K.BarBarToken) {
        const l = sign(n.left), r = sign(n.right);
        return l && r && l !== r ? 0 : l || r;
      }
      if ([K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken, K.EqualsEqualsToken, K.ExclamationEqualsToken].includes(op)) {
        const b = resolve(n.right).kind;
        if (b === K.TrueKeyword || b === K.FalseKeyword) {
          const equal = op === K.EqualsEqualsEqualsToken || op === K.EqualsEqualsToken;
          return sign(n.left) * (equal === (b === K.TrueKeyword) ? 1 : -1);
        }
      }
    }
    return 0;
  }
  function depends(expr, x, depth = 0) {
    const n = resolve(expr);
    if (!n || depth > 12) return false;
    if (key(n) === x) return true;
    const has = e => depends(e, x, depth + 1);
    if (ts.isPrefixUnaryExpression(n)) return has(n.operand);
    if (ts.isBinaryExpression(n)) return has(n.left) || has(n.right);
    if (ts.isConditionalExpression(n)) return has(n.condition) || has(n.whenTrue) || has(n.whenFalse);
    if (ts.isCallExpression(n)) return n.arguments.some(has);
    return false;
  }
  // The switch's own value and what it is put together from: `on || justOn` is also `on`.
  function names(expr) {
    const n = resolve(expr);
    if (absent(n) || n.kind === K.TrueKeyword) return [];
    if (!ts.isBinaryExpression(n)) return [key(n)];
    const joined = [K.BarBarToken, K.QuestionQuestionToken, K.AmpersandAmpersandToken].includes(n.operatorToken.kind);
    return [key(n), ...(joined ? [...names(n.left), ...names(n.right)] : [])];
  }
  function whenOff(expr, x, depth = 0) {
    const n = resolve(expr);
    if (!n || depth > 12) return false;
    const off = e => whenOff(e, x, depth + 1);
    if (ts.isConditionalExpression(n)) {
      const p = polarity(n.condition, x);
      if (p && key(n.whenTrue) !== key(n.whenFalse)) return !absent(p < 0 ? n.whenTrue : n.whenFalse);
      return off(n.whenTrue) || off(n.whenFalse);
    }
    if (ts.isBinaryExpression(n) && [K.BarBarToken, K.QuestionQuestionToken].includes(n.operatorToken.kind)) {
      return off(n.left) || off(n.right);
    }
    return polarity(n, x) < 0;
  }

  const seenRows = new Set(), reported = new Set();
  function action(node, attrs) {
    const reasons = ['isDisabled', 'disabledReason'].map(k => attrs.get(k)).filter(v => !absent(v));
    if (!reasons.length || actions.has(node)) return;
    const part = elements.get(node)?.part;
    actions.set(node, {
      kind: part && part !== 'button' ? part : 'action',
      prop: absent(attrs.get('disabledReason')) ? 'isDisabled' : 'disabledReason',
      reasons, tests: attrs.tests || [], waits: !absent(attrs.get('waitsFor')),
    });
  }
  function attrsOf(obj) {
    const attrs = new Map();
    properties(obj, (k, v, p, guards) => setAttr(attrs, k, v, guards));
    return attrs;
  }
  const rows = new Set(['SettingRow', 'SettingSwitch', 'ValueRow', 'SwitchRow']);
  const sections = new Set(['AnatomySection', 'Section', 'FormSection', 'SubSection']);
  const switches = new Set(['SettingSwitch', 'SwitchRow']);
  function rowChild(row, child) {
    const { part, attrs, node } = child;
    const label = key(row.attrs.get('label') || row.attrs.get('name'));
    const labels = [attrs.get('label')];
    if (part === 'Facts') {
      let single = false;
      variants(attrs.get('items'), items => {
        if (!ts.isArrayLiteralExpression(items) || items.elements.length !== 1) return;
        const item = items.elements[0];
        if (ts.isSpreadElement(item) || ts.isOmittedExpression(item)) return;
        single = true;
        labels.push(attrsOf(item).get('label'));
      });
      if (!single) return;
      if (row.part === 'SettingRow' && !seenRows.has(node)) {
        seenRows.add(node);
        hit('part.factsInRow', at(node), part, advice('The items prop puts one fact inside another row. Pass its value directly.', parts.ValueRow));
      }
    } else if (!part || !/(?:Field|FormRow)$/.test(part)) return;
    if (label && labels.some(v => key(v) === label) && !reported.has(node)) {
      reported.add(node);
      hit('part.labelTwice', at(node), part, advice('The label prop repeats the row label. Keep one visible label and preserve accessible names.', part === 'Facts' ? parts.ValueRow : examplePart(parts, 'FormRow')));
    }
  }

  // Walk only values actually passed into a row or section. Follow local JSX and
  // action descriptors, never unrelated siblings or the body of an event handler.
  function contents(root, fn) {
    const seen = new Set();
    function walk(expr, guards = []) {
      const n = resolve(expr);
      if (!n || seen.has(n) || seen.size > 2000) return;
      seen.add(n);
      if (ts.isJsxExpression(n) || ts.isSpreadElement(n)) return walk(n.expression, guards);
      if (ts.isConditionalExpression(n)) {
        walk(n.whenTrue, [...guards, [n.condition, true]]);
        walk(n.whenFalse, [...guards, [n.condition, false]]);
      } else if (ts.isBinaryExpression(n) && [K.AmpersandAmpersandToken, K.BarBarToken].includes(n.operatorToken.kind)) {
        walk(n.right, [...guards, [n.left, n.operatorToken.kind === K.AmpersandAmpersandToken]]);
      } else if (ts.isArrayLiteralExpression(n)) {
        for (const e of n.elements) walk(e, guards);
      } else if (ts.isJsxFragment(n)) {
        for (const c of n.children) walk(c, guards);
      } else if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
        const el = elements.get(n.openingElement || n);
        if (!el || sections.has(el.part) || el.part === 'section') return;
        fn(el, guards);
        if (switches.has(el.part) || rows.has(root.part) && rows.has(el.part)) return;
        descend(el, guards);
      } else if (ts.isObjectLiteralExpression(n)) {
        const attrs = attrsOf(n);
        if (attrs.has('onPress') || attrs.has('onAction') || attrs.has('disabledReason') || attrs.has('isDisabled')) {
          action(n, attrs);
          fn({ node: n, attrs }, guards);
        }
        for (const k of ['primary', 'secondary', 'menu', 'actions', 'action', 'items', 'empty']) walk(attrs.get(k), guards);
      }
    }
    function descend(el, guards) {
      for (const k of ['children', 'value', 'content', 'empty', 'actions', 'action', 'primary', 'secondary', 'menu', 'notices']) walk(el.attrs.get(k), guards);
      if (ts.isJsxOpeningElement(el.node)) for (const c of el.node.parent.children) {
        if (ts.isJsxExpression(c) && c.expression && ts.isArrowFunction(c.expression)) walk(c.expression.body, guards);
        else walk(c, guards);
      }
    }
    descend(root, []);
  }
  function guarded(node, x) {
    for (let p = node.parent; p && !ts.isFunctionLike(p); p = p.parent) {
      if (ts.isConditionalExpression(p) && depends(p.condition, x)) return true;
      if (ts.isBinaryExpression(p) && [K.AmpersandAmpersandToken, K.BarBarToken].includes(p.operatorToken.kind)
        && depends(p.left, x)) return true;
    }
    return false;
  }
  const local = new Set();
  function section(root) {
    const toggles = [], targets = [];
    contents(root, (el, guards) => {
      if (switches.has(el.part)) {
        const value = resolve(el.attrs.get(el.part === 'SwitchRow' ? 'isOn' : 'isSelected'));
        if (value && ![K.TrueKeyword, K.FalseKeyword].includes(value.kind) && !ts.isJsxAttribute(value)) toggles.push({ x: key(value), all: names(value), guards });
      } else if (el.part === 'EmptyState' || actions.has(el.node)) targets.push({ ...el, guards });
    });
    for (const { x, all, guards } of toggles) for (const t of targets) {
      const asks = g => all.some(name => depends(g, name));
      if (guards.some(([g]) => asks(g)) || all.some(name => guarded(root.node, name))) continue;
      if (t.guards.some(([g, branch]) => asks(g) ||guards.some(([a, b]) => b !== branch && key(g) === key(a)))) continue;
      const a = actions.get(t.node);
      if (a) {
        const gated = a.tests.some(([g, branch]) => polarity(g, x) === (branch ? -1 : 1));
        if (!gated && !a.reasons.some(v => whenOff(v, x))) continue;
      } else if (toggles.length !== 1) continue;
      if (local.has(t.node)) continue;
      local.add(t.node);
      const issue = a ? `The action with ${a.prop} stays visible while the switch is off.` :
        ts.isJsxAttribute(t.node.parent.parent) ? `The ${t.node.parent.parent.name.text} prop shows content while the switch is off.` :
          'The empty state stays visible while the switch is off.';
      hit('part.offButShown', at(t.node), a?.kind || t.part, advice(issue + ' Show it only when on.', parts.SwitchRow));
    }
  }
  for (const el of elements.values()) {
    if (rows.has(el.part)) contents(el, child => rowChild(el, child));
    if (sections.has(el.part) || el.part === 'section') section(el);
  }
  for (const [node, a] of actions) {
    const { kind } = a;
    if (local.has(node)) {
      hit('part.offNoWay', at(node), kind, advice(`The action with ${a.prop} waits for its own switch. Show it only when on.`, parts.SwitchRow));
    } else if (!a.waits) {
      const reason = a.prop === 'isDisabled'
        ? 'The disabled action is missing a reason. Set disabledReason to explain why it cannot run.'
        : 'Make disabledReason say what the person can do next, or show the button only when it can be pressed.';
      hit('part.offNoWay', at(node), kind, advice(reason, parts.Button, disabledButton));
    }
  }
}

// A shared token can be used anywhere. A number in its fallback still belongs
// in the token definition. A matching selector is evidence of kind, not intent.
function kitMeasure(row, file, owner, hit, measures) {
  const { prop, value, kind } = row;
  if (prop.startsWith('--') && /:root\b/.test(kind)) return;
  const normalized = value.replace(/\s+/g, ' ');
  if (!/var\(\s*--/.test(value) || measured(value, false)) {
    hit('kit.rawLayout', row, propertyKind(prop), advice(`The kit sets ${row.original || prop} to ${normalized} without a shared token. Move the value into a token.`, owner));
  }
  if (kind && !kind.includes(',') && !kind.includes('&')) {
    const target = kind.trim().split(/[\s>+~]+/).at(-1);
    if (target && target !== '*') measures.push({ file, line: row.line, column: row.column, rank: row.rank, original: row.original, target, prop, value: normalized });
  }
}
const measureKey = m => JSON.stringify([m.target, m.prop, m.value]);
function repeated(measures, parts = PARTS) {
  const byKey = new Map(), hits = [], groups = [];
  for (const m of measures) {
    const key = measureKey(m);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(m);
  }
  for (const sites of byKey.values()) {
    const files = new Set(sites.map(s => s.file));
    if (files.size < 2) continue;
    const { target, prop, value } = sites[0];
    groups.push({ target, prop, value, count: sites.length, files: [...files] });
    for (const s of sites) hits.push({ ...s, kind: propertyKind(prop), rule: 'kit.repeatedLayout', level: 'hint',
      message: advice(`${target} sets ${s.original || prop} to ${value} in ${files.size} files. Keep this rule in one part.`, examplePart(parts, roles[s.rank ?? 9])) });
  }
  return { hits, groups: groups.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)) };
}

const accepts = f => /^src\/(?:pages|kit)\/.*\.(css|tsx)$/.test(f) && !/\.(?:term|spec|test)\.tsx$|\/(?:__tests__|__mocks__|fixtures)\//.test(f);
const lazyFile = f => /^src\/(?!term\/).*\.tsx?$/.test(f) && f !== 'src/kit/lazyPanel.tsx' &&
  !/\.term\.tsx$|\.(?:test|spec)\.|\/(?:__tests__|__mocks__|fixtures)\//.test(f);
const checked = f => accepts(f) || lazyFile(f) || signFile(f);

function ruleFile(rule, file) {
  if (rule === 'page.signInText') return signFile(file);
  if (rule === 'load.reactLazy') return lazyFile(file);
  return accepts(file) && file.startsWith('src/kit/') === kitRules.includes(rule);
}

function panelLoader(call) {
  const fn = unwrap(call.arguments[0]);
  if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || ts.isConditionalExpression(call.parent)) return false;
  const last = ts.isBlock(fn.body) ? fn.body.statements.at(-1) : fn.body;
  const end = last && unwrap(ts.isReturnStatement(last) ? last.expression : last);
  if (!end || !ts.isCallExpression(end)) return false;
  if (end.expression.kind === K.ImportKeyword) return end.arguments.length && ts.isStringLiteralLike(end.arguments[0]);
  // import('./parts') or loadParts(), followed by .then(m => ({ default: m.Panel })).
  const then = end.expression;
  if (!ts.isPropertyAccessExpression(then) || then.name.text !== 'then' || !ts.isCallExpression(then.expression)) return false;
  const load = then.expression.expression;
  if (load.kind !== K.ImportKeyword && !ts.isIdentifier(load)) return false;
  const pick = end.arguments[0];
  const body = pick && ts.isArrowFunction(pick) && unwrap(pick.body);
  return body && ts.isObjectLiteralExpression(body) && body.properties.some(p =>
    ts.isPropertyAssignment(p) && p.name.text === 'default' && ts.isPropertyAccessExpression(p.initializer) &&
    ts.isIdentifier(p.initializer.expression) && p.initializer.expression.text === pick.parameters[0]?.name.getText());
}

function reactLazy(file, text, hit) {
  if (!/\blazy\b/.test(text) || !/['"]react['"]/.test(text)) return;
  const tree = ts.createSourceFile(file, text, { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone }, true);
  const direct = new Map(), namespaces = new Map();
  for (const st of tree.statements) {
    if (!ts.isImportDeclaration(st) || st.moduleSpecifier.text !== 'react') continue;
    const clause = st.importClause;
    if (!clause || clause.isTypeOnly) continue;
    if (clause.name) namespaces.set(clause.name.text, clause);
    const bindings = clause.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) namespaces.set(bindings.name.text, bindings);
    else for (const item of bindings.elements) if (!item.isTypeOnly) {
      const name = (item.propertyName || item.name).text;
      if (name === 'lazy') direct.set(item.name.text, item);
      if (name === 'default') namespaces.set(item.name.text, item);
    }
  }
  if (!direct.size && !namespaces.size) return;
  // Bind just this buffer so a local parameter or declaration can shadow an import.
  const options = { noResolve: true, noLib: true, types: [] };
  const host = ts.createCompilerHost(options);
  host.getSourceFile = name => name === file ? tree : undefined;
  let checker;
  const reason = "This part is loaded with React's lazy: it shows at the earliest 300 ms after its placeholder and says nothing when its file doesn't arrive.";
  function visit(n) {
    if (ts.isCallExpression(n)) {
      const callee = unwrap(n.expression);
      const member = ts.isPropertyAccessExpression(callee) && callee.name.text === 'lazy' ||
        ts.isElementAccessExpression(callee) && ts.isStringLiteralLike(callee.argumentExpression) && callee.argumentExpression.text === 'lazy';
      const id = member ? unwrap(callee.expression) : callee;
      const decl = ts.isIdentifier(id) && (member ? namespaces : direct).get(id.text);
      if (decl) checker ||= ts.createProgram([file], options, host).getTypeChecker();
      if (decl && checker.getSymbolAtLocation(id)?.declarations?.includes(decl)) {
        const { line, character } = tree.getLineAndCharacterOfPosition(n.getStart());
        const message = panelLoader(n) ? advice(reason, 'lazyPanel') :
          reason + " lazyPanel needs the part's name. If it cannot serve here, add this file and rule to the exceptions with a reason.";
        hit('load.reactLazy', { line: line + 1, column: character + 1 }, 'lazy', message);
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(tree);
}

function inspect(file, text, parts = PARTS, measures = [], index, lazyOnly = false) {
  const hits = [];
  function hit(rule, { line, column }, kind, message) {
    hits.push({ file, line, column, rule, kind, level: levels[rule], message });
  }
  if (lazyFile(file)) reactLazy(file, text, hit);
  if (lazyOnly || !accepts(file) && !signFile(file)) return hits;
  const sheet = file.endsWith('.css');
  function emit(row) {
    const target = (row.selector || row.kind).replace(/\s+/g, ' ').trim();
    if (sheet) row.rank = selectorRank(target, uses);
    if (row.rank < 0 && file.startsWith('src/kit/')) row.rank = 9;
    const owner = examplePart(parts, roles[row.rank ?? 9]);
    if (file.startsWith('src/kit/')) return kitMeasure(row, file, owner, hit, measures);
    const reason = `The page sets ${row.original || row.prop}${target ? ' on ' + target : ''}.`;
    if (row.rank === -1 && !unused) {
      unused = uses.has('*') || /\bcomposes\s*:/i.test(text) || reader?.indirect(file)
        ? ' No direct use found. Check computed uses, then delete it.'
        : ' No page uses this class. Delete it.';
    }
    const message = row.rank === -1 ? reason + unused :
      advice(reason + ' The shared part owns this layout.', owner);
    hit(sheet ? 'page.ownLayout' : 'page.inlineLayout', row, propertyKind(row.prop), message);
  }
  const reader = sources.get(parts);
  const uses = sheet && file.endsWith('.module.css') && (index || reader?.uses(file));
  let unused;
  if (sheet) css(text, emit);
  else jsx(file, text, hit, emit, parts, index);
  return hits.sort((a, b) => a.line - b.line || a.column - b.column);
}

const read = f => fs.readFileSync(f, 'utf8');
const json = f => JSON.parse(read(f));
const kitBaseline = path.join(__dirname, 'page-rules.kit.baseline.json');
const baseline = path.join(__dirname, 'page-rules.baseline.json');
const exceptions = path.join(__dirname, 'page-rules.exceptions.json');
// Keep only class uses and renderer edges after parsing. No ASTs in the editor cache.
const sources = new WeakMap();
const newIndex = () => ({ uses: [], links: [] });
function bySheet(records) {
  const repeated = new Set(), calls = new Map(), sheets = new Map();
  for (const record of records) for (const [from, to, row] of record.links) {
    if (row) repeated.add(to);
    if (!calls.has(from)) calls.set(from, []);
    calls.get(from).push(to);
  }
  for (const id of repeated) for (const target of calls.get(id) || []) repeated.add(target);
  for (const record of records) for (const [file, name, rank, owner] of record.uses) {
    if (!sheets.has(file)) sheets.set(file, new Map());
    const sheet = sheets.get(file);
    sheet.set(name, Math.min(sheet.get(name) ?? 9, repeated.has(owner) ? 1 : 9, rank));
  }
  return sheets;
}
function selectorRank(selector, uses) {
  if (!uses) return 9;
  let rank, hasClass = false;
  for (const match of selector.replace(/:global\([^)]*\)/g, '').matchAll(/\.([\w-]+)/g)) {
    hasClass = true;
    const r = uses.get(match[1]);
    if (r !== undefined) rank = Math.min(rank ?? 9, r);
  }
  return rank ?? (hasClass ? -1 : 9);
}
function sheetReader(hub, parts) {
  const cache = new Map();
  return file => {
    const dir = file.startsWith('src/kit/') ? 'src/kit' : 'src/pages';
    if (!fs.existsSync(path.join(hub, dir))) return;
    const candidates = new Map(), needed = new Set();
    for (const f of filesIn(hub, dir)) {
      if (!f.endsWith('.tsx')) continue;
      const full = path.join(hub, f);
      const { size, mtimeMs } = fs.statSync(full);
      let saved = cache.get(full);
      if (!saved || saved.size !== size || saved.mtimeMs !== mtimeMs) {
        const text = read(full);
        const imports = [...text.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g)].map(m => path.join(path.dirname(f), m[1]));
        saved = { size, mtimeMs, imports, table: text.includes('createColumnHelper') };
        cache.set(full, saved);
      }
      candidates.set(f, saved);
      if (saved.imports.includes(file)) needed.add(f);
    }
    const records = [];
    for (const [f, saved] of candidates) {
      if (!needed.has(f) && !(saved.table && saved.imports.some(i => needed.has(i + '.tsx')))) continue;
      if (!saved.record) {
        const text = read(path.join(hub, f));
        saved.record = newIndex();
        jsx(f, text, null, null, parts, saved.record);
      }
      records.push(saved.record);
    }
    return bySheet(records).get(file) || new Map();
  };
}
// Look beyond the web TSX index only if a deletion would otherwise be suggested.
// A reference from another language, a barrel or another sheet is enough for doubt.
function indirectSheets(hub) {
  const refs = new Set();
  const root = path.join(hub, 'src');
  if (!fs.existsSync(root)) return refs;
  for (const f of fs.readdirSync(root, { recursive: true })) {
    if (!/\.(?:[cm]?[jt]sx?|css)$/.test(f)) continue;
    const file = 'src/' + f;
    const text = read(path.join(hub, file));
    if (!text.includes('.module.css')) continue;
    const indexed = accepts(file) && file.endsWith('.tsx');
    const css = file.endsWith('.css');
    for (const m of text.matchAll(/(?:\bfrom\s*|\b(?:import|require|url)\s*\(?\s*|:import\s*\(\s*)['"]?([^'"\s()]+\.module\.css)/g)) {
      if (!css && !/['"]/.test(m[0])) continue;
      if (indexed && m[0].startsWith('from') && m[1].startsWith('.')) continue;
      const target = m[1].startsWith('/') ? m[1].slice(1) : path.join(path.dirname(file), m[1]);
      refs.add(target);
    }
  }
  return refs;
}
function readParts(hub, refresh = false) {
  const entry = path.join(hub, 'src/kit/index.ts');
  const parts = partsFor(fs.existsSync(entry) ? read(entry) : '');
  let refs;
  sources.set(parts, {
    uses: sheetReader(hub, parts),
    indirect: file => (refresh ? indirectSheets(hub) : refs ||= indirectSheets(hub)).has(file),
  });
  return parts;
}
function filesIn(hub, dir) {
  const root = path.join(hub, dir);
  if (!fs.existsSync(root)) throw Error(`Missing ${root}`);
  return fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile()).map(e => path.relative(hub, path.join(e.parentPath, e.name)))
    .filter(checked).sort();
}
function count(hits, rules = pageRules) {
  const table = Object.fromEntries(rules.map(r => [r, {}]));
  for (const h of hits) {
    const row = table[h.rule];
    if (!row) continue;
    const kinds = row[h.file] ||= Object.create(null);
    kinds[h.kind] = (kinds[h.kind] || 0) + 1;
  }
  return table;
}
function applyExceptions(hits, list, selected) {
  if (!Array.isArray(list)) throw Error('Expected an exception list');
  const keys = new Set(), used = new Set();
  for (const { path: file, rule, reason } of list) {
    const key = rule + '/' + file;
    const validFile = rule === 'page.signInText' || rule === 'load.reactLazy' ? ruleFile(rule, file) : accepts(file);
    if (!validFile || !Object.hasOwn(levels, rule) || typeof reason !== 'string' || !reason.trim() || keys.has(key)) {
      throw Error(`Invalid or duplicate exception ${key}. Give a path, rule and reason.`);
    }
    if (!selected || selected.has(file)) keys.add(key);
  }
  const kept = hits.filter(h => {
    const key = h.rule + '/' + h.file;
    if (!keys.has(key)) return true;
    used.add(key);
    return false;
  });
  for (const key of keys) if (!used.has(key)) throw Error(`Exception covers nothing or its path is missing: ${key}. Take this row out of page-rules.exceptions.json.`);
  return kept;
}
function realDate(date) {
  return /^\d{4}-\d\d-\d\d$/.test(date) && date >= '2026-12-28' && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date;
}
function readExceptions(file) {
  let list;
  try { list = json(file); }
  catch { throw Error('Supply a valid page-rules.exceptions.json, using [] for no exceptions.'); }
  if (!Array.isArray(list) || list.length > 10) throw Error('Keep at most ten rows in page-rules.exceptions.json.');
  for (const row of list) {
    if (!['path', 'rule', 'reason', 'reader', 'date'].every(k => typeof row?.[k] === 'string' && row[k].trim()) || !realDate(row.date)) {
      throw Error(`Give the exception for ${row?.path} a path, rule, reason, independent reader and a real YYYY-MM-DD date on or after 2026-12-28.`);
    }
  }
  return list;
}
function scan(hub, selected, list = readExceptions(exceptions), paths = new Map(), pagesOnly = false, ceilings) {
  const parts = readParts(hub);
  const files = selected ? [...selected] : filesIn(hub, 'src').filter(f =>
    !pagesOnly || f.startsWith('src/pages/') || lazyFile(f));
  // CSS importer context only affects recommendations. For a count check,
  // resolve it on demand for sheets whose examples will actually be printed.
  const measures = [], results = new Map(), index = !selected && !ceilings && newIndex();
  const names = ceilings ? { ...parts } : parts;
  const source = f => read(paths.get(f) || path.join(hub, f));
  for (const f of files) if (!f.endsWith('.css')) {
    results.set(f, inspect(f, source(f), parts, measures, index, pagesOnly && f.startsWith('src/kit/')));
  }
  const sheets = index && bySheet([index]);
  for (const f of files) if (f.endsWith('.css')) {
    const text = source(f);
    const context = sheets && (sheets.get(f) || new Map());
    let sites = inspect(f, text, names, measures, context);
    if (ceilings && f.startsWith('src/pages/') && f.endsWith('.module.css')) {
      const current = count(sites, ['page.ownLayout'])['page.ownLayout'][f] || {};
      const limits = ceilings['page.ownLayout']?.[f] || {};
      if (Object.keys(current).some(k => current[k] > (limits[k] || 0))) sites = inspect(f, text, parts);
    }
    results.set(f, sites);
  }
  const hits = files.flatMap(f => results.get(f));
  const dup = repeated(measures, parts);
  if (pagesOnly) list = list.filter(e => e.rule === 'load.reactLazy' || !e.path?.startsWith('src/kit/'));
  if (selected) {
    const exempt = new Set(list.filter(e => e.rule === 'kit.repeatedLayout' && e.reason?.trim()).map(e => e.path));
    list = list.filter(e => e.rule !== 'kit.repeatedLayout' || !exempt.has(e.path));
    dup.hits = dup.hits.filter(h => !exempt.has(h.file));
  }
  hits.push(...dup.hits);
  return { files, groups: dup.groups, hits: applyExceptions(hits, list, selected) };
}
// Reuse the kit measurement index across editor callbacks. A page never needs it.
function editor(hub) {
  const parts = readParts(hub, true), list = readExceptions(exceptions);
  const byFile = new Map(), byValue = new Map();
  function index(file, measures) {
    for (const m of byFile.get(file) || []) byValue.get(measureKey(m)).delete(file);
    byFile.set(file, measures);
    for (const m of measures) {
      const key = measureKey(m);
      if (!byValue.has(key)) byValue.set(key, new Map());
      byValue.get(key).set(file, m);
    }
  }
  return (filename, text) => {
    const file = path.relative(hub, filename);
    if (!checked(file)) return [];
    const measures = [];
    const hits = inspect(file, text, parts, measures);
    if (file.startsWith('src/kit/')) {
      if (!byFile.size) {
        for (const f of filesIn(hub, 'src/kit')) if (f !== file) {
          const other = [];
          inspect(f, read(path.join(hub, f)), parts, other, f.endsWith('.css') ? new Map() : undefined);
          index(f, other);
        }
      }
      index(file, measures);
      const sites = [...measures];
      for (const key of new Set(measures.map(measureKey))) {
        for (const [f, m] of byValue.get(key)) if (f !== file) sites.push(m);
      }
      hits.push(...repeated(sites, parts).hits.filter(h => h.file === file));
    }
    return hits.filter(h => !list.some(e => e.path === file && e.rule === h.rule && e.reason?.trim()));
  };
}

function validate(rows, rules = pageRules) {
  if (!rows || typeof rows !== 'object' || Array.isArray(rows)) throw Error('Expected a baseline table');
  for (const [rule, files] of Object.entries(rows)) {
    if (!rules.includes(rule) || !files || typeof files !== 'object' || Array.isArray(files)) throw Error(`Invalid baseline rule ${rule}`);
    for (const [f, kinds] of Object.entries(files)) {
      if (typeof kinds === 'number') throw Error('Old baseline format lacks kinds — regenerate both lists with seed.cjs.');
      const validFile = ruleFile(rule, f);
      if (!validFile || path.normalize(f) !== f ||
          !kinds || typeof kinds !== 'object' || Array.isArray(kinds) || !Object.keys(kinds).length ||
          Object.entries(kinds).some(([k, n]) => !k.trim() || !Number.isSafeInteger(n) || n < 1)) {
        throw Error(`Invalid baseline row ${rule} ${f}`);
      }
    }
  }
  return rows;
}
const raisesFile = path.join(__dirname, 'page-rules.raises.json');
const checksumOf = rows => require('node:crypto').createHash('sha256').update(JSON.stringify(rows)).digest('hex');
function writeList(file, rows) {
  const signed = { ...validate(rows), checksum: checksumOf(rows) };
  fs.writeFileSync(file, JSON.stringify(signed, null, 2) + '\n');
}
function readList(file, legacy = false) {
  const changed = 'The page list was changed by hand, so take the last good list and use --lower, --move or a raise.';
  let value;
  try { value = json(file); }
  catch (error) { if (error instanceof SyntaxError) throw Error(changed); throw error; }
  if (legacy && value && !Object.hasOwn(value, 'checksum')) return validate(value);
  if (!value || Array.isArray(value)) throw Error(changed);
  const { checksum, ...rows } = value;
  if (checksum !== checksumOf(rows)) throw Error(changed);
  return validate(rows);
}
function readRaises(file) {
  let raises;
  try { raises = json(file); }
  catch { throw Error('Supply a valid page-rules.raises.json, using [] for no raises.'); }
  if (!Array.isArray(raises) || new Set(raises.map(r => r?.path)).size > 5) throw Error('Keep raises for at most five files in the raises list.');
  if (raises.length) console.log(raises.length + (raises.length === 1 ? ' raise' : ' raises'));
  const seen = new Set();
  for (const row of raises) {
    const { path: f, rule, kind, by, date } = row || {};
    if (!['path', 'rule', 'kind', 'reason', 'reader', 'date'].every(k => typeof row?.[k] === 'string' && row[k].trim()) ||
        !Number.isSafeInteger(by) || by < 1 || levels[rule] !== 'stop' ||
        path.normalize(f) !== f || !ruleFile(rule, f)) {
      throw Error('Give each raise a source path, stopping rule, kind, positive whole number by, reason, independent reader and date.');
    }
    if (!realDate(date)) throw Error(`Give the raise for ${f} a real YYYY-MM-DD date on or after 2026-12-28.`);
    const key = JSON.stringify([f, rule, kind]);
    if (seen.has(key)) throw Error(`Keep only one raise for ${f} ${rule} ${kind}.`);
    seen.add(key);
  }
  return raises;
}
function allowed(rows, raises) {
  if (!raises.length) return rows;
  const result = structuredClone(rows);
  for (const { path: f, rule, kind, by } of raises) {
    const kinds = (result[rule] ||= {})[f] ||= {};
    const total = (Object.hasOwn(kinds, kind) ? kinds[kind] : 0) + by;
    if (!Number.isSafeInteger(total)) throw Error(`Reduce the raise for ${f} ${kind} to a safe whole number.`);
    Object.defineProperty(kinds, kind, { value: total, enumerable: true, configurable: true, writable: true });
  }
  return result;
}
function includeMissing(files, rows, raises, page) {
  for (const f of [...Object.values(rows).flatMap(Object.keys), ...raises.map(r => r.path)]) {
    if (f.startsWith('src/pages/' + page + '/')) files.add(f);
  }
}
function checkUsage(now, limits, raises, selected) {
  for (const { path: f, rule, kind } of raises) {
    if (selected && !selected.has(f)) continue;
    if ((now[rule]?.[f]?.[kind] || 0) < limits[rule][f][kind]) {
      throw Error(`The raise for ${f} ${rule} ${kind} is not used in full. Take the row out of page-rules.raises.json, ask only for what is needed, or write the kind the way this check names it.`);
    }
  }
}
function checkRaises(file, baselineFile, hub, page) {
  const raises = readRaises(file);
  const limits = allowed(readList(baselineFile), raises);
  const selected = new Set(raises.map(r => r.path).filter(f => !page || f.startsWith('src/pages/' + page + '/')));
  for (const f of selected) if (!fs.statSync(path.join(hub, f), { throwIfNoEntry: false })?.isFile()) {
    throw Error(`Take the raise for missing file ${f} out of page-rules.raises.json.`);
  }
  if (selected.size) checkUsage(count(scan(hub, selected).hits), limits, raises, selected);
}

function pageOf(file) {
  const [src, folder, child] = file.split('/');
  if (folder === 'pages') return 'src/pages/' + child;
  return child ? src + '/' + folder : src;
}
/** Says every exception the older side doesn't have. A folder that brings none leaves the file out. */
function sayNewExceptions(oldFile, newFile) {
  if (!fs.existsSync(newFile)) return;
  const had = new Set((fs.existsSync(oldFile) ? json(oldFile) : []).map(r => r.rule + '/' + r.path));
  for (const r of readExceptions(newFile)) if (!had.has(r.rule + '/' + r.path)) {
    console.log(`New exception: ${r.path} is left out of ${r.rule}. Agreed by ${r.reader} on ${r.date}: ${r.reason}`);
  }
}
/** Says every raise the older side doesn't have, or has with another number. */
function sayNewRaises(oldFile, raises) {
  const key = r => JSON.stringify([r.path, r.rule, r.kind, r.by]);
  const had = new Set((fs.existsSync(oldFile) ? json(oldFile) : []).map(key));
  for (const r of raises) if (!had.has(key(r))) console.log(`New raise: ${r.path} may have ${r.by} more ${r.rule} ${r.kind}. Agreed by ${r.reader} on ${r.date}: ${r.reason}`);
}
function compare(old, next) {
  const errors = [];
  const kept = new Set(Object.values(next).flatMap(rows => Object.keys(rows).filter(f => Object.keys(rows[f]).length)));
  for (const rule of pageRules) if (levels[rule] === 'stop') {
    const sums = new Map();
    // What files that are gone from the whole list had: a page may only grow by what came with such a file.
    const gone = new Map();
    for (const [f, kinds] of Object.entries(old[rule] || {})) if (f.startsWith('src/pages/') && !kept.has(f)) {
      for (const [kind, n] of Object.entries(kinds)) {
        const key = JSON.stringify([pageOf(f), kind]);
        gone.set(key, (gone.get(key) || 0) + n);
      }
    }
    for (const [i, rows] of [old, next].entries()) {
      for (const [f, kinds] of Object.entries(rows[rule] || {})) for (const [kind, n] of Object.entries(kinds)) {
        const key = JSON.stringify([pageOf(f), kind]);
        if (!sums.has(key)) sums.set(key, [0, 0, []]);
        const totals = sums.get(key);
        totals[i] += n;
        if (!Number.isSafeInteger(totals[i])) throw Error(`Reduce the ${rule} ${kind} total for ${pageOf(f)} to a safe whole number.`);
        const before = old[rule]?.[f]?.[kind] || 0;
        if (i && n > before) totals[2].push(`${f} from ${before} to ${n}`);
      }
    }
    for (const [key, [from, to, files]] of sums) if (to > from) {
      const [page, kind] = JSON.parse(key);
      const left = new Map([...gone].filter(([k]) => JSON.parse(k)[1] === kind).map(([k, n]) => [k, Math.min(n, sums.get(k)[0] - sums.get(k)[1])]).filter(([, n]) => n > 0));
      let more = to - from;
      if (page.startsWith('src/pages/') && [...left.values()].reduce((a, b) => a + b, 0) >= more) {
        for (const [k, n] of left) {
          const took = Math.min(n, more);
          if (!took) break;
          more -= took;
          gone.set(k, gone.get(k) - took);
          sums.get(k)[1] += took;
          console.log(`From another page: ${took} ${rule} ${kind} from ${JSON.parse(k)[0]} to ${page} (${files.join(', ')}). The old file is gone from the list; look whether its code moved here.`);
        }
        continue;
      }
      errors.push(`${page} ${rule} ${kind} rose from ${from} to ${to} (${files.join(', ')}). Restore the old list and use --move or request a raise.`);
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
}

function move(hub, file, rows, raises, list, old, targets) {
  const names = new Set([old, ...targets]);
  const exists = f => fs.statSync(path.join(hub, f), { throwIfNoEntry: false })?.isFile();
  // A page may be renamed and a part may go to another page, but only with the whole file.
  const near = f => pageOf(f) === pageOf(old) || [f, old].every(x => x.startsWith('src/pages/')) && !exists(old);
  if (!targets.length || names.size !== targets.length + 1 || [...names].some(f =>
    !checked(f) || path.normalize(f) !== f || !near(f))) throw Error('Use --move OLD NEW [NEW2 ...] with distinct source paths on the same page, or on another page once OLD is gone.');
  for (const f of targets) if (!exists(f)) throw Error(`Create ${f} before moving numbers to it.`);
  const present = exists(old) ? names : new Set(targets);
  const now = count(scan(hub, present, list).hits);
  const limits = allowed(rows, raises);
  checkUsage(now, limits, raises, names);
  const next = judge(now, rows, names).lower;
  const messages = [];
  let reduced = false;
  for (const rule of pageRules) {
    const bucket = next[rule] || {};
    const kinds = new Set([old, ...targets].flatMap(f => [...Object.keys(rows[rule]?.[f] || {}), ...Object.keys(now[rule][f] || {})]));
    for (const kind of kinds) {
      const delta = f => (now[rule][f]?.[kind] || 0) - (limits[rule]?.[f]?.[kind] || 0);
      let spare = -delta(old);
      if (spare > 0) reduced = true;
      if (levels[rule] === 'stop' && spare < 0) throw Error(`Remove the extra ${rule} ${kind} in ${old} or request a raise.`);
      if (spare <= 0 && levels[rule] !== 'stop') continue;
      const need = targets.reduce((sum, f) => sum + Math.max(0, delta(f)), 0);
      // A join may take another invocation for another missing source.
      if (need > spare && levels[rule] === 'stop') {
        let available = spare;
        for (const [f, row] of Object.entries(bucket)) if (f !== old && near(f) && !exists(f)) available += row[kind] || 0;
        if (need > available) throw Error(`${rule} ${kind} would rise from ${available} to ${need}. Remove the extra sites or request a raise.`);
        messages.push(`Move the other source into the joined file to cover the remaining ${need - spare} ${rule} ${kind}.`);
      }
      for (const f of targets) {
        const n = Math.min(spare, Math.max(0, delta(f)));
        if (!n) continue;
        const row = bucket[f] ||= {};
        row[kind] = (row[kind] || 0) + n;
        spare -= n;
        messages.push(`Moved ${n} ${rule} ${kind} from ${old} to ${f}.`);
      }
      if (spare) messages.push(`Dropped ${spare} unused ${rule} ${kind} from ${old}.`);
    }
  }
  if (!reduced) throw Error(`Use --move only when ${old} has lost sites or disappeared from the page.`);
  compare(rows, next);
  writeList(file, next);
  console.log(messages.join('\n'));
}

function judge(now, rows, selected, against = false, hits = []) {
  const errors = [], falls = [], grown = new Set(), lower = structuredClone(rows);
  for (const rule of [...pageRules, ...kitRules]) {
    const stop = levels[rule] === 'stop';
    const a = now[rule] || {}, b = rows[rule] || {};
    for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (selected && !selected.has(f)) continue;
      const current = a[f] || {}, allowed = b[f] || {};
      for (const kind of new Set([...Object.keys(current), ...Object.keys(allowed)])) {
        const n = Object.hasOwn(current, kind) ? current[kind] : 0;
        const limit = Object.hasOwn(allowed, kind) ? allowed[kind] : 0;
        if (n > limit && stop) {
          grown.add(f);
          const places = hits.filter(h => h.rule === rule && h.file === f && h.kind === kind)
            .map(h => h.line + ':' + h.column);
          const where = places.length ? ' at ' + places.join(', ') : '';
          errors.push(`${rule} ${f} ${kind} rose from ${limit} to ${n}${where}${against ? ' against live' : ''}. Removing another kind does not make up for it.`);
        }
        if (n < limit && !against) {
          if (stop) falls.push(`${rule} ${f} ${kind} fell from ${limit} to ${n}, and --pages --lower writes the new number.`);
          if (n) lower[rule][f][kind] = n;
          else delete lower[rule][f][kind];
        }
      }
      if (lower[rule]?.[f] && !Object.keys(lower[rule][f]).length) delete lower[rule][f];
    }
  }
  // A renamed or split file has no numbers under its new name yet. Say who moves them, once per file.
  for (const f of grown) if (!against && !pageRules.some(r => rows[r]?.[f])) {
    errors.push(`${f} is not in the list yet. If it is an older file renamed or split, leave the list alone and say so when you hand over: whoever joins the changes moves its numbers from the old name to this one in page-rules.baseline.json. If it is new, build it from shared parts.`);
  }
  return { errors, falls, lower };
}

// Compare token runs so that whitespace and a few edits do not lose a move.
function similar(a, b) {
  if (a === b) return true;
  const words = s => s.match(/[\w$]+|[^\s]/gu) || [];
  const x = words(a), y = words(b);
  if (x.join(' ') === y.join(' ')) return true;
  if (Math.min(x.length, y.length) < 20) return false;
  const runs = new Map();
  for (let i = 4; i < x.length; i++) {
    const k = x.slice(i - 4, i + 1).join(' ');
    runs.set(k, (runs.get(k) || 0) + 1);
  }
  let shared = 0;
  for (let i = 4; i < y.length; i++) {
    const k = y.slice(i - 4, i + 1).join(' ');
    if (runs.get(k)) { shared++; runs.set(k, runs.get(k) - 1); }
  }
  return 2 * shared >= 0.9 * (x.length + y.length - 8);
}
function remap(rows, map) {
  const out = structuredClone(rows);
  for (const row of Object.values(out)) for (const [from, to] of map) if (row[from]) {
    if (row[to]) throw Error(`Two rows for the same move to ${to}`);
    row[to] = row[from];
    delete row[from];
  }
  return out;
}
function table(now, rows, files, showKinds, only) {
  function sums(counts) {
    const result = new Map();
    for (const [rule, bucket] of Object.entries(counts)) for (const [f, kinds] of Object.entries(bucket)) {
      const [, folder, child] = f.split('/');
      const page = folder === 'pages' ? child : child ? folder : 'src';
      if (!result.has(page)) result.set(page, { total: 0, kinds: {} });
      const row = result.get(page);
      for (const [kind, n] of Object.entries(kinds)) {
        row.total += n;
        const key = rule + '/' + kind;
        row.kinds[key] = (row.kinds[key] || 0) + n;
      }
    }
    return result;
  }
  const a = sums(now), b = sums(rows);
  const pages = only ? [only] : new Set([...files.filter(f => f.startsWith('src/pages/')).map(f => f.split('/')[2]), ...a.keys(), ...b.keys()]);
  console.log('page\tnow\tbaseline' + (showKinds ? '\tkinds (now/baseline)' : ''));
  const total = p => a.get(p)?.total || 0;
  for (const p of [...pages].sort((x, y) => total(y) - total(x) || x.localeCompare(y))) {
    const row = [p, total(p), b.get(p)?.total || 0];
    if (showKinds) {
      const x = a.get(p)?.kinds || {}, y = b.get(p)?.kinds || {};
      row.push(Object.keys({ ...x, ...y }).sort().map(k => `${k}=${x[k] || 0}/${y[k] || 0}`).join(' '));
    }
    console.log(row.join('\t'));
  }
}
function main(args) {
  const { values: o, positionals } = parseArgs({ args, allowPositionals: true, options: {
    kinds: { type: 'boolean' }, pages: { type: 'boolean' }, page: { type: 'string' }, history: { type: 'boolean' }, hub: { type: 'string' }, files: { type: 'boolean' }, table: { type: 'boolean' },
    move: { type: 'string' }, compare: { type: 'string' }, raises: { type: 'string' },
    against: { type: 'string' }, lower: { type: 'boolean' }, report: { type: 'boolean' },
  } });
  if (o.compare !== undefined) {
    if (!o.compare || positionals.length !== 1 || Object.keys(o).some(k => !['hub', 'compare', 'raises'].includes(k))) throw Error('Use --compare OLDLIST NEWLIST [--raises FILE].');
    const beside = (list, file) => path.join(path.dirname(list), path.basename(file));
    if (o.raises) sayNewRaises(beside(o.compare, raisesFile), readRaises(o.raises));
    sayNewExceptions(beside(o.compare, exceptions), beside(positionals[0], exceptions));
    return compare(readList(o.compare, true), readList(positionals[0]));
  }
  if (o.raises !== undefined) throw Error('Use --raises only with --compare.');
  const hub = path.resolve(o.hub || installed);
  const asked = o.page ? 'src/pages/' + o.page : 'src/pages';
  // Without page files every count would only "fall", with exit 0, and --lower would empty the list.
  if (!fs.existsSync(path.join(hub, 'src/pages')) || !o.files && !filesIn(hub, asked).length) throw Error(`Nothing was checked: no page files in ${path.join(hub, asked)}. Name the Hub's folder with --hub.`);
  const metadata = file => path.join(hub, 'scripts/lint', path.basename(file));
  const useHub = o.hub && fs.existsSync(metadata(baseline));
  const data = file => useHub ? metadata(file) : file;
  let rows = readList(data(baseline));
  const raises = readRaises(data(raisesFile));
  const excepted = readExceptions(data(exceptions));
  if (excepted.length) console.log(excepted.length + (excepted.length === 1 ? ' exception' : ' exceptions'));
  if (o.move !== undefined) {
    if (Object.keys(o).some(k => !['hub', 'move'].includes(k))) throw Error('Use --move separately from other checks.');
    return move(hub, data(baseline), rows, raises, excepted, o.move, positionals);
  }
  if (o.kinds && !o.table) throw Error('Use --kinds with --table');
  if (!!o.files !== !!positionals.length) throw Error('Use --files followed by the files to judge');
  if (o.files && (o.against || o.table || o.history || o.pages)) throw Error('Use --files separately from whole-tree options');
  if (o.pages && (o.against || o.history)) throw Error('--against and --history need a whole run');
  if (o.page && (o.files || o.pages || o.against || o.history || o.lower)) throw Error('Use --page only with --table, --kinds or --report');
  const paths = new Map(), labels = new Map();
  const selected = o.page ? new Set(filesIn(hub, 'src/pages/' + o.page)) : o.files ? new Set(positionals.map(f => {
    const full = path.resolve(f.startsWith('src/') ? hub : '.', f);
    let name = path.relative(hub, full);
    if (name.startsWith('../')) {
      name = 'src/pages/_external/' + paths.size + '/' + path.basename(full);
      labels.set(name, f);
    }
    if (!checked(name)) throw Error(`Expected a web page source, got ${f}`);
    paths.set(name, full);
    return name;
  })) : null;
  const whole = !o.pages && !selected;
  if (o.against) sayNewRaises(path.resolve(o.against, 'scripts/lint', path.basename(raisesFile)), raises);
  if (o.against) sayNewExceptions(path.resolve(o.against, 'scripts/lint', path.basename(exceptions)), data(exceptions));
  if (o.against) compare(readList(path.resolve(o.against, 'scripts/lint', path.basename(baseline)), true), rows);
  if (whole) Object.assign(rows, validate(json(data(kitBaseline)), kitRules));
  const summary = !o.files && !o.report && (o.pages || o.table);
  const { hits, files, groups } = scan(hub, selected, excepted, paths, o.pages, summary && rows);
  const now = count(hits, [...pageRules, ...kitRules]);
  if (o.page) includeMissing(selected, rows, raises, o.page);
  checkUsage(now, allowed(rows, raises), raises, selected);
  const pick = (obj, rules) => Object.fromEntries(Object.entries(obj).filter(([k]) => rules.includes(k)));
  let unwritten = '';
  if (o.lower) {
    const lower = judge(now, rows, selected).lower;
    // The numbers of a renamed file must still be there for --move.
    if (judge(now, allowed(rows, raises), selected).errors.length) unwritten = 'The list was left as it is, because something rose. For a renamed or split file run --move first, then --lower.';
    else if (JSON.stringify(lower) !== JSON.stringify(rows)) {
      for (const [file, rules] of [[baseline, pageRules], [kitBaseline, kitRules]]) {
        const next = pick(lower, rules);
        if (JSON.stringify(next) === JSON.stringify(pick(rows, rules))) continue;
        if (file === baseline) writeList(data(file), next);
        else fs.writeFileSync(data(file), JSON.stringify(next, null, 2) + '\n');
      }
      rows = lower;
    }
  }
  rows = allowed(rows, raises);
  const { errors, falls } = judge(now, rows, selected, false, hits);

  if (o.table) {
    table(pick(now, pageRules), pick(rows, pageRules), files, o.kinds, o.page);
    if (whole) {
      console.log('kit rule\tnow\tbaseline');
      const sum = row => Object.values(row || {}).flatMap(Object.values).reduce((a, b) => a + b, 0);
      for (const r of kitRules) console.log([r, sum(now[r]), sum(rows[r])].join('\t'));
      console.log('kind\tproperty\tvalue\tsites\tfiles');
      for (const g of groups) console.log([g.target, g.prop, g.value, g.count, g.files.length].join('\t'));
    }
  }
  const printed = new Map();
  for (const h of hits) if (o.report || o.files || (!o.table && h.level === 'hint') || h.level === 'stop' && (now[h.rule]?.[h.file]?.[h.kind] || 0) > (rows[h.rule]?.[h.file]?.[h.kind] || 0)) {
    const [reason, ...example] = h.message.split('\n');
    const code = example.join('\n');
    if (!printed.has(h.file)) printed.set(h.file, new Map());
    const groups = printed.get(h.file);
    if (!groups.has(code)) groups.set(code, []);
    groups.get(code).push(`${labels.get(h.file) || h.file}:${h.line}:${h.column} ${h.level} ${h.rule} ${reason}`);
  }
  for (const groups of printed.values()) for (const [code, lines] of groups) {
    if (code) lines.push(code);
    console.log(lines.join('\n'));
  }
  const totals = Object.keys(levels).map(r => hits.filter(h => h.rule === r).length);
  console.log(Object.keys(levels).map((r, i) => r + '=' + totals[i]).join(' ') + ' total=' + hits.length);
  if (o.history) console.log([new Date().toISOString(), ...totals, hits.length].join(','));
  if (selected) for (const fall of falls) console.log(fall);
  else errors.push(...falls);
  if (unwritten) errors.push(unwritten);
  if (errors.length) {
    for (const error of errors) console.error(error.replace(/src\/pages\/_external\/\d+\/[^ ]+/, f => labels.get(f) || f));
    process.exitCode = 1;
  }
}
module.exports = { readExceptions, readList, writeList, readRaises, allowed, includeMissing, checkUsage, checkRaises, examples, disabledButton, lineFor, editor, PARTS, pageRules, kitRules, readParts, repeated, validate, partsFor, levels, inspect, scan, count, judge, applyExceptions, similar, remap, filesIn, main };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (err) { console.error(err.message); process.exitCode = 1; }
  finally { console.log(`time ${((performance.now() - started) / 1000).toFixed(3)}s`); }
}
