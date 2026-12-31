// Tests only: the apps page's manifest with the Apps section as its view, the way Programs mounts it (header and
// the current computer), so the section's tests run through the real router, core and fixtures of 'apps'. The window that
// opens an app is the Hub's own Run a program, mounted beside the section as Programs mounts it (`launch=1`, `launchq=`).
import { type PageManifest, useSearchParam, useStrings } from '@kit';
import { useCore } from '@core';
import { useState } from 'react';
import { LAUNCH_PARAM, LAUNCH_Q } from '../links.pure';
import page from '../page';
import strings from '../strings.en.json';
import { AppsSection } from './AppsSection';
import { RunWindow } from './run/RunWindow';
import type { RunWay } from './run/run.pure';

function Launcher() {
  const { target } = useCore();
  const [launch, setLaunch] = useSearchParam(LAUNCH_PARAM);
  const [asked, setAsked] = useSearchParam(LAUNCH_Q);
  const [, setSel] = useSearchParam('appsel');
  const [way, setWay] = useState<RunWay>('app');
  const [gh, setGh] = useState<string>();
  const [words, setWords] = useState(asked === undefined ? '' : String(asked));
  return (
    <RunWindow
      isOpen={launch === '1'}
      onClose={() => { setLaunch(undefined, { replace: true }); setAsked(undefined, { replace: true }); }}
      way={way} onWay={setWay} gh={gh} onGh={(key) => setGh(key)} words={words} onWords={setWords} target={target}
      onApp={(key) => setSel(key)}
      command={{ draw: () => null, foot: {}, go: () => undefined }}
      image={{ draw: () => null, foot: {}, go: () => undefined, terminal: false }}
    />
  );
}

function Harness() {
  const t = useStrings(strings);
  return <><AppsSection header={{ title: t('title') }} /><Launcher /></>;
}

export const harness: PageManifest = { ...page, layout: 'list-detail', load: () => Promise.resolve({ default: Harness }) };
