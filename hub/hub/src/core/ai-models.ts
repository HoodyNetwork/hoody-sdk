// ai-models.ts: Hoody AI's model catalogue (GET /ai/models): a public read, the list a model picker that needs no
// computer offers (the answer is handed over raw; the reader parses it).
import { defineRoute } from './routes';

export const aiModelsRoute = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/ai/models', scope: 'base' });
