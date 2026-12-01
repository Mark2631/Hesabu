import { useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardPaste, LoaderCircle, MessageSquareText } from 'lucide-react';
import { parsePaymentMessage, postCloudUnmatchedReceipt, type ParsedPaymentMessage } from './lib/supabase';

export default function PaymentMessageReader({ businessId, onRecorded }: { businessId: string; onRecorded: () => void }) {
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<ParsedPaymentMessage | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recorded, setRecorded] = useState(false);

  const read = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || message.trim().length < 8) return;
    setBusy(true); setError(''); setResult(null); setRecorded(false);
    try {
      const parsed = await parsePaymentMessage({ businessId, message: message.trim() });
      setResult(parsed.extraction); setDuplicate(parsed.duplicate);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The message could not be read.');
    } finally { setBusy(false); }
  };

  const record = async () => {
    if (!result || !result.amount || !result.reference || duplicate || result.transactionType !== 'incoming') return;
    setBusy(true); setError('');
    try {
      await postCloudUnmatchedReceipt(businessId, {
        reference: result.reference, payer: result.payer, phone: result.phone,
        amount: result.amount, rail: 'Manual M-Pesa receipt',
      });
      setRecorded(true); onRecorded();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The receipt could not be recorded.');
    } finally { setBusy(false); }
  };

  return <section className="photo-inbox payment-message-reader" aria-labelledby="payment-message-title">
    <div className="photo-inbox-heading">
      <div className="photo-inbox-icon"><MessageSquareText size={18} /></div>
      <div><h2 id="payment-message-title">Read a payment message</h2><p>Paste an M-Pesa or bank notification. Hesabu extracts the details for checking before adding it to your receipt register.</p></div>
    </div>
    <form className="photo-inbox-form" onSubmit={read}>
      <label className="payment-message-label"><span>Payment notification</span>
        <textarea value={message} onChange={event => setMessage(event.target.value)} rows={4} maxLength={5000} placeholder="Paste the full payment confirmation message here…" />
      </label>
      {error && <p className="photo-inbox-error" role="alert">{error}</p>}
      <div className="photo-inbox-actions">
        <span><ClipboardPaste size={14} /> Message stays within your business workspace</span>
        <button type="submit" disabled={busy || message.trim().length < 8}>{busy ? <><LoaderCircle size={15} className="is-spinning" /> Reading…</> : 'Read message'}</button>
      </div>
    </form>
    {result && <div className="photo-inbox-extraction payment-message-result">
      <strong>Check the extracted details</strong>
      {duplicate && <p className="photo-inbox-error">Possible duplicate: this reference already exists in your receipts or payments.</p>}
      <div className="payment-message-fields">
        <span><small>Amount</small><b>{result.amount === null ? 'Not found' : 'KSh ' + result.amount.toLocaleString('en-KE')}</b></span>
        <span><small>Reference</small><b>{result.reference || 'Not found'}</b></span>
        <span><small>Sender</small><b>{result.payer || 'Not found'}</b></span>
        <span><small>Phone</small><b>{result.phone || 'Not found'}</b></span>
        <span><small>Type</small><b>{result.transactionType}</b></span>
        <span><small>Confidence</small><b>{result.confidence}</b></span>
      </div>
      {result.uncertainties.length > 0 && <small>Check: {result.uncertainties.join('; ')}</small>}
      {recorded ? <p><CheckCircle2 size={15} /> Receipt recorded. Match it to the relevant invoice in Payments.</p>
        : <button type="button" onClick={() => void record()} disabled={busy || duplicate || !result.amount || !result.reference || result.transactionType !== 'incoming'}>{busy ? 'Saving…' : 'Confirm and add to receipts'}</button>}
      <small>Nothing is posted as a sale or payment. After confirmation, the receipt can be matched to an existing invoice.</small>
    </div>}
  </section>;
}
