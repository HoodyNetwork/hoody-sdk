// Billing > Documents: one document (?docsel=<id>), read by id. It shows the document as issued, never the current billing details: the
// number, kind, status and dates, the buyer as frozen on the document (or why there is none: issued without details, a
// credential that may not read them, an older document), the seller, the lines, the totals and how it was settled, credits,
// and the documents it is linked to (the one it replaced, the one that replaced it, the original of a credit), each opening
// in this drawer. Download saves the PDF; a replaced document's PDF answers with its successor, which the drawer then opens.
// Request replacement (an eligible invoice issued without details, once details are saved) asks first, in a dialog that
// shows what changes and what does not.
import { Band, Button, ConfirmDialog, Drawer, Facts, HeldBand, LinkButton, Stack, SubSection, useStrings, type Fact } from '@kit';
import { isOpenInvoice, payOf } from './way';
import { useReview } from '../parts/useReview';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import strings from '../strings.en.json';
import { dayOf, docDate, kindWord, statusWord } from './columns';
import { countryLabel } from './ProfileDrawer';
import { kitSpeaks, savePdf, useDocDetail, useReissue } from './data';
import { DocumentPaper } from './DocumentPaper';
import { type Address, type DocDetail, type Profile, type ProfileView, type Seller, type SettlePart, canDownload, displayNumber, docState, docTotal, settleView } from './logic';
import paper from './paper.module.css';
import words from './paper.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

const SETTLE_KEY = { wallet: 'doc.settle.wallet', card: 'doc.settle.card', crypto: 'doc.settle.crypto', credit: 'doc.settle.credit', refund: 'doc.settle.refund' } as const;

const addressText = (a: { line1: string; line2: string | null; city: string; region: string | null; postalCode: string | null; countryCode: string }): string =>
  [a.line1, a.line2, [a.postalCode, a.city].filter(Boolean).join(' '), a.region, countryLabel(a.countryCode)].filter(Boolean).join(', ');

const profileAddress = (p: Profile): string =>
  addressText({ line1: p.address_line1, line2: p.address_line2, city: p.city, region: p.region, postalCode: p.postal_code, countryCode: p.country_code });

/** The buyer facts of a set of billing details (the frozen ones on a document, or the ones saved now). The name is first,
 *  as on the printed document; a `wide` fact would stand after the short ones. */
export function buyerFacts(t: T, p: Profile): Fact[] {
  return [
    { label: t(p.buyer_type === 'company' ? 'doc.f.legal_name' : 'doc.f.full_name'), value: p.legal_name },
    ...(p.attention ? [{ label: t('doc.f.attention'), value: p.attention }] : []),
    { label: t('doc.f.address'), value: profileAddress(p), wide: true },
    ...(p.tax_id ? [{ label: t('doc.f.tax_id'), value: p.tax_id, mono: true }] : []),
    ...(p.invoice_email ? [{ label: t('doc.f.invoice_email'), value: p.invoice_email }] : []),
  ];
}

/** The buyer facts beyond the name and address (a replacement's preview names those two in one line). */
function buyerExtras(t: T, p: Profile): Fact[] {
  const shown = new Set([t('doc.f.legal_name'), t('doc.f.full_name'), t('doc.f.address')]);
  return buyerFacts(t, p).filter((f) => !shown.has(f.label));
}

export interface DocumentDrawerProps {
  id: string;
  /** The billing details now (a replacement shows them as the proposed buyer); null: none saved or not readable. */
  profile: ProfileView | null;
  onOpenDoc: (id: string) => void;
  onClose: () => void;
  /** Why nothing may be changed now (a suspended account); none: open. */
  off?: string;
}

export function DocumentDrawer({ id, profile, onOpenDoc, onClose, off }: DocumentDrawerProps) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const detail = useDocDetail(id);
  const reissue = useReissue();
  // Replace asks about the revision and details it opened on (a snapshot): it sends that revision, and closes if they move.
  const [pdf, setPdf] = useState<{ busy: boolean; code?: string | null; error?: unknown } | null>(null);
  const [refused, setRefused] = useState<{ code?: string; error: unknown } | null>(null);
  const sending = useRef(false);
  const d = detail.data;
  const heldHere = reissue.held.find((h) => (h.identity as { id?: unknown } | null)?.id === id);
  const reissueOff = off ?? (heldHere ? t('doc.reissue.held') : !profile ? t('doc.reissue.noRead') : !profile.profile ? t('doc.reissue.needDetails') : undefined);
  const [asking, setAsking] = useReview<{ version: number; profile: Profile }>('replace-invoice', () =>
    d?.reissueEligible && !reissueOff && profile?.profile && !detail.isError
      ? { version: profile.version, profile: profile.profile } : null);
  useEffect(() => {
    if (!asking || sending.current) return;
    if (!profile || profile.version !== asking.version || JSON.stringify(profile.profile) !== JSON.stringify(asking.profile)) {
      setAsking(null);
      setRefused({ code: 'BILLING_PROFILE_CHANGED', error: undefined });
    }
  }, [asking, profile, setAsking]);

  const download = async (doc: DocDetail) => {
    setPdf({ busy: true });
    const r = await savePdf(doc);
    if (r.ok) return setPdf(null);
    // A replaced document answers with its successor: read the document again (it now names it) and say so.
    if (r.code === 'INVOICE_SUPERSEDED') void detail.refetch();
    setPdf({ busy: false, code: r.code, error: r.error });
  };

  const confirmReissue = async (doc: DocDetail, seen: { version: number }) => {
    sending.current = true;
    setRefused(null);
    const r = await reissue.run({ id: doc.id, version: seen.version });
    sending.current = false;
    if (r.outcome === 'done' && r.data) return onOpenDoc(r.data.invoiceId);
    setAsking(null);
    if (r.outcome === 'pending' || r.cancelled) return;
    if (r.code === 'INVOICE_SUPERSEDED') void detail.refetch();
    setRefused({ ...(r.code !== undefined ? { code: r.code } : {}), error: r.error ?? r });
  };

  const payHref = d && !off ? payOf(d) : null;
  const save = (doc: DocDetail, variant: 'primary' | 'secondary') => (
    <Button variant={variant} icon="download" chip={false} busy={pdf?.busy} onPress={() => void download(doc)}>{t('doc.download')}</Button>
  );

  return (
    <Drawer
      sign="list"
      resizeKey="billing-docs-document"
      overlayId="billing-docs-document"
      size="md"
      place="middle"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      className={paper.window}
      title={d ? t('doc.drawer.title', { kind: kindWord(t, d.kind), number: displayNumber(d.number) }) : t('doc.drawer.loading')}
      // A credit's status is that it was issued: said once. An open invoice says that it is not paid; the API's due date is
      // always the day of issue, so no day to pay by is named.
      subtitle={!d ? undefined : isOpenInvoice(d) ? w('open', { date: dayOf(t, d.issueDate) }) : d.status === 'issued' ? w('issued', { date: dayOf(t, d.issueDate) }) : t('doc.drawer.sub', { status: statusWord(t, d.status), date: dayOf(t, d.issueDate) })}
      busy={reissue.running}
      cancel={t('action.close')}
      primary={
        d && payHref ? <LinkButton variant="primary" href={payHref}>{w('pay')}</LinkButton> : d && canDownload(d) ? save(d, 'primary') : undefined
      }
      secondary={
        d ? (
          <>
            {d.reissueEligible ? (
              <Button variant="secondary" isDisabled={reissueOff !== undefined} disabledReason={reissueOff} onPress={() => { setRefused(null); if (profile?.profile) setAsking({ version: profile.version, profile: profile.profile }); }}>
                {t('doc.reissue.action')}
              </Button>
            ) : null}
            {/* The browser prints the sheet alone (paper.module.css). */}
            <Button variant="secondary" chip={false} onPress={() => window.print()}>{w('print')}</Button>
            {payHref && canDownload(d) ? save(d, 'secondary') : null}
          </>
        ) : undefined
      }
    >
      {detail.isPending ? (
        <SubSection title={t('doc.drawer.facts')} state={{ kind: 'loading', rows: 6 }} />
      ) : detail.isError || !d ? (
        <SubSection title={t('doc.drawer.facts')} state={{ kind: 'failed', error: detail.error, onRetry: () => void detail.refetch(), busy: detail.isFetching }} />
      ) : (
        <DocBody
          t={t}
          d={d}
          pdf={pdf}
          refused={refused}
          onOpenDoc={onOpenDoc}
          // A replacement of this invoice whose answer was lost: said here, with Check again, not only behind the drawer.
          held={heldHere ? <HeldBand attempt={heldHere.hold} text={t('doc.held.reissue')} readOnly={heldHere.by === 'other'} onCheck={() => reissue.check(heldHere)} onDismiss={() => reissue.stop(heldHere)} overlayId="billing-docs-held-reissue-doc" /> : null}
        />
      )}
      {d && asking ? (
        <ConfirmDialog
          sign="list"
          overlayId="billing-docs-reissue"
          isOpen
          onOpenChange={(o) => (o ? undefined : setAsking(null))}
          title={t('doc.reissue.title', { number: displayNumber(d.number) })}
          body={t('doc.reissue.body')}
          confirmLabel={t('doc.reissue.confirm')}
          busy={reissue.running}
          confirmDisabled={reissueOff !== undefined}
          confirmDisabledReason={reissueOff}
          onConfirm={() => void confirmReissue(d, asking)}
        >
          <Facts
            label={t('doc.reissue.compare')}
            items={[
              { label: t('doc.reissue.source'), value: displayNumber(d.number), mono: true },
              { label: t('doc.reissue.amount'), value: t('doc.reissue.amountSame', { amount: docTotal(d.amount, d.currency) }) },
              { label: t('doc.reissue.buyerNow'), value: d.buyerState === 'missing' ? t('doc.buyer.missingShort') : t('doc.buyer.redactedShort'), wide: true },
              // The buyer the replacement will carry, in full: a change to the attention, tax ID or invoice email shows too.
              { label: t('doc.reissue.buyerNext'), value: `${asking.profile.legal_name}, ${profileAddress(asking.profile)}`, wide: true },
              ...buyerExtras(t, asking.profile),
            ]}
          />
        </ConfirmDialog>
      ) : null}
    </Drawer>
  );
}

/** The seller as frozen on the document, as its PDF prints it: name, registration, address, tax number, email, its
 *  parent company; its tax statement stands under the total (DocumentPaper). The PDF prints no role label, so neither does the drawer (roleLabel is still
 *  read from the record, unused here). */
function sellerFacts(t: T, s: Seller): Fact[] {
  const hq = s.headquarters;
  return [
    { label: t('doc.seller.name'), value: s.legalName },
    ...(s.registration ? [{ label: t('doc.seller.registration'), value: s.jurisdiction ? `${s.registration} (${s.jurisdiction})` : s.registration }] : []),
    ...(s.address ? [{ label: t('doc.f.address'), value: addressText(s.address as Address), wide: true }] : []),
    ...(s.taxNumber ? [{ label: s.taxLabel ?? t('doc.seller.tax'), value: s.taxNumber, mono: true }] : []),
    ...(s.billingEmail ? [{ label: t('doc.seller.email'), value: s.billingEmail }] : []),
    ...(hq
      ? [{
        label: t('doc.seller.hq'),
        value: [`${[hq.legalName, hq.jurisdiction].filter(Boolean).join(', ')}${hq.registration ? ` (${hq.registration})` : ''}`, hq.address ? addressText(hq.address) : null].filter(Boolean).join(', '),
        wide: true,
      }]
      : []),
  ];
}

const FROM_KEY = { wallet: 'doc.settle.from.wallet', promo: 'doc.settle.from.promo', reward: 'doc.settle.from.reward', rewardDebt: 'doc.settle.to.rewardDebt' } as const satisfies Record<SettlePart, string>;
const BACK_KEY = { wallet: 'doc.settle.to.wallet', promo: 'doc.settle.to.promo', reward: 'doc.settle.to.reward', rewardDebt: 'doc.settle.to.rewardDebt' } as const satisfies Record<SettlePart, string>;

/** How the document was settled (logic.ts settleView): a sale's amount paid is its total, with the balances it came from;
 *  a credit is no payment: the day it was credited and what went back where. */
function settlementFacts(t: T, d: DocDetail): Fact[] {
  const v = settleView(d);
  const s = d.settlement;
  if (!v || !s) return [];
  if (v.credit) {
    return [
      ...(v.at ? [{ label: t('doc.settle.creditedOn'), value: docDate(v.at) }] : []),
      ...v.parts.map((p) => ({ label: t(BACK_KEY[p.part]), value: docTotal(p.amount, d.currency) })),
      ...(v.refunded !== null ? [{ label: t('doc.settle.refunded'), value: docTotal(v.refunded, d.currency) }] : []),
    ];
  }
  return [
    { label: t('doc.settle.method'), value: t(SETTLE_KEY[s.method]) },
    ...(v.amountPaid !== null ? [{ label: t('doc.settle.paid'), value: docTotal(v.amountPaid, d.currency) }] : []),
    ...(v.at ? [{ label: t('doc.settle.at'), value: docDate(v.at) }] : []),
    ...v.parts.map((p) => ({ label: t(FROM_KEY[p.part]), value: docTotal(p.amount, d.currency) })),
    ...(s.fundedBy ? [{ label: t('doc.settle.fundedBy'), value: displayNumber(s.fundedBy.receiptNumber), mono: true }] : []),
  ];
}

function DocBody({ t, d, pdf, refused, onOpenDoc, held }: { t: T; d: DocDetail; pdf: { busy: boolean; code?: string | null; error?: unknown } | null; refused: { code?: string; error: unknown } | null; onOpenDoc: (id: string) => void; held?: ReactNode }) {
  const state = docState(d);
  const noBuyer = state === 'redacted' ? t('doc.buyer.redacted')
    : d.buyerState === 'missing' ? t(d.reissueEligible ? 'doc.buyer.missingReissue' : 'doc.buyer.missing')
      : d.buyerState === 'legacy_unknown' ? t('doc.buyer.legacy') : null;
  return (
    <Stack gap={4}>
      {held}
      {state === 'replaced' && d.replacedBy ? (
        <Band tone="warn" /* noDetails: a fact of the document, no request */ actions={<Button size="sm" variant="secondary" onPress={() => onOpenDoc(d.replacedBy!.id)}>{t('doc.openSuccessor')}</Button>}>
          {t('doc.state.replaced', { number: displayNumber(d.replacedBy.number) })}
        </Band>
      ) : state === 'superseded' && d.supersededBy ? (
        <Band tone="warn" /* noDetails: a fact of the document, no request */ actions={<Button size="sm" variant="secondary" onPress={() => onOpenDoc(d.supersededBy!)}>{t('doc.openKeeper')}</Button>}>
          {t('doc.state.superseded')}
        </Band>
      ) : state === 'void' ? (
        <Band tone="neutral" /* noDetails: a fact of the document, no request */>{t('doc.state.void')}</Band>
      ) : null}
      {pdf && !pdf.busy && pdf.code !== undefined ? (
        <Band tone="warn" /* noDetails: a body that is not a PDF is no failed request; every other failure passes its error */ error={pdf.code === 'NOT_A_PDF' ? undefined : pdf.error}>
          {/* The page words billing-document answers and a denial; every other code the kit words (hand-off, token, rate limit) with its own link. */}
          {pdf.code === 'INSUFFICIENT_PERMISSIONS' || pdf.code === 'FORBIDDEN'
            ? t('doc.pdf.denied')
            : kitSpeaks(pdf.code ?? undefined)
              ? undefined
              : t(pdf.code === 'INVOICE_SUPERSEDED' ? 'doc.pdf.superseded' : pdf.code === 'DOCUMENT_RENDER_UNAVAILABLE' ? 'doc.pdf.unavailable' : 'doc.pdf.failed')}
        </Band>
      ) : null}
      {refused ? (
        <Band tone="warn" /* noDetails: details that moved while asking are no failed request; a refusal passes its error */ error={refused.error}>
          {/* Billing-document codes in the page's words; the kit words the rest (hand-off, token, rate limit) with its own link. */}
          {kitSpeaks(refused.code)
            ? undefined
            : t(
                refused.code === 'BILLING_PROFILE_CHANGED' ? 'doc.reissue.changed'
                  : refused.code === 'BILLING_PROFILE_REQUIRED' ? 'doc.reissue.needDetails'
                    : refused.code === 'INVOICE_DETAILS_UNCHANGED' ? 'doc.reissue.unchanged'
                      : refused.code === 'INVOICE_SUPERSEDED' ? 'doc.reissue.superseded'
                        : refused.code === 'INVOICE_REISSUE_REVIEW_REQUIRED' ? 'doc.reissue.review'
                          : 'doc.reissue.failed',
              )}
        </Band>
      ) : null}
      <DocumentPaper d={d} seller={d.seller ? sellerFacts(t, d.seller) : []} buyer={d.buyer ? buyerFacts(t, d.buyer) : []} noBuyer={noBuyer} payment={settlementFacts(t, d)} onOpenDoc={onOpenDoc} />
    </Stack>
  );
}
