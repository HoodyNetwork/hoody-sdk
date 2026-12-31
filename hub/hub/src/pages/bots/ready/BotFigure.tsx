// The official Bot with the thing of a ready-made job (kit/BotWith.tsx): large in the head of New Bot and on its shelf, small beside a
// name; a job without a thing of its own shows the plain Bot.
import { BotWith } from '@kit/BotWith';
import { isBotThing } from '@kit/botThings';

export function BotFigure({ slug, size = 32, air = false }: { slug: string; size?: 32 | 64 | 96; air?: boolean }) {
  return <BotWith thing={isBotThing(slug) ? slug : undefined} size={size} air={air} job={slug} />;
}
