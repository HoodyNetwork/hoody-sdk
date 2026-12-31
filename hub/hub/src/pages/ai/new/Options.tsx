// New chat's Options: Folder, Approvals and Automatic review, each row saying what its choice really does, in a panel the
// composer's Options chip opens. A change applies at once (approvals are remembered by the page); nothing
// here sends. And "Work in a folder": the folder picker, then the folder's page.
import type { Target } from '@core';
import { Band, Button, Dialog, Drawer, SegmentedControl, SettingGroup, SettingRow, SettingSwitch, Why, useStrings } from '@kit';
import { useState } from 'react';
import { ReviewModel, type PickRefusal } from '../agents/ReviewModel';
import fileStrings from '../agents/FileSettings.strings.en.json';
import { pageFaq } from '../faq';
import aiStrings from '../strings.en.json';
import { folderLink } from '../links';
import type { FoldersRead } from './data';
import approvalModes from '@kit/agent/ApprovalMode.strings.en.json';
import { FolderField } from './FolderField';
import { nameOfSpec } from '../logic';
import { folderChoices, folderOk, type Approvals, type ApprovalsStart, type Choices } from './logic';
import strings from './NewChat.strings.en.json';

export interface OptionsDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  computer: string;
  /** The computer the choices are for: the folder field is that computer's (a typed path and its pending choice are never
   *  re-chosen on another computer, whose home folder may read it otherwise). */
  computerId: string;
  choices: Pick<Choices, 'folder' | 'approvals' | 'autoReview' | 'reviewer'>;
  /** No approvals choice is in force yet (the saved one still opens, or does not open on this browser, and none was picked
   *  here): why, in words. The Approvals control shows no segment, so pressing Default is a pick (shown as chosen, it could not be
   *  pressed), and its line says that why, never what a start would do. '': one is in force. */
  approvalsUnset?: string;
  /** What a chat started now does about approvals (logic approvalsStart): the Approvals row says that, never more. */
  approvalsStart: ApprovalsStart;
  /** The name of the first choice: what Default means on this computer, in the words of the button in the box. */
  approvalsDefault: string;
  folders: FoldersRead;
  onFolder: (path: string | null) => void;
  onApprovals: (a: Approvals) => void;
  /** Automatic review on or off for this start (absent: the row is not offered). */
  onAutoReview?: (on: boolean) => void;
  /** The model that reviews ('': the agent picks one), offered while the review is on; `target` and `realm`: whose models can. */
  onReviewer?: (spec: string) => void;
  target?: Target | null;
  realm?: string;
}

export function OptionsDrawer(p: OptionsDrawerProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(useStrings(aiStrings));
  const tm = useStrings(approvalModes);
  const tf = useStrings(fileStrings);
  const [listOpen, setListOpen] = useState(false);
  const [notTaken, setNotTaken] = useState<{ model: string; why: PickRefusal } | null>(null);
  // Both are of this opening and this computer.
  const at = `${p.computerId}|${p.isOpen}`;
  const [was, setWas] = useState(at);
  if (was !== at) { setWas(at); setListOpen(false); setNotTaken(null); }
  const { computer, choices } = p;
  // The row says what this start does: under Default that is the chat's Allow everything when the start switches it on (the name
  // the chat's own approvals chip shows), and asking only when the chat will ask.
  const approvalsLine = p.approvalsUnset ? p.approvalsUnset : p.approvalsStart === 'strict' ? t('approvals.strictShort')
    : p.approvalsStart === 'everything' ? t('approvals.defaultOn', { mode: tm('am.state.everything') })
      : p.approvalsStart === 'asks' ? t('approvals.defaultLine') : t('approvals.defaultUnknown', { computer });
  return (
    <Drawer
      sign="shield"
      resizeKey="ai-new-chat-options"
      overlayId="ai.new.options"
      isOpen={p.isOpen}
      onOpenChange={p.onOpenChange}
      title={t('options.title')}
      subtitle={t('model.optionsSubtitle', { computer })}
      size="md"
      height="fit"
      primary={<Button variant="primary" onPress={() => p.onOpenChange(false)}>{t('options.done')}</Button>}
      cancel={false}
    >
      <SettingGroup variant="field" label={t('options.group')}>
        <SettingRow label={t('folder.legend')} help={t('folder.fixed')}>
          <FolderField key={p.computerId} computer={computer} folders={p.folders} value={choices.folder} onChange={p.onFolder} bare />
        </SettingRow>
        <SettingRow label={t('approvals.legend')} help={approvalsLine}>
          {(ids) => (
            <>
              <SegmentedControl<Approvals>
                label={t('approvals.legend')}
                // A value naming no item selects none (kit SegmentedControl): every segment can be pressed, Default too.
                value={p.approvalsUnset ? ('unset' as Approvals) : choices.approvals}
                onChange={p.onApprovals}
                items={[{ id: 'default', label: p.approvalsDefault }, { id: 'strict', label: t('approvals.strict') }]}
                {...(ids.helpId ? { 'aria-describedby': ids.helpId } : {})}
              />
              <Why question={t('approvals.why.q')} faq={{ item: byId.strictApprovals, label: t('approvals.why.more') }}>
                {t('approvals.why.a')}
              </Why>
            </>
          )}
        </SettingRow>
        {p.onAutoReview && (
          <SettingSwitch
            label={t('autoReview.legend')}
            help={choices.autoReview ? t('autoReview.on') : t('autoReview.off')}
            isSelected={choices.autoReview === true}
            onChange={p.onAutoReview}
          />
        )}
        {p.onReviewer && choices.autoReview === true && (
          <SettingRow label={t('autoReview.model')} help={t('autoReview.model.help')}>
            <ReviewModel
              key={p.computerId} member="reviewer_model" label={t('autoReview.model')} warns value={choices.reviewer ?? ''} target={p.target ?? null} realm={p.realm ?? null}
              isOpen={listOpen} onOpenChange={setListOpen} isDisabled={false}
              onPick={(_, spec) => { setListOpen(false); setNotTaken(null); p.onReviewer?.(spec); }}
              onRefused={(_, model, why) => { setListOpen(false); setNotTaken({ model, why }); }}
            />
          </SettingRow>
        )}
        {notTaken && choices.autoReview === true && <Band tone="warn" size="table" /* noDetails: a choice made here, nothing was sent */>{notTaken.why === 'unread' ? tf('review.pick.unread') : tf('review.pick.cannot', { model: nameOfSpec(notTaken.model) })}</Band>}
      </SettingGroup>
    </Drawer>
  );
}

export interface FolderDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  computer: string;
  /** The computer's handle; '' while unknown (no link is made). */
  handle: string;
  realm: string;
  realmName: string;
  folders: FoldersRead;
  onOpen: (href: string) => void;
}

/** "Work in a folder": pick a folder, then open its page (a folder page link, or nothing when the folder cannot be one). */
export function FolderDialog(p: FolderDialogProps) {
  const t = useStrings(strings);
  // '' = nothing picked yet; null = a typed path that is not valid. A pick belongs to the computer and realm it was made on: a
  // switch while the dialog is open starts it over (a path of one computer never opens on another).
  const at = `${p.handle}\n${p.realm}`;
  const [pick, setPick] = useState<{ at: string; path: string | null }>({ at, path: '' });
  // Every switch clears the pick (switching back never brings it back).
  if (pick.at !== at) setPick({ at, path: '' });
  const path = pick.at === at ? pick.path : '';
  const setPath = (x: string | null) => setPick({ at, path: x });
  const href = path && folderOk(path) && p.handle ? folderLink({ computer: p.handle, realm: p.realm, path }) : '';
  // "No folders yet" only on a read that answered with none.
  const none = p.folders.state === 'ok' && folderChoices(p.folders.folders).length === 0;
  return (
    <Dialog
      sign="folder"
      why={t('sug.folderLine')}
      overlayId="ai.new.folder"
      isOpen={p.isOpen}
      onOpenChange={(o) => {
        if (!o) setPath('');
        p.onOpenChange(o);
      }}
      title={t('pickFolder.title')}
      body={t('pickFolder.subtitle', { computer: p.computer, realm: p.realmName })}
      size="lg"
      primaryLabel={t('pickFolder.open')}
      primaryDisabled={!href}
      onPrimary={() => {
        if (href) p.onOpen(href);
      }}
      cancelLabel={t('pickFolder.cancel')}
      initialFocus="field"
    >
      <FolderField key={at} computer={p.computer} folders={p.folders} value={path} onChange={setPath} noHome {...(none ? { description: t('pickFolder.none') } : {})} />
    </Dialog>
  );
}
