// Every provider of the computer's own list beside Hoody AI, Claude, Google and OpenAI (those have their tiles): from the page's
// catalogue bundle, no second read. The number is the agent's, never a fixed one.
import { providerList, type ProviderList } from '@kit/pickers/providerFind';
import { evidenceOfAi, type AiModel } from '../parts/model';

const TILES = ['anthropic', 'google', 'openai'];

/** null while the list has not been read, or could not be. */
export const otherProviders = (m: Pick<AiModel, 'target' | 'bundle'>): ProviderList | null => providerList(evidenceOfAi(m), TILES);
