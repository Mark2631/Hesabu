import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, ArrowUpRight, CheckCircle2, Clock3, FileImage, FileText, LoaderCircle, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import {
  deleteBusinessDocument, listBusinessDocuments, processBusinessDocument, uploadBusinessDocument,
  type BusinessDocumentExtraction, type BusinessDocumentRecord,
} from './lib/supabase';

type Props = {
  businessId?: string;
  demoMode: boolean;
  onNotify: (title: string, detail?: string) => void;
};

type QueuedUpload = {
  id: string;
  businessId: string;
  file: File;
  documentType: BusinessDocumentRecord['document_type'];
  note: string;
  queuedAt: string;
};

function openDocumentOutbox(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hesabu-document-outbox', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('uploads')) {
        request.result.createObjectStore('uploads', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveQueuedUpload(item: QueuedUpload): Promise<void> {
  const db = await openDocumentOutbox();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('uploads', 'readwrite');
    transaction.objectStore('uploads').put(item);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}

async function listQueuedUploads(businessId: string): Promise<QueuedUpload[]> {
  const db = await openDocumentOutbox();
  const rows = await new Promise<QueuedUpload[]>((resolve, reject) => {
    const request = db.transaction('uploads', 'readonly').objectStore('uploads').getAll();
    request.onsuccess = () => resolve((request.result as QueuedUpload[]).filter(item => item.businessId === businessId));
    request.onerror = () => reject(request.error);
  });
  db.close();
  return rows.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

async function removeQueuedUpload(id: string): Promise<void> {
  const db = await openDocumentOutbox();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('uploads', 'readwrite');
    transaction.objectStore('uploads').delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}

const demoExtraction: BusinessDocumentExtraction = {
  documentType: 'sales_record',
  merchant: 'Sample neighbourhood shop',
  documentDate: '2026-12-02',
  currency: 'KES',
  subtotal: '1850',
  tax: '',
  total: '1850',
  paymentMethod: '',
  reference: '',
  items: [],
  transactions: [
    { activityType: 'sale', date: '2026-12-02', description: 'Daily counter sales', counterparty: 'Walk-in customer', quantity: '1', unit: 'transaction', unitPrice: '1250', amount: '1250', paymentMethod: 'Cash', reference: '', notes: 'Illustrative demo extraction', confidence: 'high' },
    { activityType: 'expense', date: '2026-12-02', description: 'Shop transport', counterparty: 'Local transport', quantity: '', unit: '', unitPrice: '', amount: '600', paymentMethod: 'Cash', reference: '', notes: 'Illustrative demo extraction', confidence: 'medium' },
  ],
  notes: 'This is example data to demonstrate the review process. It was not read from the uploaded file.',
  uncertainties: ['The sample result is illustrative and does not represent AI recognition.'],
  confidence: 'medium',
};

function statusLabel(status: BusinessDocumentRecord['extraction_status']) {
  return status === 'ready' ? 'Ready for review'
    : status === 'processing' ? 'Reading document'
    : status === 'failed' ? 'Could not read'
    : 'Uploaded';
}

export default function DocumentInbox({ businessId, demoMode, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<BusinessDocumentRecord[]>([]);
  const [queued, setQueued] = useState<QueuedUpload[]>([]);
  const [onlineEpoch, setOnlineEpoch] = useState(0);
  const syncing = useRef(false);
  const retryBlocked = useRef(false);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [readingId, setReadingId] = useState('');
  const [documentType, setDocumentType] = useState<BusinessDocumentRecord['document_type']>('sales_record');
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<BusinessDocumentRecord | null>(null);
  const [localError, setLocalError] = useState('');

  const refresh = async () => {
    if (demoMode || !businessId) return;
    setLoading(true);
    try {
      const rows = await listBusinessDocuments(businessId);
      setDocuments(rows);
    } catch {
      setLocalError('We could not load your document inbox. Refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, [businessId, demoMode]);

  useEffect(() => {
    if (demoMode || !businessId) { setQueued([]); return; }
    let active = true;
    void listQueuedUploads(businessId).then(rows => { if (active) setQueued(rows); }).catch(() => {
      if (active) setLocalError('Hesabu could not open the offline upload queue on this device.');
    });
    return () => { active = false; };
  }, [businessId, demoMode]);

  useEffect(() => {
    const handleOnline = () => { retryBlocked.current = false; setOnlineEpoch(value => value + 1); };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  useEffect(() => {
    if (demoMode || !businessId || !queued.length || !navigator.onLine || syncing.current || retryBlocked.current) return;
    let active = true;
    const syncQueued = async () => {
      syncing.current = true;
      setUploading(true);
      const remaining: QueuedUpload[] = [];
      for (let index = 0; index < queued.length; index += 1) {
        const item = queued[index];
        if (!active) break;
        try {
          const saved = await uploadBusinessDocument(item.businessId, item.file, item.documentType, item.note);
          await removeQueuedUpload(item.id);
          setDocuments(current => [saved, ...current.filter(row => row.id !== saved.id)]);
          setSelected(saved);
          try {
            await processBusinessDocument(item.businessId, saved.id);
            onNotify('Offline record synced', item.file.name + ' has been uploaded and read. Review the suggested entries before posting.');
          } catch {
            onNotify('Offline record uploaded', item.file.name + ' is safe in your inbox. AI reading can be retried when the service is available.');
          }
        } catch {
          remaining.push(...queued.slice(index));
          retryBlocked.current = true;
          setLocalError('Some offline files are still waiting. Hesabu will retry when the connection is stable.');
          break;
        }
      }
      if (active) {
        await refresh();
        setQueued(remaining);
        setUploading(false);
      }
      syncing.current = false;
    };
    void syncQueued();
    return () => { active = false; };
  }, [queued, businessId, demoMode, onlineEpoch]);
  const cancelUpload = async (document?: BusinessDocumentRecord, queuedItem?: QueuedUpload) => {
    if (queuedItem) {
      if (uploading) return;
      if (!window.confirm('Remove ' + queuedItem.file.name + ' from the offline upload queue?')) return;
      try {
        await removeQueuedUpload(queuedItem.id);
        setQueued(current => current.filter(item => item.id !== queuedItem.id));
        onNotify('Upload cancelled', queuedItem.file.name + ' was removed from this device.');
      } catch {
        setLocalError('Could not remove this file from the offline queue. Try again.');
      }
      return;
    }
    if (!document) return;
    if (!window.confirm('Delete ' + document.file_name + '? This removes the uploaded file and its extracted draft from Hesabu.')) return;
    try {
      if (!demoMode) await deleteBusinessDocument(document);
      setDocuments(current => current.filter(item => item.id !== document.id));
      if (selected?.id === document.id) setSelected(null);
      onNotify('Upload cancelled', document.file_name + ' was removed from the document inbox.');
    } catch {
      setLocalError('The uploaded file could not be deleted. Refresh the inbox and try again.');
    }
  };

  const readDocument = async (document: BusinessDocumentRecord) => {
    if (demoMode || !businessId) {
      setSelected({ ...document, extracted_data: demoExtraction, extraction_status: 'ready' });
      return;
    }
    setReadingId(document.id);
    setLocalError('');
    try {
      await processBusinessDocument(businessId, document.id);
      await refresh();
      const updated = (await listBusinessDocuments(businessId)).find(item => item.id === document.id);
      if (updated) setSelected(updated);
      onNotify('Document read', 'Check every extracted amount and transaction before recording it.');
    } catch {
      await refresh();
      setLocalError('The file is safely uploaded, but the reader could not process it. Check that the Gemini service is configured, then retry.');
    } finally {
      setReadingId('');
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setLocalError('Choose a JPG, PNG, WebP image or PDF.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setLocalError('This file is larger than 8 MB. Compress it or take a clearer, smaller photo.');
      return;
    }
    if (demoMode) {
      const row: BusinessDocumentRecord = {
        id: 'demo-' + Date.now(), business_id: 'demo', uploaded_by: 'demo',
        object_path: '', file_name: file.name, content_type: file.type, size_bytes: file.size,
        document_type: documentType, note: note || null, processing_status: 'awaiting_review',
        extraction_status: 'ready', extraction_attempts: 0, extraction_error: null,
        extracted_data: demoExtraction, created_at: new Date().toISOString(),
      };
      setDocuments(current => [row, ...current]);
      setSelected(row);
      setNote('');
      onNotify('Demo file added', 'The sample extraction is illustrative. Your file stays in this browser session and is not sent to Gemini.');
      return;
    }
    if (!businessId) {
      setLocalError('Choose a business workspace before uploading.');
      return;
    }
    if (!navigator.onLine) {
      try {
        const item: QueuedUpload = {
          id: crypto.randomUUID(), businessId, file, documentType,
          note: note.trim(), queuedAt: new Date().toISOString(),
        };
        await saveQueuedUpload(item);
        setQueued(current => [...current, item]);
        setNote('');
        setLocalError('');
        onNotify('Saved on this device', 'This file is queued privately and will upload automatically when the internet returns.');
      } catch {
        setLocalError('Hesabu could not save this file offline. Keep the original photo and try again when connected.');
      }
      return;
    }
    setUploading(true);
    setLocalError('');
    try {
      const saved = await uploadBusinessDocument(businessId, file, documentType, note);
      setDocuments(current => [saved, ...current]);
      setSelected(saved);
      setNote('');
      onNotify('File saved securely', 'Hesabu is preparing the document for reading.');
      await readDocument(saved);
    } catch {
      setLocalError('The upload could not be completed. Check your connection and access, then try again.');
    } finally {
      setUploading(false);
    }
  };

  const extraction = selected?.extracted_data;
  return <div className="documents-page">
    <div className="documents-intro">
      <div>
        <span className="documents-eyebrow">BUSINESS RECORDS INBOX</span>
        <h1>Bring your books into Hesabu.</h1>
        <p>Photograph a page from your sales book, expense book or stock register. Hesabu reads the entries and prepares them for your review.</p>
      </div>
      <div className="documents-promise"><CheckCircle2 size={18} /><span><strong>Your original stays safe</strong><small>Nothing is posted to your accounts without your review.</small></span></div>
    </div>

    <section className="documents-upload-panel">
      <div className="documents-upload-icon"><UploadCloud size={24} /></div>
      <div className="documents-upload-copy">
        <h2>Upload a business record</h2>
        <p>Choose a clear photo or PDF of a handwritten book, receipt, supplier invoice or stock sheet.</p>
        <div className="documents-file-rules"><span>JPG, PNG, WebP or PDF</span><span>Maximum 8 MB</span><span>{demoMode ? 'Local demo only' : 'Private to your business'}</span>{!demoMode && <span>Offline queue available</span>}</div>
      </div>
      <label className="documents-type-field">
        <span>Record type</span>
        <select value={documentType} onChange={event => setDocumentType(event.target.value as BusinessDocumentRecord['document_type'])}>
          <option value="sales_record">Sales or cashbook</option>
          <option value="expense_receipt">Expense receipt</option>
          <option value="supplier_invoice">Supplier invoice</option>
          <option value="other">Stock book or other</option>
        </select>
      </label>
      <label className="documents-note-field">
        <span>Note (optional)</span>
        <input value={note} onChange={event => setNote(event.target.value)} placeholder="e.g. Monday sales, page 4" maxLength={500} />
      </label>
      <input ref={inputRef} className="documents-hidden-input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" onChange={handleFile} />
      <button type="button" className="documents-upload-button" disabled={uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? <><LoaderCircle size={17} className="documents-spin" /> Uploading and reading…</> : <><UploadCloud size={17} /> Choose image or PDF</>}
      </button>
      {demoMode && <p className="documents-demo-note">Demo mode: uploads stay in this browser session. The example extraction is simulated and is not sent to Gemini.</p>}
    </section>

    {localError && <div className="documents-error" role="alert"><AlertCircle size={17} />{localError}</div>}

    <div className="documents-workspace">
      <section className="documents-list-panel">
        <div className="documents-panel-heading">
          <div><h2>Recent uploads</h2><p>{demoMode ? 'Sample workspace · temporary files' : 'Private records belonging to this business'}</p></div>
          {!demoMode && <button type="button" className="documents-refresh" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15} /> Refresh</button>}
        </div>
        {queued.length > 0 && <div className="documents-queue-banner"><div><strong>{queued.length} file{queued.length === 1 ? '' : 's'} waiting to sync</strong><span>{navigator.onLine ? 'Saved on this device. Hesabu will upload them when the connection is stable.' : 'Saved on this device. They will upload when you reconnect.'}</span></div><button type="button" disabled={!navigator.onLine || uploading} onClick={() => { retryBlocked.current = false; setOnlineEpoch(value => value + 1); }}>Retry sync</button></div>}
        {queued.length > 0 && <div className="documents-queued-list">{queued.map(item => <div className="documents-queued-item" key={item.id}><span>{item.file.name}</span><button type="button" disabled={uploading} onClick={() => void cancelUpload(undefined, item)}><Trash2 size={14} /> Cancel</button></div>)}</div>}
        {loading ? <div className="documents-empty"><LoaderCircle className="documents-spin" size={22} /> Loading documents…</div>
          : documents.length === 0 ? <div className="documents-empty"><FileText size={24} /><strong>No records uploaded yet</strong><span>Your uploaded pages and receipts will appear here.</span></div>
          : <div className="documents-list">{documents.map(document => <button type="button" key={document.id} className={'documents-row ' + (selected?.id === document.id ? 'is-selected' : '')} onClick={() => setSelected(document)}>
            <span className="documents-row-icon">{document.content_type === 'application/pdf' ? <FileText size={19} /> : <FileImage size={19} />}</span>
            <span className="documents-row-copy"><strong>{document.file_name}</strong><small>{document.document_type.replaceAll('_', ' ')} · {(document.size_bytes / 1024).toFixed(0)} KB</small></span>
            <span className={'documents-status documents-status-' + document.extraction_status}>{document.extraction_status === 'ready' ? <CheckCircle2 size={13} /> : document.extraction_status === 'processing' ? <Clock3 size={13} /> : <AlertCircle size={13} />}{statusLabel(document.extraction_status)}</span>
          </button>)}</div>}
      </section>

      <section className="documents-review-panel">
        <div className="documents-panel-heading"><div><h2>Extraction review</h2><p>Check the information before it enters your books.</p></div></div>
        {!selected ? <div className="documents-empty"><FileText size={24} /><strong>Select an uploaded record</strong><span>Extracted transactions and uncertain handwriting will appear here.</span></div>
          : <div className="documents-review">
            <div className="documents-review-file"><span>{selected.content_type === 'application/pdf' ? <FileText size={19} /> : <FileImage size={19} />}</span><div><strong>{selected.file_name}</strong><small>{new Date(selected.created_at).toLocaleString('en-KE')}</small></div><button type="button" className="documents-cancel-upload" disabled={uploading || readingId === selected.id} onClick={() => void cancelUpload(selected)}><Trash2 size={14} /> Cancel upload</button></div>
            {extraction ? <>
              <div className="documents-review-summary"><span><small>Document confidence</small><strong>{extraction.confidence}</strong></span><span><small>Transactions found</small><strong>{extraction.transactions.length}</strong></span><span><small>Document total</small><strong>{extraction.currency || 'KSh'} {extraction.total || 'Not stated'}</strong></span></div>
              <div className="documents-transactions">
                <h3>Suggested entries</h3>
                {extraction.transactions.length ? extraction.transactions.map((transaction, index) => <div className="documents-transaction" key={index}>
                  <span className="documents-transaction-kind">{transaction.activityType.replaceAll('_', ' ')}</span>
                  <span className="documents-transaction-copy"><strong>{transaction.description || 'Unclear entry'}</strong><small>{transaction.date || 'Date not clear'} · {transaction.counterparty || 'No counterparty identified'}</small></span>
                  <strong className="documents-transaction-amount">{transaction.amount ? 'KSh ' + Number(transaction.amount.replace(/,/g, '')).toLocaleString('en-KE') : 'Check amount'}</strong>
                  <span className={'documents-confidence confidence-' + transaction.confidence}>{transaction.confidence} confidence</span>
                </div>) : <p className="documents-muted">No separate transactions were detected. Check the original page and document notes.</p>}
              </div>
              {extraction.uncertainties.length > 0 && <div className="documents-uncertainties"><strong>Needs a closer look</strong><ul>{extraction.uncertainties.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
              <p className="documents-safety-note">Review every date, amount, name and transaction. This is a draft, not an accounting entry.</p>
            </> : <div className="documents-read-prompt"><AlertCircle size={20} /><strong>{selected.extraction_status === 'failed' ? 'The document needs another attempt.' : 'This document has not been read yet.'}</strong><span>{selected.extraction_error || 'Ask Hesabu to read the uploaded page and prepare suggested entries.'}</span><button type="button" disabled={readingId === selected.id || demoMode} onClick={() => void readDocument(selected)}>{readingId === selected.id ? 'Reading…' : 'Read this document'}</button></div>}
          </div>}
      </section>
    </div>
    <p className="documents-footer-note"><ArrowUpRight size={14} /> AI extraction is an assistant, not an accountant. Hesabu will never post an extracted transaction automatically.</p>
  </div>;
}
