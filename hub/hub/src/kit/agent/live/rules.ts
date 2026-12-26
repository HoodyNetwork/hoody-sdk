// The free rules: which activity the facts on the page already say, without asking anybody. Pure.
//
// A rule reads what kind of tool runs, what the task's title is about, and the kinds of files, and gives an activity that is TRUE
// on those facts. `sure: false` says the words are true but say little ("Running a command", "Changing the files"), or that no
// words fit at all: only then may the decision model be asked (engine.ts).
import type { ActivityId, Family } from './activities';

// ---- tools ----

const AGENT_TOOLS: readonly (readonly [Family, string])[] = [
  ['read', 'read_file read_minified_file grep glob glob_files list_dir list_files lsp_query query_diff'],
  ['write', 'write_file write_minified_file edit_file edit_minified_file multi_edit delete_file'],
  ['run', 'bash bash_job bash_job_wait hoody_exec_run hoody_exec_scripts'],
  ['web', 'web_fetch web_search'],
  ['image', 'generate_image'],
  ['workflow', 'run_workflow tool_orchestrator'],
  ['helper', 'spawn_agent task_output list_tasks'],
  ['todo', 'todo_write todo_read create_todo list_todos read_todo update_todo claim_todo finish_todo append_todo_note delete_todo triage_todos'],
  ['ask', 'ask_question_to_user'],
  ['message', 'hoody_notify'],
  ['logs', 'query_logs read_log_entry log_stats list_log_sources hoody_exec_logs'],
];
// The word tables are made at first use: a page that shows no live status makes none.
let families: Map<string, Family> | null = null;
const familyTable = (): Map<string, Family> => (families ??= new Map(AGENT_TOOLS.flatMap(([family, names]) => names.split(' ').map((n): [string, Family] => [n, family]))));

/** What a tool does, by its name: the agent's own tools by the list, another tool (an MCP server's) only by a plain word in its
 *  name. `other`: this Hub cannot tell. */
export function familyOf(tool: string): Family {
  const name = tool.toLowerCase();
  const known = familyTable().get(name);
  if (known) return known;
  if (name.startsWith('memory_')) return 'memory';
  if (name.startsWith('hoody_')) return 'machine';
  if (/browser|playwright|puppeteer|chrome|navigate|web_?page/.test(name)) return 'browser';
  if (/screenshot|desktop|mouse|keyboard|computer_use|display/.test(name)) return 'screen';
  if (/image|picture|draw/.test(name)) return 'image';
  if (/(^|_)(send|post|reply)_?(message|mail|email|sms)/.test(name)) return 'message';
  if (/web_?search|search_?web|(^|_)fetch(_|$)/.test(name)) return 'web';
  return 'other';
}

// ---- the title ----

/** What a task is about, read from its title. */
export type Kind =
  | 'translate' | 'logo' | 'fix' | 'test' | 'picture' | 'video' | 'sound' | 'slides' | 'email' | 'docs' | 'prices' | 'travel' | 'chart' | 'database'
  | 'data' | 'backup' | 'publish' | 'update' | 'setup' | 'clean' | 'schedule' | 'speed' | 'security' | 'review' | 'game' | 'app' | 'web' | 'script' | 'code'
  | 'research' | 'report' | 'text' | 'plan';

/** The words that name a kind, in the order they decide: the more telling kind first. A few words of the Hub's other languages
 *  stand beside the English ones; a title in words not listed has no kind, which is a doubt and not an error. */
const KIND_WORDS: readonly (readonly [Kind, string])[] = [
  ['translate', 'translate translation translating traduire traduction traducir traducción traduzir tradução tradurre traduzione übersetzen übersetzung çeviri çevir terjemahkan terjemahan ترجمة ترجم'],
  ['logo', 'logo logos logotype logotipo favicon wordmark شعار'],
  ['fix', 'fix fixes fixing bug bugs broken repair crash crashes debug error errors fehler beheben corriger corregir correggere corrigir düzelt perbaiki إصلاح'],
  ['test', 'test tests testing e2e qa'],
  ['picture', 'picture pictures image images photo photos illustration illustrations banner poster icon icons bild bilder imagen imágenes imagem immagine görsel gambar صورة'],
  ['video', 'video videos clip animation film'],
  ['sound', 'audio sound music podcast song voiceover'],
  ['slides', 'slides slide presentation deck powerpoint pptx präsentation présentation presentación apresentação presentazione sunum presentasi'],
  ['email', 'email emails mail newsletter e-mail correo'],
  ['docs', 'docs documentation readme manual guide dokumentation documentación documentação documentazione'],
  ['prices', 'price prices pricing cheapest deal deals preise prix precios preços prezzi fiyat harga'],
  ['travel', 'trip travel hotel hotels flight flights itinerary restaurant restaurants reise voyage viaje viagem viaggio seyahat'],
  ['chart', 'chart charts graph graphs plot dashboard diagramm graphique gráfico grafico grafik'],
  ['database', 'database sql postgres mysql sqlite migration datenbank'],
  ['data', 'data spreadsheet csv excel table numbers statistics daten données datos dados dati veri'],
  ['backup', 'backup backups snapshot snapshots'],
  ['publish', 'deploy deployment publish release launch veröffentlichen publier publicar pubblicare'],
  ['update', 'upgrade updates upgrades dependencies'],
  ['setup', 'install setup configure configuration installation einrichten installer instalar configurar installare configurare kur'],
  ['clean', 'cleanup clean tidy organize organise aufräumen'],
  ['schedule', 'schedule cron reminder calendar'],
  ['speed', 'speed performance faster slow benchmark'],
  ['security', 'security vulnerability vulnerabilities audit'],
  ['review', 'review reviewing'],
  ['game', 'game games spiel jeu juego jogo gioco oyun permainan لعبة'],
  ['app', 'app application apps aplicación aplicativo applicazione anwendung uygulama aplikasi تطبيق'],
  ['web', 'website websites site web page pages homepage landing webseite webseiten seite sitio página páginas sito pagina siteyi sitesi situs halaman موقع صفحة'],
  ['script', 'script scripts automation automate bot'],
  ['code', 'code feature refactor api function component endpoint library backend frontend'],
  ['research', 'research compare comparison find investigate recherche investigación pesquisa ricerca araştırma riset بحث'],
  ['report', 'report reports summary summarize summarise analysis bericht rapport informe relatório rapporto rapor laporan تقرير ملخص'],
  ['text', 'write text article blog post copy story letter essay schreiben écrire escribir escrever scrivere yaz tulis artikel اكتب مقال'],
  ['plan', 'plan planning roadmap strategy planung'],
];
/** Languages written without spaces: looked for inside the title. */
const KIND_PARTS: readonly (readonly [Kind, readonly string[]])[] = [
  ['translate', ['翻訳', '翻译', '번역']], ['logo', ['ロゴ', '标志', '徽标', '로고']], ['fix', ['修正', '直して', '修复', '수정', '고쳐', '버그', 'バグ']], ['test', ['テスト', '测试', '테스트']],
  ['picture', ['画像', '图片', '이미지', '写真']], ['prices', ['価格', '价格', '가격']], ['game', ['ゲーム', '游戏', '게임']], ['app', ['アプリ', '应用', '앱']],
  ['web', ['サイト', 'ページ', '网站', '网页', '웹사이트', '사이트', '페이지']], ['research', ['調査', '调研', '研究', '조사']], ['report', ['レポート', '报告', '보고서', '要約', '总结']], ['text', ['文章', '記事', '글 쓰기']],
];
let kinds: Map<string, Kind> | null = null;
const kindTable = (): Map<string, Kind> => (kinds ??= new Map(KIND_WORDS.flatMap(([k, words]) => words.split(' ').map((w): [string, Kind] => [w, k]))));

/** Every kind a title names, the more telling first; empty when it names none this Hub knows. */
export function kindsOf(title: string): Kind[] {
  const lower = title.toLowerCase().normalize('NFC');
  const found = new Set<Kind>();
  for (const w of lower.match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? []) {
    for (const part of [w, ...w.split('-')]) {
      const k = kindTable().get(part);
      if (k) found.add(k);
    }
  }
  for (const [k, parts] of KIND_PARTS) if (parts.some((p) => lower.includes(p))) found.add(k);
  return KIND_WORDS.map(([k]) => k).filter((k) => found.has(k));
}

/** The kind a title is about, for "tasks like this": its first; null when it names none (such a task is like no other). */
export const kindOf = (title: string): Kind | null => kindsOf(title)[0] ?? null;

// ---- kinds of files ----

/** The endings this Hub names. Another ending is no kind: it is neither used nor sent. */
export const FILE_KINDS = ['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs', '.java', '.c', '.cpp', '.cs', '.rb', '.php', '.swift', '.kt', '.sh', '.sql', '.html', '.css', '.scss', '.vue', '.svelte',
  '.md', '.txt', '.docx', '.pdf', '.csv', '.xlsx', '.json', '.yaml', '.yml', '.toml', '.xml', '.svg', '.png', '.jpg', '.webp', '.gif', '.mp4', '.mp3', '.wav', '.pptx', '.zip', '.ipynb'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
/** A file's kind from its name or address; null for none this Hub names. Only the kind leaves this function. */
export function fileKindOf(name: string): FileKind | null {
  const m = /\.[a-z0-9]{1,8}$/i.exec(name.trim());
  const ext = m?.[0].toLowerCase();
  return (FILE_KINDS as readonly string[]).includes(ext ?? '') ? (ext as FileKind) : null;
}

const BY_FILE: readonly (readonly [string, ActivityId])[] = [
  ['.svg .png .jpg .webp .gif', 'making_picture'], ['.mp4', 'working_on_video'], ['.mp3 .wav', 'working_on_sound'], ['.pptx', 'making_slides'],
  ['.csv .xlsx', 'filling_table'], ['.md .txt .docx .pdf', 'writing_text'], ['.html', 'building_page'], ['.sh', 'writing_script'],
  ['.ts .tsx .js .jsx .py .go .rs .java .c .cpp .cs .rb .php .swift .kt .sql .vue .svelte .ipynb', 'writing_code'],
];
const byFile = (files: readonly FileKind[]): ActivityId | null => (files.length === 0 ? null : BY_FILE.find(([kinds]) => files.every((f) => kinds.split(' ').includes(f)))?.[1] ?? null);

// ---- a command ----

/** What a command does, for a host that holds it (the AI chat). It is read here, on this page, for the choice of words only: a
 *  command is never sent and never kept. null: it does not say. */
export function commandActivity(command: string): ActivityId | null {
  const c = command.toLowerCase();
  if (/\b(vitest|jest|pytest|playwright test|go test|cargo test|phpunit|rspec)\b|\b(npm|pnpm|yarn|bun)( run)? test\b/.test(c)) return 'running_tests';
  if (/\b(npm|pnpm|yarn|bun) (i|install|add|ci)\b|\b(pip3?|apt|apt-get|brew|gem|cargo) install\b/.test(c)) return 'installing';
  if (/\bapt(-get)? (update|upgrade)\b|\b(npm|pnpm|bun) update\b/.test(c)) return 'updating_software';
  if (/\b(npm|pnpm|yarn|bun)( run)? build\b|\b(make|cargo build|go build|vite build|tsc)\b/.test(c)) return 'building_app';
  if (/\b(npm|pnpm|yarn|bun)( run)? (dev|start|serve)\b|\bhttp\.server\b/.test(c)) return 'starting_server';
  if (/^\s*(wget|curl .*(-o|-O|--output)|git clone)\b/.test(c)) return 'downloading';
  if (/^\s*(tar|zip|gzip)\b/.test(c)) return 'packing_files';
  if (/^\s*(convert|magick|ffmpeg|pandoc)\b/.test(c)) return 'converting_files';
  if (/^\s*(mv|cp|rsync)\b/.test(c)) return 'moving_files';
  if (/^\s*(rm|rmdir)\b/.test(c)) return 'removing_files';
  if (/^\s*(ls|find|tree|rg|grep)\b/.test(c)) return 'searching_files';
  if (/^\s*(cat|head|tail|less)\b/.test(c)) return 'reading_files';
  if (/^\s*(psql|mysql|sqlite3)\b/.test(c)) return 'working_on_database';
  if (/^\s*(python3?|node|bun|deno|ruby|bash|sh) \S+\.\w+/.test(c)) return 'running_script';
  return null;
}

// ---- the rule ----

export interface Facts {
  /** What the task is about (kindsOf), the more telling first. */
  kinds: readonly Kind[];
  step: 'model' | 'tool' | 'gate' | 'idle' | null;
  /** The tool that runs; '' when the agent named none, or when none runs. */
  tool: string;
  /** How long this step has run (ms). */
  stepMs: number;
  /** The kinds of files it works on, when the host knows them. */
  files: readonly FileKind[];
  /** What the running command does (commandActivity), when the host holds the command. */
  command: ActivityId | null;
  /** How often something was written in this task, as far as this page saw. */
  writes: number;
}
export interface Rule {
  /** An activity that is true on the facts; null: no words fit, the host's plain ones stay. */
  id: ActivityId | null;
  /** The words say what the facts say, and enough of it: nobody is asked. */
  sure: boolean;
}
const sure = (id: ActivityId | null): Rule => ({ id, sure: true });
const doubt = (id: ActivityId | null): Rule => ({ id, sure: false });

const READ_BY: Partial<Record<Kind, ActivityId>> = {
  web: 'reading_site_files', code: 'reading_code', app: 'reading_code', game: 'reading_code', script: 'reading_code', test: 'reading_code', review: 'reviewing_code', fix: 'finding_cause',
  docs: 'reading_docs', text: 'reading_text', translate: 'reading_text', data: 'reading_data', chart: 'reading_data', database: 'reading_data',
};
const WRITE_BY: Partial<Record<Kind, ActivityId>> = {
  translate: 'translating_text', logo: 'sketching_logo', fix: 'trying_fix', test: 'writing_tests', slides: 'making_slides', email: 'writing_email', docs: 'writing_docs', chart: 'drawing_chart',
  database: 'working_on_database', video: 'working_on_video', sound: 'working_on_sound', game: 'building_game', app: 'building_app', web: 'building_website', script: 'writing_script', code: 'writing_code',
  report: 'writing_report', research: 'writing_report', text: 'writing_text', plan: 'writing_notes', picture: 'making_picture', prices: 'writing_report', travel: 'writing_notes',
};
const SEARCH_BY: Partial<Record<Kind, ActivityId>> = { prices: 'comparing_prices', travel: 'finding_places' };
/** Kinds that are told by writing together are one subject, not two ("Build an app for my website" is a doubt, "Report on data" is not). */
const SOFT: readonly Kind[] = ['data', 'review', 'plan', 'speed', 'security', 'update', 'setup', 'clean'];
/** A command waited on longer than this is a wait, whatever it is. */
export const LONG_COMMAND_MS = 90_000;

/** The activity the facts say. */
export function ruleOf(f: Facts): Rule {
  // The host says what it waits on in its own words, and an idle task does nothing.
  if (f.step === null || f.step === 'gate' || f.step === 'idle') return sure(null);
  if (f.step === 'model') return sure(f.kinds[0] === 'plan' ? 'planning' : 'thinking');
  const kind = f.kinds[0];
  const tool = f.tool.toLowerCase();
  switch (familyOf(tool)) {
    case 'read':
      if (/grep|glob|lsp/.test(tool)) return sure('searching_files');
      return sure((kind && READ_BY[kind]) ?? 'reading_files');
    case 'write': {
      if (tool === 'delete_file') return sure('removing_files');
      const file = byFile(f.files);
      const strong = f.kinds.filter((k) => !SOFT.includes(k));
      const byKind = kind && WRITE_BY[kind];
      // Two subjects in one title ("a logo for the website"): the kind of file decides where it can, else it is a doubt.
      // A fix or a translation is one whatever it is of.
      if (f.kinds.includes('fix')) return sure('trying_fix');
      if (kind === 'translate') return sure('translating_text');
      if (strong.length > 1) return file === 'making_picture' && f.kinds.includes('logo') ? sure('sketching_logo') : doubt(file ?? 'changing_files');
      if (byKind === 'sketching_logo') return sure(f.writes >= 4 ? 'refining_logo' : 'sketching_logo');
      if (byKind) return sure(byKind);
      return file ? sure(file) : doubt('changing_files');
    }
    case 'run':
      if (f.command) return sure(f.command);
      if (f.stepMs >= LONG_COMMAND_MS || tool === 'bash_job_wait') return sure('waiting_command');
      if (kind === 'test') return sure('running_tests');
      if (kind === 'backup') return sure('making_backup');
      return doubt('running_command');
    case 'web':
      if (/search/.test(tool)) return sure((kind && SEARCH_BY[kind]) ?? 'searching_web');
      return sure('reading_web_page');
    case 'browser':
      if (/resize|emulate|viewport|device/.test(tool)) return sure('checking_phone');
      if (/fill|type|select/.test(tool)) return sure('filling_form');
      if (/navigate|open|goto/.test(tool)) return sure('opening_page');
      return sure('checking_page');
    case 'screen': return sure('working_on_screen');
    case 'image': return sure(kind === 'logo' ? (f.writes >= 4 ? 'refining_logo' : 'sketching_logo') : 'making_picture');
    case 'workflow': return sure('running_steps');
    case 'helper': return sure(tool === 'spawn_agent' ? 'asking_helper' : 'waiting_helper');
    case 'todo': return sure('updating_todo');
    case 'ask': return sure('waiting_you');
    case 'message': return sure('sending_message');
    case 'memory': return sure(/save|edit|lessons/.test(tool) ? 'saving_notes' : 'looking_at_notes');
    case 'logs': return sure('reading_logs');
    case 'machine':
      if (/snapshot/.test(tool)) return sure('making_backup');
      if (/cron|schedule/.test(tool)) return sure('setting_schedule');
      if (/create/.test(tool)) return sure('setting_up');
      if (/settings|permissions_set/.test(tool)) return sure('changing_settings');
      if (/daemon_control/.test(tool)) return sure('starting_server');
      return sure('checking_computer');
    default: return doubt(null);
  }
}
