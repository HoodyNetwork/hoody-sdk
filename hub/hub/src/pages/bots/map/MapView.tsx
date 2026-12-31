// The Bot and its tasks as the kit's Diagram: a line from the Bot to each task it gave work to. One request is answered at a time, in the
// box of who asks: the one shown stays for as long as it waits (read.ts heldAsk), and a press on Answer goes to another.
import { Diagram, DiagramBox, PixelSign, ProviderMark, useStrings, type DiagramItem } from '@kit';
import { useState } from 'react';
import { BotMark } from '../parts/BotMark';
import reportStrings from '../parts/TaskReport.strings.en.json';
import { AnswerHere, type BotMapProps } from './host';
import { BOT_NODE, heldAsk, NOBODY, type MapTask } from './read';
import strings from './strings.en.json';
import { TaskCard } from './TaskHover';

export default function MapView(p: BotMapProps) {
  const t = useStrings(strings);
  const r = useStrings(reportStrings);
  const { bot, tasks } = p.map;
  const [was, setHeld] = useState(NOBODY);
  // Until the diagram has told that there is room for it, no request opens by itself: its box says that it waits, with Answer.
  const [opens, setOpens] = useState(false);
  const held = heldAsk(p.map, was, opens);
  if (held !== was) setHeld(held);

  const taskItem = (x: MapTask): DiagramItem => {
    const { wants, doing, said, steps, since, failed } = x.detail;
    const needs = x.group === 'needs';
    const { ask } = x;
    const answering = needs && held.at === x.id;
    const state = failed === 'report' ? r('report.failed') : failed ? t('failed') : x.state;
    const speaks = said !== '' || (!needs && !doing);
    // A resting task's time is the time of its last message, and stands there; a working one's report carries none.
    const saidAt = speaks && said && x.group === 'done' ? since : '';
    return {
      id: x.id, group: x.group, wide: answering, started: x.detail.started,
      box: (
        <DiagramBox
          group={failed ? 'failed' : x.group} sign={<PixelSign name="terminal" size={24} />}
          name={x.title} openLabel={t('openOf', { name: x.title })} href={`#${p.hrefOf(x)}`} onOpen={() => p.onTask(x.id)}
          state={state} at={saidAt ? '' : since} card={answering ? null : () => <TaskCard x={{ ...x, state }} />}
          answer={answering ? <AnswerHere held={held} p={p} /> : null}
          wants={wants} doing={doing} steps={steps && { ...steps, label: t('step', steps) }}
          ask={needs ? { label: t('answer'), more: x.moreAsks > 0 ? t('more', { count: x.moreAsks }) : '', onPress: () => (ask ? setHeld({ at: x.id, ask: ask.id }) : p.onTask(x.id)) } : null}
          message={speaks ? {
            sign: <ProviderMark id={x.by === 'Claude Code' ? 'claude' : x.by ? 'antigravity' : 'hoody-ai'} name={x.by || 'Hoody'} />,
            label: t('last'), words: said, none: t('nothingSaid'), at: saidAt,
          } : null}
          reply={!needs && p.onMessage ? { label: t('write'), onPress: () => p.onMessage?.(x.id) } : null}
        />
      ),
    };
  };

  const answersBot = bot.asks && held.at === BOT_NODE;
  return (
    <Diagram
      label={t('label', { bot: bot.name })}
      root={{
        id: BOT_NODE, group: bot.group, wide: answersBot,
        box: (
          <DiagramBox
            root group={bot.group} sign={<BotMark name={bot.name} size="header" live={bot.group === 'works'} />}
            name={bot.name} openLabel={t('openOf', { name: bot.name })} onOpen={p.onBot} state={bot.state}
            answer={answersBot ? <AnswerHere held={held} p={p} /> : null}
            wants={bot.wants} ask={bot.asks ? { label: t('answer'), onPress: () => setHeld({ at: BOT_NODE, ask: '' }) } : null}
            message={{ sign: <BotMark name={bot.name} size="reply" />, label: t('last'), words: bot.line, none: t('nothingSaid'), at: bot.at }}
          />
        ),
      }}
      items={tasks.map(taskItem)}
      empty={{ title: t('empty'), body: t('emptyBody', { bot: bot.name }), action: { label: t('writeBot', { bot: bot.name }), onPress: p.onBot } }}
      finished={p.finished}
      onForm={setOpens}
    />
  );
}
