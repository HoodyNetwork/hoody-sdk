// Public hrefs of the guide page: the only file other pages may import from this folder.
export type GuideSection = 'ask' | 'connect' | 'skills' | 'build' | 'links' | 'bots' | 'tools' | 'try' | 'realms' | 'topics' | 'keys' | 'look' | 'lookup';

export const links = {
  guide: '/guide',
  supportTopic: '/guide#guide-topic-support-how',
  aim: (id: string | undefined) => (id ? `/guide?do=${encodeURIComponent(id)}` : '/guide'),
  section: (id: GuideSection) => `/guide#${id}`,
  door: (door: string) => `/guide?door=${encodeURIComponent(door)}#connect`,
  botDoor: (door: string) => `/guide?bdoor=${encodeURIComponent(door)}#bots`,
} as const;
