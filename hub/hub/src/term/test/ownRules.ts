// Style rules a test writes itself, through the real translator (css-translate) and resolver (css-table.ts), at the wide
// class (120 columns). A test of a layout rule states the rule here: a page's stylesheet changes with the page, and a
// class that is gone there draws unstyled and proves nothing. Lengths are in px (8 px a column); var() has no tokens here.
import { clearStyleLedger, resolverFor } from '../jsx/css-table';
import { setStyleTable } from '../jsx/style';
import { translateModule } from '../../../scripts/term/css-translate/module';
import { envFor, WIDTH_CLASSES } from '../../../scripts/term/css-translate/queries';

const MODULE = 'pages/own/own.module.css';

/** Installs `css` as the only stylesheet and gives its classes by name; an unknown name throws. */
export function ownRules(css: string): Readonly<Record<string, string>> {
  const wide = WIDTH_CLASSES.wide!;
  const made = translateModule(MODULE, css, envFor(wide), { get: () => undefined });
  clearStyleLedger();
  setStyleTable(resolverFor({ version: 1, generated: '', widthClass: wide, unitModel: {}, modules: { [MODULE]: made.exports }, classes: Object.fromEntries(made.entries.map((e) => [e.id, e])) }));
  return new Proxy(made.exports as Record<string, string>, {
    get(all, name) {
      const id = typeof name === 'string' ? all[name] : undefined;
      if (id === undefined) throw new Error(`ownRules: no class ${String(name)} in this test's rules`);
      return id;
    },
  });
}
