import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft, Building2, Check, ChevronRight, CircleHelp, ClipboardList, CreditCard,
  Headset, LifeBuoy, LoaderCircle, Megaphone, MessageSquare, Plus, RefreshCw,
  Save, Search, ShieldCheck, Users, X,
} from 'lucide-react';
import {
  createPlatformMarketer, deletePlatformFaq, getPlatformBusinesses, getPlatformDashboard, getPlatformFaqs,
  getPlatformMarketers, getPlatformTickets, getSubscriptionPlans, updatePlatformMarketer,
  updatePlatformTicket, savePlatformFaq, saveBusinessSubscription,
  type PlatformBusiness, type PlatformFaq, type PlatformMarketer, type PlatformTicket,
  type SubscriptionPlan,
} from './lib/supabase';
import './platform-operations.css';

type Tab = 'overview' | 'businesses' | 'support' | 'marketers' | 'faqs' | 'plans';
type Metrics = { businesses: number; active_subscriptions: number; pending_subscriptions: number; open_tickets: number; active_marketers: number };

const emptyMetrics: Metrics = { businesses: 0, active_subscriptions: 0, pending_subscriptions: 0, open_tickets: 0, active_marketers: 0 };
const tabs: Array<{ id: Tab; label: string; icon: typeof Building2 }> = [
  { id: 'overview', label: 'Overview', icon: Building2 },
  { id: 'businesses', label: 'Businesses', icon: Users },
  { id: 'support', label: 'Support desk', icon: Headset },
  { id: 'marketers', label: 'Marketers', icon: Megaphone },
  { id: 'faqs', label: 'Help centre', icon: CircleHelp },
  { id: 'plans', label: 'Subscriptions', icon: CreditCard },
];

export default function PlatformOperations({ userName, onClose }: {
  userName: string; onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [metrics, setMetrics] = useState<Metrics>(emptyMetrics);
  const [businesses, setBusinesses] = useState<PlatformBusiness[]>([]);
  const [tickets, setTickets] = useState<PlatformTicket[]>([]);
  const [marketers, setMarketers] = useState<PlatformMarketer[]>([]);
  const [faqs, setFaqs] = useState<PlatformFaq[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [search, setSearch] = useState('');
  const [ticketResponses, setTicketResponses] = useState<Record<string, string>>({});
  const [subscriptionDrafts, setSubscriptionDrafts] = useState<Record<string, { plan_code: string; status: string; payment_reference: string }>>({});
  const [marketerForm, setMarketerForm] = useState({ full_name: '', email: '', phone: '', county: '', referral_code: '', commission_rate: '0', notes: '' });
  const [faqForm, setFaqForm] = useState<{ id?: string; category: string; question: string; answer: string; published: boolean }>({ category: 'Getting started', question: '', answer: '', published: true });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [summary, businessRows, ticketRows, marketerRows, faqRows, planRows] = await Promise.all([
        getPlatformDashboard(), getPlatformBusinesses(), getPlatformTickets(),
        getPlatformMarketers(), getPlatformFaqs(), getSubscriptionPlans(),
      ]);
      setMetrics({ ...emptyMetrics, ...summary });
      setBusinesses(businessRows);
      setTickets(ticketRows);
      setMarketers(marketerRows);
      setFaqs(faqRows);
      setPlans(planRows);
      setSubscriptionDrafts(Object.fromEntries(businessRows.map(row => [row.business_id, {
        plan_code: row.plan_code || 'basic', status: row.subscription_status || 'pilot', payment_reference: row.payment_reference || '',
      }])));
    } catch {
      setError('The operations data could not be loaded. Check your connection and platform access, then retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filteredBusinesses = useMemo(() => businesses.filter(row =>
    [row.business_name, row.owner_name, row.owner_email, row.county, row.industry].join(' ').toLowerCase().includes(search.toLowerCase())
  ), [businesses, search]);
  const openTickets = tickets.filter(ticket => ['new', 'open', 'waiting_customer'].includes(ticket.status));

  const handleCreateMarketer = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createPlatformMarketer({
        full_name: marketerForm.full_name.trim(), email: marketerForm.email.trim().toLowerCase(),
        phone: marketerForm.phone.trim(), county: marketerForm.county.trim(),
        referral_code: marketerForm.referral_code.trim().toUpperCase(),
        commission_rate: Number(marketerForm.commission_rate || 0), notes: marketerForm.notes.trim(),
      });
      setMarketerForm({ full_name: '', email: '', phone: '', county: '', referral_code: '', commission_rate: '0', notes: '' });
      await load();
      setFeedback('Marketer added to the Hesabu team register.');
    } catch {
      setError('Could not add marketer. Check that the email and referral code are unique.');
    } finally { setSaving(false); }
  };

  const handleTicketSave = async (ticket: PlatformTicket) => {
    setSaving(true);
    try {
      await updatePlatformTicket(ticket.id, {
        status: ticket.status, priority: ticket.priority,
        staff_response: ticketResponses[ticket.id] ?? ticket.staff_response,
      });
      await load();
      setFeedback('Support request updated. The customer can see your reply in their Help Centre.');
    } catch { setError('Ticket update failed. Please retry.'); }
    finally { setSaving(false); }
  };

  const handleSubscriptionSave = async (business: PlatformBusiness) => {
    const draft = subscriptionDrafts[business.business_id] || { plan_code: 'basic', status: 'pending' };
    setSaving(true);
    try {
      await saveBusinessSubscription({
        business_id: business.business_id, plan_code: draft.plan_code, status: draft.status,
        current_period_start: draft.status === 'active' ? new Date().toISOString() : null,
        current_period_end: draft.status === 'active' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : null,
        payment_reference: draft.payment_reference.trim() || null,
      });
      await load();
      setFeedback(business.business_name + ' subscription updated to ' + draft.plan_code.toUpperCase() + '.');
    } catch { setError('Subscription could not be saved. Verify the plan and retry.'); }
    finally { setSaving(false); }
  };

  const handleFaqSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await savePlatformFaq({ ...faqForm, sort_order: faqForm.id ? (faqs.find(item => item.id === faqForm.id)?.sort_order ?? faqs.length) : faqs.length });
      setFaqForm({ category: 'Getting started', question: '', answer: '', published: true });
      await load();
      setFeedback(faqForm.id ? 'Help article updated.' : 'Help article saved.');
    } catch { setError('The help article could not be saved.'); }
    finally { setSaving(false); }
  };

  const handleFaqDelete = async (faq: PlatformFaq) => {
    if (!window.confirm('Delete this help article? Customers will no longer see it.')) return;
    setSaving(true);
    try {
      await deletePlatformFaq(faq.id);
      if (faqForm.id === faq.id) setFaqForm({ category: 'Getting started', question: '', answer: '', published: true });
      await load();
      setFeedback('Help article deleted.');
    } catch { setError('The help article could not be deleted.'); }
    finally { setSaving(false); }
  };

  const editFaq = (faq: PlatformFaq) => setFaqForm({
    id: faq.id, category: faq.category, question: faq.question, answer: faq.answer, published: faq.published,
  });

  const changeMarketerStatus = async (marketer: PlatformMarketer, status: string) => {
    setSaving(true);
    try { await updatePlatformMarketer(marketer.id, { status }); await load(); }
    catch { setError('Could not update marketer status.'); }
    finally { setSaving(false); }
  };

  return <div className="hesabu-ops">
    <aside className="hesabu-ops-sidebar">
      <div className="hesabu-ops-brand"><span className="hesabu-ops-mark">H</span><span><strong>Hesabu</strong><small>Operations</small></span></div>
      <div className="hesabu-ops-nav-label">PLATFORM</div>
      <nav>{tabs.map(item => <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}><item.icon size={18}/><span>{item.label}</span>{item.id === 'support' && openTickets.length > 0 && <i>{openTickets.length}</i>}</button>)}</nav>
      <div className="hesabu-ops-sidebar-bottom"><ShieldCheck size={17}/><span>Restricted platform access</span></div>
    </aside>
    <main className="hesabu-ops-main">
      <header className="hesabu-ops-header">
        <div><button className="hesabu-ops-back" onClick={onClose}><ArrowLeft size={16}/> Business workspace</button><h1>{tabs.find(item => item.id === tab)?.label}</h1><p>Manage the Hesabu platform, customers and support.</p></div>
        <div className="hesabu-ops-user"><span>{userName}</span><button onClick={() => void load()} aria-label="Refresh operations data"><RefreshCw size={17}/></button><button onClick={onClose} aria-label="Close operations portal"><X size={18}/></button></div>
      </header>
      {error && <div className="hesabu-ops-error" role="alert">{error}<button onClick={() => setError('')}><X size={14}/></button></div>}
      {feedback && <div className="hesabu-ops-success" role="status">{feedback}<button onClick={() => setFeedback('')}><X size={14}/></button></div>}
      {loading ? <div className="hesabu-ops-loading"><LoaderCircle className="spin" size={24}/> Loading platform data…</div> : <>
        {tab === 'overview' && <section className="hesabu-ops-content">
          <div className="hesabu-ops-welcome"><div><span>PLATFORM SNAPSHOT</span><h2>Keep the operation moving.</h2><p>Track new businesses, subscriptions and customer requests from one place.</p></div><button onClick={() => setTab('support')}>Open support desk <ChevronRight size={16}/></button></div>
          <div className="hesabu-ops-metrics">
            {([
              ['Businesses', metrics.businesses, Building2],
              ['Active plans', metrics.active_subscriptions, CreditCard],
              ['Awaiting activation', metrics.pending_subscriptions, ClipboardList],
              ['Open support', metrics.open_tickets, LifeBuoy],
              ['Active marketers', metrics.active_marketers, Megaphone],
            ] as Array<[string, number, typeof Building2]>).map(([label, value, Icon]) => <div className="hesabu-ops-metric" key={label}><span><Icon size={17}/>{label}</span><strong>{value.toLocaleString()}</strong></div>)}
          </div>
          <div className="hesabu-ops-grid">
            <section className="hesabu-ops-panel"><div className="hesabu-ops-panel-head"><h3>Latest businesses</h3><button onClick={() => setTab('businesses')}>View all <ChevronRight size={14}/></button></div>
              {businesses.slice(0,5).map(row => <div className="hesabu-ops-list-row" key={row.business_id}><span className="hesabu-ops-avatar">{row.business_name.slice(0,1).toUpperCase()}</span><span><strong>{row.business_name}</strong><small>{row.owner_name} · {row.county || 'Kenya'}</small></span><small>{row.plan_code ? row.plan_code.toUpperCase() : 'No plan'}</small></div>)}
              {!businesses.length && <p className="hesabu-ops-empty">No business accounts yet.</p>}
            </section>
            <section className="hesabu-ops-panel"><div className="hesabu-ops-panel-head"><h3>Support queue</h3><button onClick={() => setTab('support')}>View queue <ChevronRight size={14}/></button></div>
              {openTickets.slice(0,5).map(ticket => <div className="hesabu-ops-list-row" key={ticket.id}><span className="hesabu-ops-ticket-icon"><MessageSquare size={16}/></span><span><strong>{ticket.subject}</strong><small>{ticket.requester_name} · {ticket.category}</small></span><span className={'hesabu-ops-status status-' + ticket.status}>{ticket.status.replaceAll('_',' ')}</span></div>)}
              {!openTickets.length && <p className="hesabu-ops-empty">No open support requests.</p>}
            </section>
          </div>
        </section>}
        {tab === 'businesses' && <section className="hesabu-ops-content">
          <div className="hesabu-ops-toolbar"><div><h2>Business accounts</h2><p>Manage onboarding and activate a subscription after payment confirmation.</p></div><label><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search businesses"/></label></div>
          <div className="hesabu-ops-table-wrap"><table><thead><tr><th>Business</th><th>Owner</th><th>Plan</th><th>Subscription</th><th>Action</th></tr></thead><tbody>
            {filteredBusinesses.map(row => { const draft = subscriptionDrafts[row.business_id] || { plan_code: 'basic', status: 'pilot', payment_reference: '' }; return <tr key={row.business_id}>
              <td><strong>{row.business_name}</strong><small>{row.industry || 'General'} · {row.county || 'Kenya'}</small></td>
              <td>{row.owner_name}<small>{row.owner_email}</small></td>
              <td><select value={draft.plan_code} onChange={event => setSubscriptionDrafts(old => ({ ...old, [row.business_id]: { ...draft, plan_code: event.target.value } }))}>{plans.map(plan => <option key={plan.code} value={plan.code}>{plan.name} · KSh {plan.monthly_price_kes}</option>)}</select></td>
              <td><select value={draft.status} onChange={event => setSubscriptionDrafts(old => ({ ...old, [row.business_id]: { ...draft, status: event.target.value } }))}>{['pending','pilot','trialing','active','past_due','cancelled','expired'].map(status => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select><input aria-label="Payment reference" value={draft.payment_reference} onChange={event => setSubscriptionDrafts(old => ({ ...old, [row.business_id]: { ...draft, payment_reference: event.target.value } }))} placeholder="M-Pesa ref (optional)" style={{display:'block',marginTop:6,width:150}} /></td>
              <td><button className="hesabu-ops-primary small" disabled={saving} onClick={() => void handleSubscriptionSave(row)}>Save</button></td>
            </tr>; })}
            {!filteredBusinesses.length && <tr><td colSpan={5}>No matching businesses.</td></tr>}
          </tbody></table></div>
        </section>}
        {tab === 'support' && <section className="hesabu-ops-content">
          <div className="hesabu-ops-toolbar"><div><h2>Customer support</h2><p>Review complaints, questions and technical issues. Keep every request traceable.</p></div><span className="hesabu-ops-count">{openTickets.length} open</span></div>
          <div className="hesabu-ops-ticket-list">{tickets.map(ticket => <article className="hesabu-ops-ticket" key={ticket.id}>
            <div className="hesabu-ops-ticket-top"><div><span className="hesabu-ops-ticket-category">{ticket.category.replaceAll('_',' ')}</span><h3>{ticket.subject}</h3><p>{ticket.requester_name} · {ticket.requester_email} · {new Date(ticket.created_at).toLocaleString()}</p></div><span className={'hesabu-ops-status status-' + ticket.status}>{ticket.status.replaceAll('_',' ')}</span></div>
            <p className="hesabu-ops-ticket-message">{ticket.message}</p>
            <div className="hesabu-ops-ticket-controls"><label>Status<select value={ticket.status} onChange={event => setTickets(rows => rows.map(row => row.id === ticket.id ? { ...row, status: event.target.value } : row))}>{['new','open','waiting_customer','resolved','closed'].map(status => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select></label><label>Priority<select value={ticket.priority} onChange={event => setTickets(rows => rows.map(row => row.id === ticket.id ? { ...row, priority: event.target.value } : row))}>{['low','normal','high','urgent'].map(status => <option key={status} value={status}>{status}</option>)}</select></label></div>
            <textarea value={ticketResponses[ticket.id] ?? ticket.staff_response ?? ''} onChange={event => setTicketResponses(old => ({ ...old, [ticket.id]: event.target.value }))} placeholder="Reply shown in the customer's Help Centre. No email notification is sent yet."/>
            <button className="hesabu-ops-primary" disabled={saving} onClick={() => void handleTicketSave(ticket)}><Save size={15}/> Save ticket</button>
          </article>)}
          {!tickets.length && <p className="hesabu-ops-empty">No support requests have been received yet.</p>}</div>
        </section>}
        {tab === 'marketers' && <section className="hesabu-ops-content">
          <div className="hesabu-ops-toolbar"><div><h2>Marketer onboarding</h2><p>Register field marketers, assign referral codes and manage commission agreements.</p></div></div>
          <form className="hesabu-ops-form" onSubmit={handleCreateMarketer}>
            <h3><Plus size={17}/> Add a marketer</h3>
            <p className="hesabu-ops-note">This is the staff-managed marketer register. Marketer sign-in accounts and automatic referral attribution are not enabled yet.</p>
            <div className="hesabu-ops-form-grid">
              <label>Full name<input required value={marketerForm.full_name} onChange={event => setMarketerForm(old => ({ ...old, full_name: event.target.value }))} placeholder="Marketer name"/></label>
              <label>Email<input type="email" required value={marketerForm.email} onChange={event => setMarketerForm(old => ({ ...old, email: event.target.value }))} placeholder="name@example.com"/></label>
              <label>Phone<input value={marketerForm.phone} onChange={event => setMarketerForm(old => ({ ...old, phone: event.target.value }))} placeholder="+254…"/></label>
              <label>County / territory<input value={marketerForm.county} onChange={event => setMarketerForm(old => ({ ...old, county: event.target.value }))} placeholder="Meru"/></label>
              <label>Referral code<input required value={marketerForm.referral_code} onChange={event => setMarketerForm(old => ({ ...old, referral_code: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') }))} placeholder="MERU-001" maxLength={20}/></label>
              <label>Commission (%)<input type="number" min="0" max="100" step="0.01" value={marketerForm.commission_rate} onChange={event => setMarketerForm(old => ({ ...old, commission_rate: event.target.value }))}/></label>
            </div>
            <label>Notes<textarea value={marketerForm.notes} onChange={event => setMarketerForm(old => ({ ...old, notes: event.target.value }))} placeholder="Onboarding notes, targets or agreement details"/></label>
            <button className="hesabu-ops-primary" disabled={saving}><Plus size={15}/> Add marketer</button>
          </form>
          <div className="hesabu-ops-table-wrap"><table><thead><tr><th>Marketer</th><th>Referral code</th><th>Commission</th><th>Status</th><th>Action</th></tr></thead><tbody>{marketers.map(person => <tr key={person.id}><td><strong>{person.full_name}</strong><small>{person.email} · {person.county || 'Unassigned'}</small></td><td><code>{person.referral_code}</code></td><td>{person.commission_rate}%</td><td>{person.status}</td><td><select value={person.status} onChange={event => void changeMarketerStatus(person, event.target.value)}><option value="pending">Pending</option><option value="active">Active</option><option value="paused">Paused</option><option value="inactive">Inactive</option></select></td></tr>)}</tbody></table></div>
        </section>}
        {tab === 'faqs' && <section className="hesabu-ops-content">
          <div className="hesabu-ops-toolbar"><div><h2>Help centre content</h2><p>Publish concise answers to common onboarding and bookkeeping questions.</p></div></div>
          <form className="hesabu-ops-form" onSubmit={handleFaqSave}>
            <h3><Plus size={17}/> Add a question and answer</h3>
            <label>Category<input value={faqForm.category} onChange={event => setFaqForm(old => ({ ...old, category: event.target.value }))} required/></label>
            <label>Question<input value={faqForm.question} onChange={event => setFaqForm(old => ({ ...old, question: event.target.value }))} minLength={8} maxLength={240} required placeholder="How do I record a cash sale?"/></label>
            <label>Answer<textarea value={faqForm.answer} onChange={event => setFaqForm(old => ({ ...old, answer: event.target.value }))} minLength={10} maxLength={6000} required placeholder="Write a direct, step-by-step answer…"/></label>
            <label className="hesabu-ops-check"><input type="checkbox" checked={faqForm.published} onChange={event => setFaqForm(old => ({ ...old, published: event.target.checked }))}/> Publish immediately</label>
            <div className="hesabu-ops-form-actions"><button className="hesabu-ops-primary" disabled={saving}><Save size={15}/>{faqForm.id ? 'Save changes' : 'Save help article'}</button>{faqForm.id && <button type="button" className="hesabu-ops-secondary" onClick={() => setFaqForm({ category: 'Getting started', question: '', answer: '', published: true })}>Cancel edit</button>}</div>
          </form>
          <div className="hesabu-ops-faq-list">{faqs.map(faq => <article key={faq.id}><div><span>{faq.category} · {faq.published ? 'Published' : 'Draft'}</span><h3>{faq.question}</h3><p>{faq.answer}</p><div className="hesabu-ops-faq-actions"><button type="button" onClick={() => editFaq(faq)}>Edit</button><button type="button" onClick={() => void handleFaqDelete(faq)} disabled={saving}>Delete</button></div></div><span className={faq.published ? 'faq-live' : 'faq-draft'}>{faq.published ? 'LIVE' : 'DRAFT'}</span></article>)}</div>
        </section>}
        {tab === 'plans' && <section className="hesabu-ops-content">
          <div className="hesabu-ops-toolbar"><div><h2>Subscription packages</h2><p>Monthly pricing in Kenyan shillings. Activation is manual during the pilot; no payment is simulated.</p></div></div>
          <div className="hesabu-ops-plan-grid">{plans.map(plan => <article key={plan.code} className={'hesabu-ops-plan plan-' + plan.code}><span>{plan.name.toUpperCase()}</span><strong>KSh {plan.monthly_price_kes}<small>/ month</small></strong><p>{plan.description}</p><div className="hesabu-ops-plan-limits"><span>{plan.limits.team_members} team members</span><span>{plan.limits.monthly_documents} document captures / month</span><span>{plan.limits.products.toLocaleString()} products</span></div><ul>{plan.features.map(feature => <li key={feature}><Check size={14}/>{feature}</li>)}</ul></article>)}</div>
          <p className="hesabu-ops-note">Plan limits are recorded as entitlements. Automated M-Pesa billing and hard usage enforcement are not enabled in this pilot build; confirm payment manually before setting a subscription to Active.</p>
        </section>}
      </>}
    </main>
  </div>;
}
