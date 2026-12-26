// What people might type into "What should it do?", and the Bot that should come first. Written before the word list and
// before the scoring, one per Bot and language. Every third line, counted from the top, is KEPT ASIDE: it was not looked
// at while the search was tuned. Do not reorder: the place of a line decides that.

export interface Wish {
  readonly lang: string;
  readonly typed: string;
  /** The Bot that should come first; null: no Bot fits, so the list has to stay empty. */
  readonly wanted: string | null;
}

const ORDER = [
  'backup-keeper', 'daily-desk', 'invoice-desk', 'meeting-notes', 'morning-brief', 'page-watch', 'school-digest', 'second-brain', 'server-caretaker', 'site-guard', 'website-builder',
] as const;

/** Per language one wish for each Bot, in the order above. */
const FITTING: readonly (readonly [string, readonly string[]])[] = [
  ['en', [
    'I am afraid of losing my photos if the laptop breaks',
    'Give me one overview of what all my bots did',
    'Make a bill for a client',
    'Who promised to do what in our last call',
    'What is the weather and what is on my calendar today',
    'Let me know when the sneakers are back in stock',
    'Do not let me forget the permission slip for the school trip',
    'Save this article so I can find it later',
    'Warn me before my server runs out of space',
    'Check if my web shop is still running',
    'Make a small website for our restaurant',
  ]],
  ['de', [
    'Sichere meine Dateien jede Nacht auf einen anderen Rechner',
    'Fasse mir einmal am Tag zusammen, was meine Bots gemacht haben',
    'Schreib eine Rechnung für meinen Kunden',
    'Mach aus meinen Notizen ein Protokoll der Sitzung',
    'Sag mir jeden Morgen das Wetter und meine Termine',
    'Sag mir Bescheid, wenn das Fahrrad billiger wird',
    'Erinnere mich an den Elternabend',
    'Merk dir diesen Link für später',
    'Meine Festplatte ist ständig voll',
    'Ist meine Webseite gerade erreichbar',
    'Ich brauche eine Homepage für meinen Friseursalon',
  ]],
  ['es', [
    'Haz una copia de seguridad de mis archivos cada noche',
    'Quiero un solo resumen diario de todos mis bots',
    '¿Quién no me ha pagado todavía?',
    'Convierte la transcripción de la reunión en un acta',
    'Cada mañana dime el tiempo y mis citas',
    'Avísame cuando baje el precio de este vuelo',
    'Qué tengo que firmar para el colegio esta semana',
    'Guarda este enlace para leerlo luego',
    'El disco del servidor está casi lleno',
    'Avísame si mi página web se cae',
    'Necesito una página web para mi peluquería',
  ]],
  ['fr', [
    'Sauvegarde mes dossiers toutes les nuits',
    'Dis-moi en un message ce que mes bots ont fait',
    'Relance les clients qui n’ont pas payé',
    'Rédige le compte rendu de la réunion',
    'La météo et mon agenda chaque matin',
    'Préviens-moi quand le prix baisse',
    'Rappelle-moi les papiers à rendre à l’école',
    'Retrouve la note que j’ai écrite sur le jardin',
    'Mon serveur n’a plus de place',
    'Mon site est-il en ligne',
    'Crée un site pour ma boulangerie',
  ]],
  ['it', [
    'Fai una copia dei miei file ogni notte',
    'Un riepilogo al giorno di tutti i miei bot',
    'Prepara una fattura per un cliente',
    'Scrivi il verbale della riunione di condominio',
    'Ogni mattina il meteo e gli appuntamenti di oggi',
    'Avvisami quando torna disponibile',
    'Leggi le circolari della scuola e dimmi cosa devo fare',
    'Ricordati questo link',
    'Il disco è sempre pieno',
    'Dimmi se il mio sito non funziona',
    'Voglio un sito per il mio ristorante',
  ]],
  ['pt-BR', [
    'Quero um backup dos meus arquivos toda noite',
    'Um resumo por dia do que meus bots fizeram',
    'Emitir uma fatura para o cliente',
    'Faça a ata da reunião de hoje',
    'Toda manhã me mande a previsão do tempo e as notícias',
    'Me avise quando o preço cair',
    'Não me deixe esquecer a reunião de pais',
    'Guarde este link para eu ler depois',
    'O servidor está sem espaço',
    'Meu site caiu e ninguém me avisou',
    'Preciso de um site para minha padaria',
  ]],
  ['id', [
    'Cadangkan file saya setiap malam',
    'Satu ringkasan harian dari semua bot saya',
    'Buatkan faktur untuk pelanggan saya',
    'Buat notulen dari rapat tadi',
    'Kirim cuaca dan jadwal saya setiap pagi',
    'Beri tahu saya kalau harganya turun',
    'Ingatkan saya surat izin dari sekolah',
    'Simpan tautan ini untuk dibaca nanti',
    'Disk server saya hampir penuh',
    'Apakah situs saya sedang mati',
    'Buatkan website untuk warung saya',
  ]],
  ['tr', [
    'Dosyalarımı her gece yedekle',
    'Botlarımın ne yaptığını tek mesajda özetle',
    'Müşterime fatura kes',
    'Toplantı tutanağını yaz',
    'Her sabah hava durumunu ve takvimimi gönder',
    'Fiyat düşünce haber ver',
    'Okuldan gelen yazıları oku ve bana hatırlat',
    'Bu bağlantıyı sonra okumak için sakla',
    'Sunucunun diski doldu',
    'SİTEM ÇÖKTÜ MÜ',
    'Kuaför salonum için bir internet sitesi yap',
  ]],
  ['ar', [
    'انسخ ملفاتي احتياطيا كل ليلة',
    'أعطني ملخصا يوميا عما فعلته كل البوتات',
    'اكتب فاتورة لعميلي',
    'اكتب محضر الاجتماع',
    'أرسل لي الطقس ومواعيدي كل صباح',
    'أخبرني عندما ينخفض السعر',
    'ذكرني برسائل المدرسة',
    'احفظ هذا الرابط لأقرأه لاحقا',
    'القرص ممتلئ دائما',
    'هل موقعي يعمل الآن',
    'أريد موقعا لمطعمي',
  ]],
  ['ja', [
    '毎晩ファイルをバックアップして',
    '全部のボットの結果を一つにまとめて',
    'お客さんへの請求書を作って',
    '会議の議事録を書いてほしい',
    '毎朝天気と予定を教えて',
    '値段が下がったら教えて',
    '学校のお便りを読んで締め切りを教えて',
    'このリンクをあとで読むために保存して',
    'サーバーの容量がいっぱいになる前に知らせて',
    'サイトが落ちたら知らせて',
    'お店のホームページを作りたい',
  ]],
  ['ko', [
    '매일 밤 내 파일을 백업해 줘',
    '내 봇들이 뭘 했는지 하루에 한 번 알려 줘',
    '고객에게 보낼 청구서를 만들어 줘',
    '회의록 작성해 줘',
    '매일 아침 날씨랑 일정 알려줘',
    '가격이 내려가면 알려 줘',
    '학교 가정통신문 읽고 할 일 알려 줘',
    '이 링크 나중에 읽게 저장해 줘',
    '디스크가 꽉 차기 전에 알려 줘',
    '내 사이트가 다운되면 알려 줘',
    '우리 가게 홈페이지 만들어 줘',
  ]],
  ['zh-Hans', [
    '每天晚上备份我的文件',
    '每天用一条消息告诉我所有机器人做了什么',
    '帮我给客户开发票',
    '把会议录音文字整理成纪要',
    '每天早上告诉我天气和日程',
    '这个商品有货了通知我',
    '提醒我孩子学校的家长会',
    '帮我记住这个链接',
    '服务器硬盘快满了',
    '我的网站打不开了告诉我',
    '给我的小店做一个网站',
  ]],
];

/** Wishes that none of the eleven Bots does. Four per language. */
const FITTING_NONE: readonly (readonly [string, readonly string[]])[] = [
  ['en', ['Order a pizza for tonight', 'Teach me to play the guitar', 'Write a letter to my landlord', 'Do my tax return']],
  ['de', ['Übersetze diesen Brief ins Englische', 'Spiel etwas Musik', 'Buche mir einen Flug nach Rom', 'Geh mit meinem Hund spazieren']],
  ['es', ['Traduce esta carta al inglés', 'Pide un taxi para mañana', 'Escribe un poema para mi novia', 'Enséñame a cocinar']],
  ['fr', ['Réserve une table pour ce soir', 'Traduis ce texte en anglais', 'Trouve-moi un nouvel appartement', 'Joue de la musique']],
  ['it', ['Prenota un volo per Roma', 'Traduci questa lettera', 'Insegnami a suonare la chitarra', 'Chiama mia madre']],
  ['pt-BR', ['Peça uma pizza', 'Escreva uma carta para o meu chefe', 'Reserve um hotel no Rio', 'Me ensine inglês']],
  ['id', ['Pesan tiket pesawat ke Bali', 'Terjemahkan surat ini', 'Ajari saya bermain gitar', 'Buat puisi untuk pacar saya']],
  ['tr', ['Köpeğimi gezdir', 'Bu mektubu çevir', 'Roma’ya uçak bileti al', 'Bana yemek tarifi ver']],
  ['ar', ['احجز لي رحلة إلى روما', 'ترجم هذه الرسالة', 'اطلب لي بيتزا', 'علمني العزف على الجيتار']],
  ['ja', ['犬の散歩をして', 'この手紙を翻訳して', 'ピザを注文して', 'ローマ行きの飛行機を予約して']],
  ['ko', ['강아지 산책시켜 줘', '이 편지를 번역해 줘', '피자 주문해 줘', '로마행 비행기 예약해 줘']],
  ['zh-Hans', ['帮我遛狗', '翻译这封信', '帮我订一张去罗马的机票', '教我弹吉他']],
];

const fitting: readonly Wish[] = FITTING.flatMap(([lang, lines]) => lines.map((typed, i) => ({ lang, typed, wanted: ORDER[i] ?? null })));
const none: readonly Wish[] = FITTING_NONE.flatMap(([lang, lines]) => lines.map((typed) => ({ lang, typed, wanted: null })));
const isKept = (_: Wish, i: number): boolean => i % 3 === 2;

/** The wishes the search was tuned on: two of three. */
export const TUNED: readonly Wish[] = [fitting, none].flatMap((all) => all.filter((w, i) => !isKept(w, i)));
/** The wishes kept aside: one of three. */
export const KEPT: readonly Wish[] = [fitting, none].flatMap((all) => all.filter(isKept));

/** The 16 wishes that were tried in English before, and the three that no Bot fits. Known from the start, so tuned on. */
export const KNOWN: readonly Wish[] = [
  { lang: 'en', typed: 'Tell me when my website is down', wanted: 'site-guard' },
  { lang: 'en', typed: 'Write my invoices', wanted: 'invoice-desk' },
  { lang: 'en', typed: 'Copy my files every night', wanted: 'backup-keeper' },
  { lang: 'en', typed: 'Remind me who has not paid', wanted: 'invoice-desk' },
  { lang: 'en', typed: 'Remember this link for me', wanted: 'second-brain' },
  { lang: 'en', typed: 'website down', wanted: 'site-guard' },
  { lang: 'en', typed: 'invoice', wanted: 'invoice-desk' },
  { lang: 'en', typed: 'backup', wanted: 'backup-keeper' },
  { lang: 'en', typed: 'price', wanted: 'page-watch' },
  { lang: 'en', typed: 'Turn this meeting into minutes', wanted: 'meeting-notes' },
  { lang: 'en', typed: 'Read the letters from school', wanted: 'school-digest' },
  { lang: 'en', typed: 'Is my shop online', wanted: 'site-guard' },
  { lang: 'en', typed: 'Tell me when the price drops', wanted: 'page-watch' },
  { lang: 'en', typed: 'I need a homepage for my bakery', wanted: 'website-builder' },
  { lang: 'en', typed: 'My disk is always full', wanted: 'server-caretaker' },
  { lang: 'en', typed: 'One message every morning', wanted: 'morning-brief' },
  { lang: 'en', typed: 'Walk my dog', wanted: null },
  { lang: 'en', typed: 'Book a flight to Rome', wanted: null },
  { lang: 'en', typed: 'Translate a letter', wanted: null },
];
