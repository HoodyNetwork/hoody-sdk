// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseCatalogue } from './catalogue';
import raw from './catalogue.gen.json';
import ar from './Ready.strings.ar.json';
import de from './Ready.strings.de.json';
import en from './Ready.strings.en.json';
import es from './Ready.strings.es.json';
import fr from './Ready.strings.fr.json';
import id from './Ready.strings.id.json';
import italian from './Ready.strings.it.json';
import ja from './Ready.strings.ja.json';
import ko from './Ready.strings.ko.json';
import pt from './Ready.strings.pt-BR.json';
import tr from './Ready.strings.tr.json';
import zh from './Ready.strings.zh-Hans.json';
import { findBots, oneLetterApart, searchBots } from './search';
import { WISH_WORDS } from './wish-words';
import { KEPT, KNOWN, TUNED, type Wish } from './wishes.helper';
import blind1 from './wishes.blind1.json';
import blind2 from './wishes.blind2.json';
import blind3 from './wishes.blind3.json';
import { EASILY_CONFUSED, SAME_IN_EVERY_LANGUAGE, SITE_THERE_OR_WANTED, type Pair } from './wishes.pairs.helper';

const bots = parseCatalogue(raw);
const all = bots.map((b) => b.slug);
/** The kinds' names of every language, as the list gives them to the search. */
const STRINGS: Readonly<Record<string, Readonly<Record<string, string>>>> = { ar, de, en, es, fr, id, it: italian, ja, ko, 'pt-BR': pt, tr, 'zh-Hans': zh };
const searched = (typed: string, lang = 'en') => searchBots(bots, typed, (k) => STRINGS[lang]?.[`kind.${k}`] ?? 'Other');
const found = (typed: string, lang = 'en') => searched(typed, lang).fits.map((b) => b.slug);
const isRight = (w: Wish): boolean => (w.wanted === null ? found(w.typed, w.lang).length === 0 : found(w.typed, w.lang)[0] === w.wanted);
const wrongOf = (wishes: readonly Wish[]): string[] => wishes.filter((w) => !isRight(w)).map((w) => w.typed);

describe('the search of the ready-made Bots', () => {
  it('gives the whole catalogue in its order when nothing is typed', () => {
    expect(found('  ')).toEqual(all);
  });
  it('finds a Bot by the words people ask with', () => {
    expect(found('is my site up')[0]).toBe('site-guard');
    expect(found('payment reminder')).toEqual(['invoice-desk']);
  });
  it('does not need every word, but enough of them', () => {
    expect(found('invoice')).toEqual(['invoice-desk']);
    expect(found('invoice dishwasher')).toEqual(['invoice-desk']);
    expect(found('letters')).toEqual(['school-digest']);
    expect(found('letters dishwasher')).toEqual([]);
  });
  it('shows both Bots when two things are asked for', () => {
    expect([...found('invoice weather')].sort()).toEqual(['invoice-desk', 'morning-brief']);
  });
  it('forgives one wrong letter in a word of five letters or more', () => {
    expect(found('invocie')).toEqual(['invoice-desk']); // swapped
    expect(found('wether')).toEqual(['morning-brief']); // one missing
    expect(found('certifikate')).toEqual(['site-guard']); // another letter
    expect(found('certifikade')).toEqual([]); // two wrong
  });
  it('forgives one wrong letter inside a sentence, and with an ending', () => {
    expect(found('Please write an invioce for Tom')[0]).toBe('invoice-desk');
    expect(found('Rechnugen', 'de')).toEqual(['invoice-desk']);
    expect(found('Meine Festplate ist voll', 'de')[0]).toBe('server-caretaker');
  });
  it('forgives nothing in a short word', () => {
    expect(found('ssl')).toEqual(['site-guard']);
    expect(found('sxl')).toEqual([]);
  });
  it('does not mind upper case and accents', () => {
    expect(found('ÍNVOICE')).toEqual(['invoice-desk']);
    expect(found('Server')).toEqual(found('sërver'));
  });
  it('searches the name of the kind too', () => {
    expect(found('office').sort()).toEqual(['invoice-desk', 'meeting-notes']);
    expect(found('Büro', 'de').sort()).toEqual(['invoice-desk', 'meeting-notes']);
  });
  it('still answers the words of the kinds there were before', () => {
    expect(found('paperwork')).toEqual(['invoice-desk']);
    expect(found('developers')).toEqual(['server-caretaker']);
    expect(found('team').sort()).toEqual(['meeting-notes', 'school-digest']);
  });
  it('finds the Website Builder first by every word for a website, in each language', () => {
    const words: Readonly<Record<string, readonly string[]>> = {
      en: ['website', 'site', 'homepage', 'landing page', 'I want a website'], ar: ['موقع', 'صفحة رئيسية', 'صفحة هبوط'], de: ['Webseite', 'Homepage', 'Landingpage', 'Startseite'],
      es: ['sitio web', 'página web', 'página de inicio'], fr: ['site web', "page d'accueil", "page d'atterrissage"], id: ['situs web', 'halaman utama', 'beranda'], it: ['sito web', 'pagina iniziale'],
      ja: ['ウェブサイト', 'ホームページ', 'ランディングページ'], ko: ['웹사이트', '홈페이지', '랜딩 페이지', '랜딩페이지'], 'pt-BR': ['site', 'página inicial', 'página de destino'],
      tr: ['web sitesi', 'ana sayfa', 'açılış sayfası'], 'zh-Hans': ['网站', '主页', '首页', '落地页', '着陆页'],
    };
    for (const [lang, list] of Object.entries(words)) for (const typed of list) expect({ typed, first: found(typed, lang)[0] }).toEqual({ typed, first: 'website-builder' });
  });
  it('puts the best match first', () => {
    // "page" is in a title and in other fields of others.
    expect(found('page')[0]).toBe('page-watch');
  });
  it('finds nothing for what nobody offers, or for signs alone', () => {
    expect(found('dishwasher')).toEqual([]);
    expect(found('??')).toEqual([]);
  });
  it('knows one letter apart', () => {
    expect(oneLetterApart('invoice', 'invocie')).toBe(true);
    expect(oneLetterApart('invoice', 'invoices')).toBe(true);
    expect(oneLetterApart('invoice', 'voice')).toBe(false);
  });
});

describe('while a person is still typing', () => {
  it('hides nothing after one letter, but puts the Bots that start with it first', () => {
    expect(found('b')[0]).toBe('backup-keeper');
    expect([...found('b')].sort()).toEqual([...all].sort());
    expect([...found('я')].sort()).toEqual([...all].sort());
  });
  it('hides nothing while only small words are typed', () => {
    for (const typed of ['I want', 'Tell me wh', 'I need a b', 'Ich möchte', 'Je veux', '我想', 'ボットがほしい', '봇이 필요해']) expect(found(typed)).toEqual(all);
  });
  it('takes the last word for the start of one', () => {
    expect(found('back')).toContain('backup-keeper');
    expect(found('homep')).toContain('website-builder');
    expect(found('letters fr')).toEqual(['school-digest']);
    expect(found('备', 'zh-Hans')[0]).toBe('backup-keeper');
  });
});

describe('other ways of writing', () => {
  it('finds words in Japanese, Chinese and Korean, which stand without spaces or with endings', () => {
    expect(found('請求書を作ってほしい', 'ja')[0]).toBe('invoice-desk');
    expect(found('服务器硬盘满了', 'zh-Hans')[0]).toBe('server-caretaker');
    expect(found('회의록을 정리해줘', 'ko')[0]).toBe('meeting-notes');
  });
  it('does not take a part of another word for a word', () => {
    expect(found('ドリンクを注文して', 'ja')).toEqual([]); // drink, not link
    expect(found('드링크 추천해 줘', 'ko')).toEqual([]);
    expect(found('shopping')).toEqual([]);
  });
  it('reads Arabic with its article, the small words written onto a word, and other forms of a letter', () => {
    for (const typed of ['فاتورة', 'الفاتورة', 'فاتوره', 'للفاتورة', 'والفواتير', 'فاتورتي', 'فَاتُورَة']) expect(found(typed, 'ar')).toEqual(['invoice-desk']);
    expect(found('أخبار', 'ar')).toEqual(found('اخبار', 'ar'));
    expect(found('أريد مدرس رياضيات', 'ar')).toEqual([]); // a teacher, not the school
  });
  it('finds a word at the end of one written together', () => {
    expect(found('Vereinswebsite', 'de')[0]).toBe('website-builder');
    expect(found('Teambesprechung', 'de')).toEqual(['meeting-notes']);
  });
  it('takes the Turkish i and ı, large and small, for the same letter', () => {
    const wanted = found('bağlantı', 'tr');
    expect(wanted).toEqual(['second-brain']);
    for (const typed of ['BAĞLANTI', 'baglanti', 'BAGLANTİ']) expect(found(typed, 'tr')).toEqual(wanted);
    expect(found('SİTEM ÇÖKTÜ', 'tr')[0]).toBe('site-guard');
    expect(found('FİYAT', 'tr')).toEqual(found('fiyat', 'tr'));
  });
});

/** Written while the search was tuned, to break it: they say what it can do, not how good it is. */
const LATER_FITTING: readonly (readonly [string, string, string])[] = [
  ['en', 'Who still owes me money', 'invoice-desk'], ['en', 'Keep a copy of my shop folder somewhere else', 'backup-keeper'], ['en', 'What happened to my bots today', 'daily-desk'], ['en', 'Write down who does what after the board meeting', 'meeting-notes'],
  ['en', 'Will it rain tomorrow', 'morning-brief'], ['en', 'Watch this page and tell me when it changes', 'page-watch'], ['en', 'When is the parents evening', 'school-digest'], ['en', 'Where did I put that recipe', 'second-brain'],
  ['en', 'Something crashed on my server', 'server-caretaker'], ['en', 'My website does not work', 'site-guard'], ['en', 'Put our menu online', 'website-builder'],
  ['de', 'Meine Seite ist down', 'site-guard'], ['de', 'Der Kunde hat noch nicht bezahlt', 'invoice-desk'], ['de', 'Datensicherung für meinen Laptop', 'backup-keeper'], ['de', 'Briefe von der Schule lesen', 'school-digest'],
  ['es', 'El sitio web no funciona', 'site-guard'], ['es', 'Mi página está caída', 'site-guard'], ['es', 'Dame las noticias de hoy', 'morning-brief'], ['es', 'Está otra vez disponible el libro', 'page-watch'],
  ['fr', 'Mon site est en panne', 'site-guard'], ['fr', 'Je veux un site internet', 'website-builder'], ['fr', 'Rappelle-moi la réunion des parents d’élèves', 'school-digest'], ['fr', 'Range mes liens', 'second-brain'],
  ['it', 'Il server è lento', 'server-caretaker'], ['it', 'Chi non ha ancora pagato', 'invoice-desk'], ['it', 'Le notizie del giorno', 'morning-brief'], ['it', 'Il sito è offline', 'site-guard'],
  ['pt-BR', 'Emitir nota fiscal', 'invoice-desk'], ['pt-BR', 'Meu site está fora do ar', 'site-guard'], ['pt-BR', 'Backup do servidor', 'backup-keeper'], ['pt-BR', 'Resumir a reunião', 'meeting-notes'],
  ['id', 'Buat situs untuk toko saya', 'website-builder'], ['id', 'Situs saya tidak bisa diakses', 'site-guard'], ['id', 'Siapa yang belum bayar tagihan', 'invoice-desk'],
  ['tr', 'Web sitem çöktü', 'site-guard'], ['tr', 'Kim ödeme yapmadı', 'invoice-desk'], ['tr', 'Yarın hava nasıl', 'morning-brief'], ['tr', 'Stokta olunca haber ver', 'page-watch'],
  ['ar', 'من لم يدفع بعد', 'invoice-desk'], ['ar', 'موقعي متوقف', 'site-guard'], ['ar', 'ما أخبار اليوم', 'morning-brief'], ['ar', 'لخص الاجتماع', 'meeting-notes'],
  ['ja', 'ウェブサイトが開かない', 'site-guard'], ['ja', 'まだ払っていないお客さんは誰', 'invoice-desk'], ['ja', '再入荷したら教えて', 'page-watch'], ['ja', 'ディスクがいっぱい', 'server-caretaker'],
  ['ko', '홈페이지가 안 열려요', 'site-guard'], ['ko', '재고 들어오면 알려줘', 'page-watch'], ['ko', '유치원 알림장 정리해 줘', 'school-digest'], ['ko', '서버가 느려요', 'server-caretaker'],
  ['zh-Hans', '谁还没付款', 'invoice-desk'], ['zh-Hans', '网站挂了', 'site-guard'], ['zh-Hans', '降价了告诉我', 'page-watch'], ['zh-Hans', '今天天气怎么样', 'morning-brief'], ['zh-Hans', '整理会议记录', 'meeting-notes'],
];
const LATER_NONE: readonly (readonly [string, readonly string[]])[] = [
  ['en', ['Download a video', 'Make a shopping list', 'Turn down the music', 'Pay my electricity bill', 'Set a timer for ten minutes', 'Convert this PDF to Word', 'Watch a movie with me', 'Remind me to buy milk', 'Find me a goalkeeper', 'Write an article about dogs', 'Wake me every morning', 'Search for flights', 'Summarize this book', 'Post on Instagram every day', 'Call me in a minute', 'Read me a bedtime story', 'Find a parking space', 'Is John working today']],
  ['de', ['Beantworte meine E-Mails', 'Wie komme ich weiter', 'Am Dienstag zum Friseur', 'Mein Auto ist kaputt', 'Sicher über die Straße gehen']],
  ['es', ['Estoy agotado', 'Encuentra un sitio para comer', 'Se me cae el pelo']],
  ['fr', ['Ma voiture est en panne', 'Raconte une histoire à mes enfants', 'Apprends-moi à cuisiner']],
  ['it', ['Sono esaurito', 'Racconta una barzelletta', 'Trova un parcheggio']],
  ['pt-BR', ['Toque uma música', 'Me ajude na escolha de um carro']],
  ['id', ['Bantu kita memasak', 'Ceritakan lelucon']],
  ['tr', ['Bu kitabı özetle', 'Arabam için yedek parça bul', 'Bana bir şaka anlat']],
  ['ar', ['احك لي نكتة', 'سيارتي معطلة']],
  ['ja', ['試験に落ちた', '電話がつながらない']],
  ['ko', ['동영상 다운로드해 줘', '코트 입고 나가자']],
  ['zh-Hans', ['讲个笑话', '写一首诗', '瓶盖打不开', '发一条短信给妈妈']],
];
const LATER: readonly Wish[] = [
  ...LATER_FITTING.map(([lang, typed, wanted]) => ({ lang, typed, wanted })),
  ...LATER_NONE.flatMap(([lang, lines]) => lines.map((typed) => ({ lang, typed, wanted: null }))),
];

describe('sentences that are easy to mix up', () => {
  const wishesOf = (pairs: readonly Pair[]): Wish[] => pairs.map(([typed, lang, wanted]) => ({ typed, lang, wanted }));
  it('are the same sixteen in each of the twelve languages, with every Bot among them', () => {
    const ofEnglish = SAME_IN_EVERY_LANGUAGE.filter(([, lang]) => lang === 'en').map(([, , first]) => first);
    expect(ofEnglish).toHaveLength(16);
    expect([...new Set(ofEnglish)].sort()).toEqual([...all].sort());
    for (const lang of Object.keys(STRINGS)) expect({ lang, first: SAME_IN_EVERY_LANGUAGE.filter((pair) => pair[1] === lang).map(([, , first]) => first) }).toEqual({ lang, first: ofEnglish });
  });
  it('lead to the right Bot in every language: down or wanted, who owes or write one, the price or the page', () => {
    expect(wrongOf(wishesOf(SAME_IN_EVERY_LANGUAGE))).toEqual([]);
  });
  it('lead to the right Bot where two are easily confused', () => {
    expect(wrongOf(wishesOf(EASILY_CONFUSED))).toEqual([]);
  });
  // What is still wrong, so that a change is seen. Take it out when it gets right.
  it('tell a website that is there from one that is wanted, but for one', () => {
    expect(wrongOf(wishesOf(SITE_THERE_OR_WANTED))).toEqual(['Meine Webseite ist nicht mehr da']);
  });
});

describe('people’s own sentences', () => {
  it('has enough of them: five per language, fifteen that no Bot fits', () => {
    const wishes = [...KNOWN, ...TUNED, ...KEPT];
    for (const lang of Object.keys(STRINGS)) expect(wishes.filter((w) => w.lang === lang && w.wanted !== null).length).toBeGreaterThanOrEqual(5);
    expect(wishes.filter((w) => w.wanted === null).length).toBeGreaterThanOrEqual(15);
    expect(wishes.every((w) => w.wanted === null || all.includes(w.wanted))).toBe(true);
  });
  it('finds the right Bot for the 16 English wishes known from the start, and nothing for the three others', () => {
    expect(wrongOf(KNOWN)).toEqual([]);
  });
  it('is right for the wishes it was tuned on', () => {
    expect(wrongOf(TUNED)).toEqual([]);
  });
  it('is right for the wishes kept aside', () => {
    expect(wrongOf(KEPT)).toEqual([]);
  });
  // A list of what is still wrong, so that a change for the better or the worse is seen. Take out what gets right.
  it('is wrong for these wishes only, of those added while tuning', () => {
    expect(wrongOf(LATER)).toEqual(['Kim ödeme yapmadı', 'Call me in a minute', 'Sono esaurito', 'Me ajude na escolha de um carro']);
  });
  // Two sets written by somebody who had not seen the words. On their first run 54 and 50 of 72 were right, and nothing was
  // found for 36 and 33 of the 36 that no Bot fits. Words were added after that, so this is no measure any more.
  it('is wrong for these wishes only, of those written blind', () => {
    expect(wrongOf(blind1)).toEqual(['お世話になった先生にお礼の手紙を書きたい', 'em vez de abrir bot por bot, me manda um resumão no fim do dia']);
    expect(wrongOf(blind2)).toEqual([
      'we talk for an hour every tuesday and afterwards nobody remembers who was supposed to do what',
      'المدرسة كل يوم ترسل ورقة جديدة وأنا أنسى موعد الرحلة وإيش لازم أوقّع',
      'schon wieder einen Zettel im Ranzen übersehen, Wandertag ohne Geld und ohne Brotzeit',
      "M'avertir dès que l'expo n'affiche plus complet",
      'contoh surat izin sakit buat kantor',
      'ボットの通知が多すぎるので1日1回にまとめてほしい',
      '先生へのお礼の手紙の書き方',
      'em vez de ficar olhando bot por bot, receber um recado só por dia com as novidades de todos',
      '机器人装了好几个，懒得一个个看，每天跟我说一次重点就行',
    ]);
  });
  // A third set written blind, fifteen per language, short and with typing mistakes. This is its first run, and no word was
  // added for it, so it still measures: keep it so, and write down here what a change does to it. The names of the
  // four kinds count too: with them a Spanish wish to be told finds Page Watch.
  it('finds 151 of 180 short wishes with typing mistakes, and has the right Bot first or second for 172', () => {
    const wishes: readonly Wish[] = blind3;
    expect(wishes).toHaveLength(180);
    expect(wishes.length - wrongOf(wishes).length).toBe(151);
    const place = wishes.map((w) => { const { fits, near } = searched(w.typed, w.lang); return [...fits, ...near].findIndex((b) => b.slug === w.wanted) + 1; });
    expect({ first: place.filter((n) => n === 1).length, second: place.filter((n) => n === 2).length, missing: place.filter((n) => n === 0).length }).toEqual({ first: 164, second: 8, missing: 6 });
  });
});

describe('the Bots that are near', () => {
  it('are the ones with too little of it, closest first, when nothing fits', () => {
    const { fits, near } = searched('kunde zahlt nicht, ich vergess das manhen', 'de');
    expect(fits).toEqual([]);
    expect(near[0]?.slug).toBe('invoice-desk');
  });
  it('are never among those that fit, and nobody is near when no word is known', () => {
    for (const { typed, lang } of [...KNOWN, ...TUNED, ...LATER]) {
      const { fits, near } = searched(typed, lang);
      expect(near.filter((b) => fits.includes(b))).toEqual([]);
    }
    expect(searched('dishwasher')).toEqual({ fits: [], near: [] });
  });
});

describe('the words of the ready-made Bots', () => {
  it('are there for every Bot of the catalogue, 6 to 15 in each of the twelve languages, and for no other', () => {
    expect(Object.keys(WISH_WORDS).sort()).toEqual(bots.map((b) => b.id).sort());
    for (const lists of Object.values(WISH_WORDS)) {
      expect(Object.keys(lists)).toHaveLength(12);
      for (const list of Object.values(lists)) {
        const words = list.split(/[\s|]+/).filter(Boolean);
        expect(words.length).toBeGreaterThanOrEqual(6);
        expect(words.length).toBeLessThanOrEqual(15);
        expect(new Set(words).size).toBe(words.length);
        expect(list.split('|')).toHaveLength(2);
      }
    }
  });
  it('are not needed: a new Bot is found by its title, tags and sentences alone', () => {
    const [first] = bots;
    if (!first) throw new Error('no Bot');
    const twelfth = { ...first, id: 'hoody/plant-friend', slug: 'plant-friend', title: 'Plant Friend', line: 'Tells you when to water.', tags: ['plants', 'garden'], askedAs: ['water my flowers'] };
    const more = [...bots, twelfth];
    const slugs = (typed: string) => findBots(more, typed, () => 'Other').map((b) => b.slug);
    expect(slugs('Please water my flowers when I am away')[0]).toBe('plant-friend');
    expect(slugs('Look after the garden')).toEqual(['plant-friend']);
    expect(slugs('My disk is always full')[0]).toBe('server-caretaker');
  });
});
