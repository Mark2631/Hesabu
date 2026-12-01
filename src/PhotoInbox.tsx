import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, FileImage, ImagePlus, LoaderCircle, RefreshCw, UploadCloud } from 'lucide-react';
import { extractBusinessPhoto, listBusinessPhotos, updateBusinessPhotoStatus, uploadBusinessPhoto, type BusinessDocumentExtraction, type BusinessPhoto } from './lib/supabase';

const documentTypes: Array<{ value: BusinessPhoto['document_type']; label: string }> = [
  { value: 'sales_record', label: 'Daily sales book / trading record' },
  { value: 'expense_receipt', label: 'Expense receipt' },
  { value: 'supplier_invoice', label: 'Supplier invoice' },
  { value: 'other', label: 'Other business document' },
];


async function optimisePhoto(file: File): Promise<File> {
  if (typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return file; }
  try {
    const maxDimension = 1800;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 900 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.split('.').slice(0, -1).join('.') || 'business-photo';
    return new File([blob], baseName + '.jpg', { type: 'image/jpeg', lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

function photoStatusLabel(status: BusinessPhoto['processing_status']) {
  if (status === 'reviewed') return 'Reviewed';
  if (status === 'archived') return 'Archived';
  return 'Awaiting review';
}

export default function PhotoInbox({ businessId, canReview, onUploaded }: { businessId: string; canReview: boolean; onUploaded: () => void }) {
  const [photos, setPhotos] = useState<BusinessPhoto[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<BusinessPhoto['document_type']>('sales_record');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'awaiting_review' | 'reviewed' | 'archived'>('all');
  const [updatingPhotoId, setUpdatingPhotoId] = useState<string | null>(null);
  const [extractions, setExtractions] = useState<Record<string, BusinessDocumentExtraction>>({});
  const [readingPhotoId, setReadingPhotoId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listBusinessPhotos(businessId)
      .then(rows => { if (active) { setPhotos(rows); setExtractions(Object.fromEntries(rows.filter(row => row.extraction_status === 'ready' && row.extracted_data).map(row => [row.id, row.extracted_data!]))); setError(''); } })
      .catch(() => { if (active) setError('Photo inbox is not available yet. Check that the photo inbox database setup has been applied.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [businessId]);

  useEffect(() => {
    if (!file) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseFile = (next: File | null) => {
    setError('');
    if (!next) { setFile(null); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type)) {
      setError('Choose a JPG, PNG or WebP photo.');
      return;
    }
    if (next.size > 8 * 1024 * 1024) {
      setError('This photo is larger than 8 MB. Choose a smaller image.');
      return;
    }
    setFile(next);
  };

  const changePhotoStatus = async (photo: BusinessPhoto, status: 'reviewed' | 'archived') => {
    if (!canReview || updatingPhotoId) return;
    setUpdatingPhotoId(photo.id);
    setError('');
    try {
      await updateBusinessPhotoStatus({ businessId, photoId: photo.id, status });
      setPhotos(current => current.map(item => item.id === photo.id ? { ...item, processing_status: status } : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The photo status could not be updated.');
    } finally { setUpdatingPhotoId(null); }
  };

  const readPhoto = async (photo: BusinessPhoto) => {
    if (readingPhotoId) return;
    setReadingPhotoId(photo.id);
    setError('');
    try {
      const extraction = await extractBusinessPhoto({ businessId, documentId: photo.id });
      setExtractions(current => ({ ...current, [photo.id]: extraction }));
    } catch (cause) {
      const status = cause && typeof cause === 'object' && 'status' in cause ? Number((cause as { status?: number }).status) : 0;
      setError(status === 503 ? 'Google AI reading is not configured yet. Your photo is saved; add the Google AI key when ready.' : cause instanceof Error ? cause.message : 'This document could not be read. Try again later.');
    } finally { setReadingPhotoId(null); }
  };

  const visiblePhotos = photos.filter(photo => statusFilter === 'all' || photo.processing_status === statusFilter);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const uploadFile = await optimisePhoto(file);
      await uploadBusinessPhoto({ businessId, file: uploadFile, documentType, note });
      setFile(null);
      setNote('');
      if (inputRef.current) inputRef.current.value = '';
      const rows = await listBusinessPhotos(businessId);
      setPhotos(rows);
      onUploaded();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The photo could not be saved. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="photo-inbox" aria-labelledby="photo-inbox-title">
    <div className="photo-inbox-heading">
      <div className="photo-inbox-icon"><Camera size={18} /></div>
      <div><h2 id="photo-inbox-title">Capture a business record</h2><p>Photograph a daily sales book, expense note, stock record or receipt. AI extracts individual activities for review; nothing is posted without your approval.</p></div>
      <span className="photo-inbox-count">{photos.length} recent</span>
    </div>
    <form className="photo-inbox-form" onSubmit={submit}>
      <input ref={inputRef} className="photo-inbox-file-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
        onChange={event => chooseFile(event.target.files?.[0] ?? null)} aria-label="Choose a business photo" />
      {!file ? <button type="button" className="photo-inbox-pick" onClick={() => inputRef.current?.click()}>
        <span><ImagePlus size={19} /></span><strong>Photograph a page or choose image</strong><small>JPG, PNG or WebP · photos are compressed before upload</small>
      </button> : <div className="photo-inbox-selected">
        <img src={previewUrl} alt="Selected business document preview" />
        <div><strong>{file.name}</strong><small>{(file.size / 1024 / 1024).toFixed(1)} MB · Ready to upload</small><button type="button" onClick={() => { setFile(null); if (inputRef.current) inputRef.current.value = ''; }}>Change photo</button></div>
      </div>}
      <div className="photo-inbox-fields">
        <label><span>What is this?</span><select value={documentType} onChange={event => setDocumentType(event.target.value as BusinessPhoto['document_type'])}>{documentTypes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span>Note (optional)</span><input value={note} onChange={event => setNote(event.target.value)} placeholder="e.g. Monday cash sales" maxLength={160} /></label>
      </div>
      {error && <p className="photo-inbox-error" role="alert">{error}</p>}
      <div className="photo-inbox-actions">
        <span><CheckCircle2 size={14} /> Private to this business</span>
        <button type="submit" disabled={!file || busy}>{busy ? <><LoaderCircle size={15} className="is-spinning" /> Uploading…</> : <><UploadCloud size={15} /> Save photo</>}</button>
      </div>
    </form>
    <div className="photo-inbox-recent">
      <div className="photo-inbox-recent-heading"><strong>Photo inbox · {photos.filter(photo => photo.processing_status === 'awaiting_review').length} to review</strong><div className="photo-inbox-tools"><select aria-label="Filter photos" value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}><option value="all">All photos</option><option value="awaiting_review">To review</option><option value="reviewed">Reviewed</option><option value="archived">Archived</option></select><button type="button" onClick={() => { setLoading(true); listBusinessPhotos(businessId).then(setPhotos).catch(() => setError('Could not refresh the photo list.')).finally(() => setLoading(false)); }} disabled={loading}><RefreshCw size={13} /> Refresh</button></div></div>
      {loading ? <p className="photo-inbox-empty">Loading saved photos…</p> : visiblePhotos.length ? <div className="photo-inbox-grid">
        {visiblePhotos.slice(0, 8).map(photo => <article key={photo.id} className="photo-inbox-card">
          <a href={photo.signed_url} target="_blank" rel="noreferrer" className="photo-inbox-photo-link">
            <img src={photo.signed_url} alt={photo.file_name} loading="lazy" />
            <span><strong>{documentTypes.find(item => item.value === photo.document_type)?.label ?? 'Business document'}</strong><small>{new Date(photo.created_at).toLocaleDateString('en-KE')} · {photoStatusLabel(photo.processing_status)}</small></span>
          </a>
          {photo.processing_status !== 'archived' && <div className="photo-inbox-card-actions">
            <button type="button" disabled={readingPhotoId === photo.id} onClick={() => void readPhoto(photo)}>{readingPhotoId === photo.id ? 'Reading…' : 'Read with AI'}</button>
            {canReview && photo.processing_status === 'awaiting_review' && <button type="button" disabled={updatingPhotoId === photo.id} onClick={() => void changePhotoStatus(photo, 'reviewed')}>{updatingPhotoId === photo.id ? 'Saving…' : 'Mark reviewed'}</button>}
            {canReview && <button type="button" disabled={updatingPhotoId === photo.id} onClick={() => void changePhotoStatus(photo, 'archived')}>Archive</button>}
          </div>}
          {(extractions[photo.id] || photo.extraction_status === 'failed') && <div className="photo-inbox-extraction">
            {extractions[photo.id] ? <>
              <strong>{extractions[photo.id].merchant || 'Document details'}</strong>
              <span>{extractions[photo.id].documentDate || 'Date not found'} · {extractions[photo.id].currency} {extractions[photo.id].total || 'Total not found'}</span>
              <small>{extractions[photo.id].confidence} confidence · Check every detail before recording it</small>
              {extractions[photo.id].transactions?.length > 0 && <>
                <strong>{extractions[photo.id].transactions.length} activities detected</strong>
                <div className="photo-inbox-transaction-list">
                  {extractions[photo.id].transactions.slice(0, 12).map((transaction, index) => <div className="photo-inbox-transaction" key={index}>
                    <span><b>{transaction.activityType.replaceAll('_', ' ')}</b><small>{transaction.date || 'Date unclear'} · {transaction.description || 'Description unclear'}</small></span>
                    <strong>{transaction.amount ? (extractions[photo.id].currency || 'KES') + ' ' + transaction.amount : 'Amount unclear'}</strong>
                    <small>{transaction.counterparty || 'No party identified'} · {transaction.paymentMethod || 'Payment method unclear'} · {transaction.confidence} confidence</small>
                  </div>)}
                  {extractions[photo.id].transactions.length > 12 && <small>And {extractions[photo.id].transactions.length - 12} more activities detected.</small>}
                </div>
              </>}
              {extractions[photo.id].items.slice(0, 4).map((item, index) => <small key={index}>{item.name || 'Item'} · {item.quantity || 'Qty ?'} × {item.unitPrice || 'Price ?'} = {item.lineTotal || 'Total ?'}</small>)}
              {extractions[photo.id].uncertainties.length > 0 && <small>Needs checking: {extractions[photo.id].uncertainties.join('; ')}</small>}
            </> : <small>Previous reading failed. You can retry.</small>}
          </div>}
        </article>)}
      </div> : <p className="photo-inbox-empty"><FileImage size={15} /> {photos.length ? 'No photos match this filter.' : 'No photos saved yet. Start with a receipt or daily sales note.'}</p>}
    </div>
  </section>;
}
