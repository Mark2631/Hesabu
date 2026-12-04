import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, CircleHelp, LifeBuoy, LoaderCircle, MessageSquare, Send, X } from 'lucide-react';
import { getMySupportTickets, getPlatformFaqs, submitSupportTicket, type PlatformFaq, type PlatformTicket } from './lib/supabase';
import './support-center.css';

export default function SupportCenter({ userId, businessId, name, email, onClose, onNotify }: {
  userId: string; businessId: string; name: string; email: string;
  onClose: () => void; onNotify: (title: string, detail?: string) => void;
}) {
  const [faqs, setFaqs] = useState<PlatformFaq[]>([]);
  const [tickets, setTickets] = useState<PlatformTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('inquiry');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [faqRows, ticketRows] = await Promise.all([getPlatformFaqs(), getMySupportTickets(userId)]);
      setFaqs(faqRows.filter(item => item.published));
      setTickets(ticketRows);
    } catch { setError('Help content could not be loaded. You can still send a support request.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [userId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true); setError('');
    try {
      await submitSupportTicket({ business_id: businessId, requester_user_id: userId, requester_name: name || 'Hesabu customer', requester_email: email, category, subject: subject.trim(), message: message.trim() });
      setSubject(''); setMessage('');
      await load();
      onNotify('Request received', 'Your message is now in the Hesabu support queue.');
    } catch { setError('Your request could not be sent. Check your connection and try again.'); }
    finally { setSaving(false); }
  };

  return <div className="hesabu-support-overlay" role="dialog" aria-modal="true" aria-label="Hesabu help and support">
    <section className="hesabu-support-panel">
      <header><div><button onClick={onClose} aria-label="Back to business workspace"><ArrowLeft size={17}/></button><span><strong>Hesabu Help Centre</strong><small>Answers and direct support</small></span></div><button onClick={onClose} aria-label="Close help centre"><X size={18}/></button></header>
      <div className="hesabu-support-body">
        <div className="hesabu-support-intro"><span><LifeBuoy size={20}/></span><div><h2>How can we help?</h2><p>Search the common questions or send our team a message. Your request stays linked to your business.</p></div></div>
        {error && <div className="hesabu-support-error" role="alert">{error}</div>}
        <section className="hesabu-support-section"><div className="hesabu-support-section-title"><BookOpen size={16}/><h3>Common questions</h3></div>
          {loading ? <p className="hesabu-support-muted"><LoaderCircle size={15}/> Loading help articles…</p> : faqs.length ? faqs.map(faq => <article className="hesabu-support-faq" key={faq.id}><button onClick={() => setExpanded(expanded === faq.id ? null : faq.id)}><span>{faq.question}</span><span>{expanded === faq.id ? '−' : '+'}</span></button>{expanded === faq.id && <p>{faq.answer}</p>}</article>) : <p className="hesabu-support-muted">Help articles will appear here as the Hesabu team publishes them.</p>}
        </section>
        <form className="hesabu-support-form" onSubmit={submit}>
          <div className="hesabu-support-section-title"><MessageSquare size={16}/><h3>Send a request</h3></div>
          <label>What do you need help with?<select value={category} onChange={event => setCategory(event.target.value)}><option value="inquiry">General inquiry</option><option value="complaint">Complaint</option><option value="technical">Technical problem</option><option value="billing">Subscription or payment</option><option value="feature_request">Suggest an improvement</option><option value="other">Other</option></select></label>
          <label>Subject<input value={subject} onChange={event => setSubject(event.target.value)} minLength={3} maxLength={180} required placeholder="Briefly describe the issue"/></label>
          <label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} minLength={10} maxLength={8000} required placeholder="Tell us what happened and what you need…"/></label>
          <button className="hesabu-support-submit" disabled={saving}>{saving ? <LoaderCircle size={16}/> : <Send size={16}/>} Send to Hesabu</button>
        </form>
        <section className="hesabu-support-section"><div className="hesabu-support-section-title"><CircleHelp size={16}/><h3>Your requests</h3></div>
          {tickets.length ? tickets.map(ticket => <article className="hesabu-support-request" key={ticket.id}><div><strong>{ticket.subject}</strong><small>{new Date(ticket.created_at).toLocaleDateString()} · {ticket.category.replaceAll('_',' ')}</small></div><span className={'support-status support-' + ticket.status}>{ticket.status.replaceAll('_',' ')}</span>{ticket.staff_response && <p>{ticket.staff_response}</p>}</article>) : <p className="hesabu-support-muted">You have not sent a request yet.</p>}
        </section>
      </div>
    </section>
  </div>;
}
