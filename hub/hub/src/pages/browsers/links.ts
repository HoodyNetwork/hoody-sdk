// What other pages take from this one.
export { useWorkers } from './agent/workers';
export const browserLink =(id: string) => '/browsers?sel=' + encodeURIComponent(id);
/** The browsers of one computer, by its id. */
export const browsersOn = (computer: string) => '/browsers?computer=' + encodeURIComponent(computer);
/** The signs of a browser in the head of its Board tile, loaded with the first such tile. */
export const loadTileSigns = () => import('./TileSigns');
