// The star button beside the Guide's while somebody waits for the free server (Computers, Servers, Get started): the button of the Free
// card in Plans without its line of words, gone for good once it was followed. On the web only: a terminal keeps its short row.
import { hostEnv } from '@core';
import { lazyPanel } from '@kit';
import { loadStar } from '../home/links';
import s from './arrival.module.css';

const StarWait = lazyPanel(loadStar, 'StarWait', { failed: 'nothing', ahead: false, fallback: null });

export function StarBeside() {
  return hostEnv().browserPage === true ? <span className={s.star}><StarWait bare /></span> : null;
}
