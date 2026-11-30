import { useState, type FormEvent } from 'react';
import { CheckCircle2, MessageSquareText, Send } from 'lucide-react';
import { submitBusinessFeedback } from './lib/supabase';

const categories = [
  { value: 'something_broke', label: 'Something is not working' },
  { value: 'hard_to_use', label: 'Something is confusing' },
  { value: 'missing_feature', label: 'I need a feature' },
  { value: 'other', label: 'Other feedback' },
] as const;

export default function PilotFeedback({ businessId }: { businessId: string }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<(typeof categories)[number]['value']>('hard_to_use');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || message.trim().length < 8) return;
    setBusy(true);
    setError('');
    try {
      await submitBusinessFeedback({ businessId, category, message });
      setSent(true);
      setMessage('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Feedback could not be sent. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="pilot-feedback">
    <button type="button" className="pilot-feedback-toggle" onClick={() => setOpen(value => !value)} aria-expanded={open}>
      <span className="pilot-feedback-icon"><MessageSquareText size={17} /></span>
      <span><strong>Help us improve Hesabu</strong><small>Tell us what worked, what was confusing or what is missing.</small></span>
      <span className="pilot-feedback-action">{open ? 'Close' : 'Give feedback'}</span>
    </button>
    {open && <div className="pilot-feedback-body">
      {sent ? <div className="pilot-feedback-success"><CheckCircle2 size={17} /><span><strong>Feedback received</strong><small>It has been saved for the Hesabu team to review.</small></span><button type="button" onClick={() => { setSent(false); setOpen(false); }}>Done</button></div> :
        <form onSubmit={submit}>
          <label><span>What should we look at?</span><select value={category} onChange={event => setCategory(event.target.value as typeof category)}>{categories.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label><span>Tell us a little more</span><textarea value={message} onChange={event => setMessage(event.target.value)} minLength={8} maxLength={1200} rows={3} placeholder="What were you trying to do? What happened instead?" required /></label>
          {error && <p className="pilot-feedback-error" role="alert">{error}</p>}
          <div><small>{message.trim().length}/1,200</small><button type="submit" disabled={busy || message.trim().length < 8}>{busy ? 'Sending…' : <><Send size={14} /> Send feedback</>}</button></div>
        </form>}
    </div>}
  </section>;
}
