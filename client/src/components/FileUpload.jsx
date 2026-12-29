import { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Paperclip, UploadCloud, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { fileSize } from '../lib/format';
import { Spinner } from './ui';

export function AttachmentList({ files = [], onRemove }) {
  if (!files.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {files.map((f, i) => {
        const isImg = /^image\//.test(f.mime || '') || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.url);
        return (
          <div key={f._id || f.url || i} className="group flex max-w-[260px] items-center gap-2 rounded-md border border-line bg-surface py-1.5 pr-2 pl-1.5 text-[12.5px]">
            {isImg ? (
              <a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt="" className="size-8 rounded object-cover" /></a>
            ) : (
              <span className="flex size-8 items-center justify-center rounded bg-brand-50 text-brand-600"><FileText className="size-4" /></span>
            )}
            <a href={f.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
              <div className="truncate font-bold text-ink">{f.name || 'File'}</div>
              {f.size ? <div className="text-[11px] text-muted">{fileSize(f.size)}</div> : null}
            </a>
            {onRemove && (
              <button type="button" onClick={() => onRemove(i)} className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label="Remove file">
                <X className="size-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Upload files to /api/uploads and keep the resulting attachment list in `value`. */
export default function FileUpload({ value = [], onChange, accept, multiple = true, compact, label = 'Upload files' }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const upload = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    setBusy(true);
    try {
      const { data } = await api.post('/uploads', form);
      onChange(multiple ? [...value, ...data] : data.slice(0, 1));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      {compact ? (
        <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 link">
          {busy ? <Spinner className="size-3.5" /> : <Paperclip className="size-3.5" />} {label}
        </button>
      ) : (
        <div
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
          className={`flex cursor-pointer flex-col items-center justify-center nm-inset rounded-md border-[1.5px] border-dashed px-4 py-6 text-center transition-colors ${drag ? 'border-brand-500 bg-brand-50' : 'border-gray-300 hover:border-brand-400 hover:bg-brand-50/50'}`}
        >
          {busy ? <Spinner /> : accept?.includes('image') ? <ImageIcon className="size-6 text-brand-500" /> : <UploadCloud className="size-6 text-brand-500" />}
          <p className="mt-1.5 text-[13.5px] font-bold text-ink">{label}</p>
          <p className="text-[12px] text-muted">Drop files here or click to choose. Up to 15 MB each.</p>
        </div>
      )}
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => upload(e.target.files)} />
      <AttachmentList files={value} onRemove={(i) => onChange(value.filter((_, idx) => idx !== i))} />
    </div>
  );
}
