// Cross-page tests use the same fixture server, create route and request log as Support.
export { default as supportFixtures, requestLog, T_OPEN } from './fixtures';
export { routes as supportRoutes } from './routes';
export const loadSupportView = () => import('./view');
