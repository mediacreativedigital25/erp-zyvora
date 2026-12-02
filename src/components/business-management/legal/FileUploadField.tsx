import React, { useRef, useState } from 'react';
import { ExternalLink, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { Button } from '../../ui';
import type { FileAttachment } from '../../../types/erp';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileUploadField({
  id,
  value,
  onChange,
  accept = '.pdf,.jpg,.jpeg,.png',
  helper = 'Maks. 10 MB',
  hasError = false,
  businessId,
  businessScopeId,
  moduleName = 'Entity Information',
  entityCode = 'general',
  category = 'documents',
  disabled = false,
  maxSizeMb = 10,
  allowedExtensions,
}: {
  id?: string;
  value: FileAttachment | null;
  onChange: (file: FileAttachment | null) => void;
  accept?: string;
  helper?: string;
  hasError?: boolean;
  businessId?: string;
  businessScopeId?: string;
  moduleName?: string;
  entityCode?: string;
  category?: string;
  disabled?: boolean;
  maxSizeMb?: number;
  allowedExtensions?: string[];
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);

    if (allowedExtensions && allowedExtensions.length > 0) {
      const ext = `.${(file.name.split('.').pop() || '').toLowerCase()}`;
      const normalized = allowedExtensions.map((x) => x.toLowerCase());
      if (!normalized.includes(ext)) {
        setUploadError(
          `Format file tidak didukung. Gunakan: ${normalized.join(', ').toUpperCase()}.`
        );
        return;
      }
    }

    if (maxSizeMb > 0 && file.size > maxSizeMb * 1024 * 1024) {
      setUploadError(`Ukuran file melebihi batas maksimal ${maxSizeMb} MB.`);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('module', moduleName);
      formData.append('entityCode', entityCode);
      formData.append('category', category);

      const headers: Record<string, string> = {};
      if (businessId) headers['x-tenant-id'] = businessId;
      if (businessScopeId) headers['x-business-id'] = businessScopeId;

      const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        body: formData,
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal mengunggah file ke storage.');
      }

      onChange(payload.data as FileAttachment);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
    }
  }

  const viewHref =
    value?.viewUrl ||
    (value?.objectKey ? `/api/files/view?key=${encodeURIComponent(value.objectKey)}` : undefined);

  return (
    <div className="space-y-1">
      <div
        className={`rounded-lg border px-3 py-2 bg-white transition-colors ${
          hasError || uploadError ? 'border-rose-400' : 'border-slate-200'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          onChange={handleFileSelected}
          className="hidden"
        />

        {uploading ? (
          <div className="flex items-center gap-2 py-1 text-xs text-[#0D5C7A] font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Mengunggah file ke storage...</span>
          </div>
        ) : value ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-[#0D5C7A] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate">{value.fileName}</p>
                <p className="text-[10px] font-mono-tabular text-slate-400">
                  {formatBytes(value.fileSize)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {viewHref && (
                <a
                  href={viewHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 h-7 text-[11px] font-medium text-[#0D5C7A] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors"
                  title="Buka file"
                >
                  <ExternalLink className="w-3 h-3" />
                  Lihat
                </a>
              )}
              {!disabled && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => inputRef.current?.click()}
                  >
                    Ganti
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setUploadError(null);
                      onChange(null);
                    }}
                    title="Hapus file"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-400 truncate">{helper}</span>
            {!disabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Upload className="w-3.5 h-3.5" />}
                onClick={() => inputRef.current?.click()}
              >
                Pilih File
              </Button>
            )}
          </div>
        )}
      </div>
      {uploadError && <p className="text-[11px] font-medium text-rose-600">{uploadError}</p>}
    </div>
  );
}
