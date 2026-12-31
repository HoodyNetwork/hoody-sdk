// The sample Hub only (never in a real build): what stands in a program's frame where no computer answers, so a picture of the panel shows
// a page and a prompt instead of an empty frame.
import s from './Sample.module.css';

export function SamplePage() {
  return (
    <div className={s.page} translate="no">
      <nav><b>relay</b><span>Guide</span><span>Commands</span><span>API</span></nav>
      <main>
        <h1>Work offline</h1>
        <p>relay keeps the last answer of every address for seven days. When the network is gone, it shows that answer and says how old it is.</p>
        <pre>{'relay get /status\n# Offline: showing the answer of 2 hours ago'}</pre>
        <h2>Never go online</h2>
        <p>Add --offline to use only the answers on this computer.</p>
        <pre>relay get /status --offline</pre>
      </main>
    </div>
  );
}
export function SampleTerminal({ computer, folder, n = 1 }: { computer: string; folder: string; n?: number }) {
  const prompt = `ada@${computer}:${folder}$ `;
  const text = n === 1 ? `${prompt}relay get /status --offline\n{"ok": true, "version": "1.4.0"}\n${prompt}`
    : n === 2 ? `${prompt}npm run dev\n\n  relay docs  ready in 412 ms\n  Local:   http://localhost:4000/\n\n09:12:04  page reload  guide/offline.md\n`
      : prompt;
  return <pre className={s.term} translate="no">{text}<i /></pre>;
}
export function SampleDesktop({ computer }: { computer: string }) {
  return (
    <div className={s.desktop} translate="no">
      <section><header><i /><i /><i /><b>relay, Work offline</b></header><div><SamplePage /></div></section>
      <section><header><i /><i /><i /><b>{computer}: Terminal</b></header><div><SampleTerminal computer={computer} folder="~/projects/relay-cli" /></div></section>
      <footer><b>Files</b><b>Browser</b><b>Terminal</b><span>09:12</span></footer>
    </div>
  );
}
