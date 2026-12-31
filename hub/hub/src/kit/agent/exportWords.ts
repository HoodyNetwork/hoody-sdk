import { englishTable, localized } from '../lang';
import type { Words } from './export';
import strings from './export/export.strings.en.json';

// The web build localizes imports at module load. Resolve again at the start
// of each export against the installed Hub tables, keeping the original fallback.
export function exportWords(): Words {
  const english = englishTable(strings) as Words;
  return { ...localized('kit/agent/export/export.strings.en.json', english) };
}
