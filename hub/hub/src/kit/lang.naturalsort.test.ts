// One natural order of names in the Hub's language (compareNatural): the data view's sort, the file chooser and the model
// lists agree, follow the language chosen in the Hub (not the browser's), and change with it.
import { afterEach, describe, expect, it } from 'vitest';
import { compareValues, sortRows } from './data/DataTableViewLogic';
import { compareNatural, installLanguage } from './lang';
import { chooserRows, type ChooserEntry } from './pickers/fileChooser';
import { drillOrder, type ModelRow } from './pickers/modelViews';

// Turkish sorts "ç" as its own letter after "c"; English (the test browser's locale) folds it into "c".
const NAMES = ['cb', 'ça'];
const file = (name: string): ChooserEntry => ({ name, dir: false });
const model = (label: string) => ({ spec: label, label, current: false, recommended: false, ready: 'ready' }) as unknown as ModelRow;

const orders = () => ({
  natural: [...NAMES].sort(compareNatural),
  table: sortRows(NAMES, (x) => x, false),
  chooser: chooserRows(NAMES.map(file), '', { sort: 'name', desc: false, hidden: false }).map((e) => e.name),
  models: NAMES.map(model).sort(drillOrder).map((r) => r.label),
});

afterEach(() => installLanguage('en', null, []));

describe('compareNatural', () => {
  it('numbers by value, case folded', () => {
    expect(['web-10', 'Web-2', 'web-1'].sort(compareNatural)).toEqual(['web-1', 'Web-2', 'web-10']);
    expect(compareValues('web-2', 'web-10')).toBeLessThan(0);
  });

  it('every kit name sort follows the Hub language, whatever the browser says', () => {
    expect(new Intl.Collator(undefined, { sensitivity: 'base' }).compare('ça', 'cb')).toBeLessThan(0);
    const en = orders();
    expect(en).toEqual({ natural: ['ça', 'cb'], table: ['ça', 'cb'], chooser: ['ça', 'cb'], models: ['ça', 'cb'] });
    installLanguage('tr', {}, ['tr']);
    const tr = orders();
    expect(tr).toEqual({ natural: ['cb', 'ça'], table: ['cb', 'ça'], chooser: ['cb', 'ça'], models: ['cb', 'ça'] });
  });
});
