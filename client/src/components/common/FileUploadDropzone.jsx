import { useId, useRef, useState } from 'react';
import { AlertCircle, FileText, UploadCloud, X } from 'lucide-react';

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfFile(candidate) {
  if (!candidate) return false;
  const type = (candidate.type || '').toLowerCase();
  const name = (candidate.name || '').toLowerCase();
  return type === 'application/pdf' || name.endsWith('.pdf');
}

export function FileUploadDropzone({
  id,
  file = null,
  existingFileName = null,
  existingFileUrl = null,
  onFileSelect,
  label = 'Unggah Dokumen PDF',
  helperText = 'Format PDF (.pdf), ukuran maksimal 10 MB.',
  maxSizeMB = 10,
  disabled = false,
  error: externalError = null,
  className = '',
}) {
  const generatedId = useId();
  const inputId = id || `pdf-upload-${generatedId}`;
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState(null);

  const activeError = externalError || validationError;

  const validateAndSelect = (selected) => {
    if (!selected) return;
    if (!isPdfFile(selected)) {
      setValidationError(
        'Format berkas tidak valid. Hanya dokumen PDF (.pdf) yang diperbolehkan.'
      );
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const maxBytes = maxSizeMB * 1024 * 1024;
    if (selected.size > maxBytes) {
      setValidationError(
        `Ukuran berkas melebihi batas maksimum ${maxSizeMB} MB.`
      );
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setValidationError(null);
    onFileSelect?.(selected);
  };

  const handleInputChange = (event) => {
    const picked = event.target.files?.[0];
    if (picked) {
      validateAndSelect(picked);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) {
      validateAndSelect(dropped);
    }
  };

  const handleClear = () => {
    setValidationError(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    onFileSelect?.(null);
  };

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[13px] font-label font-medium text-ink"
        >
          {label}
        </label>
      )}

      <div
        onDragEnter={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed p-4 transition-colors duration-150 ease-snappy ${
          disabled
            ? 'bg-elevated border-hairline opacity-60 cursor-not-allowed'
            : isDragging
              ? 'bg-utm-soft border-utm'
              : activeError
                ? 'bg-semantic-danger-bg/40 border-rose-300'
                : 'bg-surface border-slate-300 hover:border-utm hover:bg-canvas'
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleInputChange}
          disabled={disabled}
          className="sr-only"
          aria-describedby={`${inputId}-helper`}
        />

        {file ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-utm-soft text-utm flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink truncate">{file.name}</p>
                <p className="text-xs font-mono tabular-nums text-muted">
                  {formatFileSize(file.size)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClear}
              disabled={disabled}
              aria-label="Hapus berkas"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-muted hover:text-semantic-danger hover:border-rose-300 transition-colors duration-150"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-elevated text-utm flex items-center justify-center shrink-0">
                <UploadCloud className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm text-ink font-medium">
                  Seret dokumen PDF ke sini atau pilih dari perangkat
                </p>
                <p id={`${inputId}-helper`} className="text-xs text-muted">
                  {helperText}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openPicker}
              disabled={disabled}
              className="px-3 py-1.5 rounded-md border border-utm text-utm bg-surface hover:bg-utm-soft text-[13px] font-label font-medium shrink-0 transition-colors duration-150"
            >
              Pilih Berkas PDF
            </button>
          </div>
        )}
      </div>

      {!file && existingFileName && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-elevated border border-hairline text-xs text-muted">
          <span className="flex items-center gap-2 min-w-0">
            <FileText className="w-3.5 h-3.5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">Tersimpan: {existingFileName}</span>
          </span>
          {existingFileUrl && (
            <a
              href={existingFileUrl}
              target="_blank"
              rel="noreferrer"
              className="text-utm font-label font-medium hover:underline shrink-0"
            >
              Lihat PDF
            </a>
          )}
        </div>
      )}

      {activeError && (
        <div
          role="alert"
          className="flex items-start gap-2 px-3 py-2 rounded-sm border border-rose-200 bg-semantic-danger-bg text-semantic-danger text-xs"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{activeError}</span>
        </div>
      )}
    </div>
  );
}

export default FileUploadDropzone;
