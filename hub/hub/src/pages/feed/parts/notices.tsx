// What a Feed goes on without: its folder can't be read, or a chosen thinking level does not count for the model. One calm line, one at
// a time, with the way to the setting that mends it. It is said until somebody has read it or it is mended; another folder or another
// level is said anew. That it was read stays in this tab's memory only.
import { TextButton, useLevelName, useStrings } from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import { modelName } from '../models';
import type { Feed } from '../types';
import strings from './notices.strings.en.json';

const read = new Set<string>();
export const forgetNotices = (): void => read.clear();

export function useNotice(feed: Feed, on: { folder: () => void; level: () => void }): { text: string; button: ReactNode } | null {
  const t = useStrings(strings);
  const nameOfLevel = useLevelName();
  const [, setDone] = useState(0);
  const { models } = feed.settings;
  const all = [
    ...(feed.folderUnread ? [{ key: JSON.stringify([feed.id, 'folder', feed.folder]), text: t('folder', { folder: feed.folder }), way: t('folder.do'), go: on.folder }] : []),
    ...(models ? feed.levelNotes ?? [] : []).map(({ row, asked, takes }) => {
      const model = modelName(models![row === 'small' ? 'questions' : 'work'].model);
      return { key: JSON.stringify([feed.id, row, asked, model]), text: t('level', { level: nameOfLevel(asked), model }), way: t(takes.length > 0 ? 'level.do' : 'level.model'), go: on.level };
    }),
  ];
  // Mended meanwhile: should it come again, it is said again.
  const stands = all.map((x) => x.key).join('\n');
  useEffect(() => { for (const key of [...read]) if ((JSON.parse(key) as string[])[0] === feed.id && !stands.split('\n').includes(key)) read.delete(key); }, [feed.id, stands]);
  const now = all.find((x) => !read.has(x.key));
  if (!now) return null;
  const done = (): void => { read.add(now.key); setDone((n) => n + 1); };
  return { text: now.text, button: <><TextButton literal onPress={now.go}>{now.way}</TextButton><TextButton onPress={done}>{t('ok')}</TextButton></> };
}
