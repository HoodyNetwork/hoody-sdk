// The same as everyday.ts for people who type in their own language, whatever language the Hub is shown in: per place the nouns and
// verbs one would say, in Spanish, French, German, Portuguese, Italian, Turkish, Indonesian, Japanese, Korean, Chinese and
// Arabic. Accents and case do not matter (match.ts folds both sides). A word that means something else in English stays out.
const PLACES: Readonly<Record<string, string>> = {
  '/ai': 'charlar conversar programar traducir discuter programmer traduire programmieren ubersetzen gesprach conversa traduzir chiacchierare programmare tradurre sohbet cevir kodla obrolan terjemahkan 会話 翻訳 チャット 대화 번역 채팅 聊天 对话 翻译 محادثة ترجم دردشة',
  '/ai/models': 'modelo modele modell modello suscripcion abonnement assinatura abbonamento abonelik langganan モデル 모델 구독 模型 订阅 نموذج اشتراك',
  '/ai/rules': 'permiso detener parar autorisation arreter erlaubnis stoppen anhalten permissao permesso fermare izin durdur hentikan 許可 停止 허용 중지 权限 停止 إذن إيقاف',
  '/bots': 'asistente assistente assistent asisten asistan ボット 봇 비서 机器人 助手 بوت مساعد',
  '/feed': 'noticias nouvelles actualites nachrichten notizie haberler berita ニュース 뉴스 新闻 أخبار',
  '/computers': 'ordenador computadora servidor maquina lento reiniciar ordinateur serveur redemarrer rechner langsam neustart neustarten computador lenta riavviare lento bilgisayar sunucu yavas komputer lambat パソコン コンピュータ サーバー 再起動 遅い 컴퓨터 서버 재시작 느려 电脑 服务器 重启 太慢 حاسوب كمبيوتر خادم بطيء تشغيل',
  '/programs': 'programa aplicacion programme anwendung aplicativo programma applicazione uygulama aplikasi プログラム アプリ 프로그램 앱 程序 应用 برنامج تطبيق',
  '/files': 'archivo archivos carpeta subir descargar foto fotos fichier fichiers dossier telecharger datei dateien ordner hochladen herunterladen bilder arquivo arquivos pastas enviar baixar scaricare caricare cartella dosya klasor yukle indir berkas unggah unduh ファイル 写真 フォルダ アップロード 파일 사진 폴더 업로드 文件 照片 上传 下载 ملف ملفات صور تحميل',
  '/vms': '仮想マシン 가상머신 虚拟机',
  '/browsers': 'navegador pagina navigateur webseite navigatore tarayici peramban ブラウザ 브라우저 浏览器 متصفح',
  '/board': 'escritorio pantalla bureau ecran bildschirm schreibtisch tela schermo ekran layar 画面 화면 桌面 屏幕 شاشة',
  '/domains': 'dominio sitio domaine adresse webadresse sito alamat ドメイン サイト 도메인 사이트 域名 网站 نطاق موقع',
  '/tunnels': 'tunel tunnel terowongan トンネル 터널 隧道 نفق',
  '/mail': 'correo correos mensaje courriel messagerie postfach posteingang nachricht mensagem posta messaggio eposta kirim pesan surat メール 受信 메일 이메일 邮件 邮箱 بريد رسالة',
  '/mail/senders': 'bloquear remitente bloquer expediteur blockieren absender remetente bloccare mittente engelle gonderen blokir pengirim 迷惑メール 스팸 차단 垃圾邮件 مرسل حظر',
  '/notes': 'notas apuntar escribir ecrire notiz notizen aufschreiben anotar escrever appunti scrivere notlar catatan tulis ノート メモ 노트 메모 笔记 ملاحظة ملاحظات',
  '/vault': 'contrasena contrasenas secreto passwort passworter kennwort geheim senha senhas segredo segreto sifre sifreler parola sandi rahasia パスワード 秘密 비밀번호 密码 المرور',
  '/keys': 'llave llaves schlussel chave chaves chiave chiavi anahtar kunci トークン 토큰 密钥 مفتاح',
  '/keys/shared': 'compartir amigo partager acces ami teilen zugriff freund kollege kollegen compartilhar acesso condividere accesso amico collega paylas erisim arkadas bagikan akses teman 共有 アクセス 공유 접근 친구 共享 分享 朋友 مشاركة وصول صديق',
  '/account': 'cuenta contrasena seguridad compte passe securite konto passwort sicherheit abmelden conta senha seguranca sicurezza hesap sifre guvenlik akun sandi keamanan アカウント パスワード ログイン 계정 비밀번호 로그인 账户 账号 密码 登录 حساب المرور دخول أمان',
  '/account?section=profile': 'nombre idioma langue sprache nome lingua isim dil nama bahasa 名前 言語 이름 언어 名字 语言 اسم لغة',
  '/account?section=browser': 'oscuro tema sombre dunkel dunkler escuro scuro karanlik gelap ダーク テーマ 다크 테마 深色 主题 داكن مظهر',
  '/realms/new': 'cliente proyecto separado separar kunde projekt trennen projeto progetto separare musteri proje klien proyek プロジェクト 分ける 프로젝트 项目 分开 مشروع',
  '/billing': 'pagar pago factura facturas dinero cobro cobrado precio tarjeta payer paiement facture argent prix debite bezahlen zahlen rechnung rechnungen geld abgebucht preis kosten kreditkarte pagamento fatura dinheiro preco cobranca cartao fattura fatture soldi prezzo pagare addebito odeme odemek ucret bayar tagihan uang harga biaya 支払 請求 料金 お金 결제 청구 요금 付款 支付 账单 发票 价格 扣款 费用 دفع فاتورة فواتير مال سعر رصيد',
  '/billing?view=documents': 'factura facturas facture factures rechnung rechnungen fattura fatture 請求書 領収書 청구서 영수증 发票 账单 فاتورة فواتير',
  '/billing?view=wallet': 'saldo recargar solde recharger guthaben aufladen recarregar ricaricare bakiye 残高 チャージ 잔액 충전 余额 充值 رصيد شحن',
  '/support': 'ayuda reembolso persona aide remboursement hilfe erstattung mensch ajuda reembolso pessoa aiuto rimborso yardim iade bantuan tolong 助けて 返金 問い合わせ 도움 환불 문의 帮助 退款 客服 مساعدة استرداد دعم',
  '/guide': 'aprender empezar apprendre commencer lernen anfangen anleitung aprender comecar imparare iniziare ogren baslamak belajar mulai panduan 使い方 学ぶ 사용법 배우 教程 怎么用 دليل تعلم',
  '/notifications': 'notificacion notificaciones avisos silenciar benachrichtigung benachrichtigungen notificacao notificacoes notifiche bildirim bildirimler notifikasi pemberitahuan 通知 알림 提醒 إشعار إشعارات تنبيه',
  '/logs': 'historial registro historique journal verlauf protokoll historico cronologia gecmis riwayat 履歴 ログ 기록 日志 记录 历史 سجل',
  '/schedules': 'cada programado diario chaque quotidien taglich jeden stunde zeitplan agendar diariamente giornaliero programmato hergun zamanla setiap jadwal 毎日 毎朝 予約 매일 매주 예약 每天 每周 定时 يوميا جدولة',
  '/scripts': 'guion skript スクリプト 스크립트 脚本 سكربت',
  '/referrals': 'invitar inviter einladen convidar invitare davet undang 招待 초대 邀请 دعوة',
};

/** Words that only hold a sentence together there. */
export const FILLER_ABROAD = new Set(
  ('el la los las un una unos de del y en con por para mi mis su es son que como donde cuando cuanto quiero puedo quisiera necesito hacer este esta ' +
    'le les une des du et dans sur pour mon ma mes ton je tu il elle est sont que qui ou comment pourquoi quand veux peux voudrais faire cette avec pas ne ce ' +
    'der die das den dem ein eine einen einem und mit fur auf im ist sind ich du mein meine meinen meinem wie wo wann warum kann mochte will wurde nicht von zu zum zur bitte machen ' +
    'os um uma do da dos das no na nos nas com meu minha meus minhas eu quero posso preciso onde quando fazer ' +
    'lo gli uno di che il nel nella mio mia miei mie io voglio come dove perche vorrei fare per ' +
    'bir ve ile icin benim nasil nerede neden istiyorum ne bu su mi mu yapmak ' +
    'saya aku yang di ke dari dan untuk dengan bagaimana cara mana kenapa ingin mau ini itu ' +
    'في من على إلى الى عن هذا هذه كيف أين متى لماذا أريد يمكنني أنا و').normalize('NFKD').replace(/\p{M}+/gu, '').split(' '),
);
/** Of those, the ones an English sentence uses too: they are left out only beside one that English does not have. */
export const ENGLISH_TOO = new Set(['die', 'will', 'come', 'comment', 'no', 'do', 'du', 'un', 'per', 'on', 'den', 'son', 'ton', 'est', 'mana', 'cara', 'dos', 'das', 'pas', 'fare', 'ma', 'mi', 'mu', 'il', 'es', 'su', 'di', 'os', 'la']);

/** The words of an address in other languages, or none. */
export const abroad = (to: string | undefined): string => (to && Object.hasOwn(PLACES, to) ? PLACES[to]! : '');
