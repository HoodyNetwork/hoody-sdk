// An agent: a helper with a tool in its hand, painted in the material of the Bot beside it (kit/BotWith.tsx) but with a prompt for a face and
// in the blue the Hub uses for a chat; the "b" and the yellow stay the Bot's. One picture for light and dark, loaded only here.
import { hostEnv } from '@core';
import agent from '@kit/botart/agent.webp';
import s from './start.module.css';

export function AgentFigure() {
  if (!hostEnv().browserPage) return null;
  return <img className={s.agent} src={agent} width={64} height={64} alt="" />;
}
