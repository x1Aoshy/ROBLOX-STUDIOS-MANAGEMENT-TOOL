'use client';

import React, { useState } from 'react';
import { Video, FileText, Image as ImageIcon, Download, X, Play, Eye } from 'lucide-react';
import { openExternal, safeMediaUrl } from "@/lib/safe-url";

// --- Types & helpers ---

export interface AttachmentFile {
  name?: string;
  url?: string;
  type?: string;
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov)(\?.*)?$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp)(\?.*)?$/i;

export type MediaKind = 'video' | 'image' | 'other';

export function getMediaKind(file: AttachmentFile): MediaKind {
  const candidates = [file.url || '', file.name || ''];
  if (file.type === 'video' || candidates.some(s => VIDEO_EXT_RE.test(s))) return 'video';
  if (file.type === 'image' || candidates.some(s => IMAGE_EXT_RE.test(s))) return 'image';
  return 'other';
}

function mediaIcon(kind: MediaKind) {
  if (kind === 'video') return <Video className="w-3 h-3 text-muted-foreground shrink-0" />;
  if (kind === 'image') return <ImageIcon className="w-3 h-3 text-muted-foreground shrink-0" />;
  return <FileText className="w-3 h-3 text-muted-foreground shrink-0" />;
}

// --- Inline preview panel ---

interface MediaPreviewPanelProps {
  file: AttachmentFile;
  onClose: () => void;
  className?: string;
}

export function MediaPreviewPanel({ file, onClose, className = '' }: MediaPreviewPanelProps) {
  const kind = getMediaKind(file);
  if (!file.url || kind === 'other') return null;

  return (
    <div className={`w-full max-w-full sm:max-w-xl space-y-1.5 ${className}`}>
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide shrink-0">
          {kind === 'video' ? 'Video Preview' : 'Image Preview'}
        </span>
        <span className="text-[11px] font-medium text-foreground truncate flex-1 min-w-0">
          {file.name || file.url}
        </span>
        <button
          onClick={() => openExternal(file.url)}
          aria-label={`Download ${file.name || 'file'}`}
          title="Download"
          className="w-6 h-6 flex items-center justify-center rounded-md border border-border/60 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <Download className="w-3 h-3" />
        </button>
        <button
          onClick={onClose}
          aria-label="Close preview"
          title="Close preview"
          className="w-6 h-6 flex items-center justify-center rounded-md border border-border/60 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      {kind === 'video' ? (
        <video
          key={file.url}
          src={safeMediaUrl(file.url)}
          controls
          playsInline
          preload="metadata"
          className="max-h-64 w-full object-contain rounded-md border border-border/60 bg-black/90"
        />
      ) : (
        <img
          key={file.url}
          src={safeMediaUrl(file.url)}
          alt={file.name || 'Image attachment'}
          className="max-h-64 w-full object-contain rounded-md border border-border/60 bg-black/90"
        />
      )}
    </div>
  );
}

// --- Attachment chips with inline preview ---

interface AttachmentChipsProps {
  files: AttachmentFile[];
}

export function AttachmentChips({ files }: AttachmentChipsProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  if (!files?.length) return null;

  const previewFile = previewIndex !== null ? files[previewIndex] : null;

  return (
    <div className="space-y-2 min-w-0">
      <div className="flex items-center gap-1.5 flex-wrap">
        {files.map((file, idx) => {
          const kind = getMediaKind(file);
          const isActive = previewIndex === idx;
          const isMedia = kind !== 'other' && !!file.url;

          return (
            <button
              key={idx}
              onClick={() => {
                if (isMedia) {
                  setPreviewIndex(isActive ? null : idx);
                } else if (file.url) {
                  openExternal(file.url);
                }
              }}
              aria-label={isMedia
                ? `${isActive ? 'Close preview of' : 'Preview'} ${file.name || 'attachment'}`
                : `Download ${file.name || 'attachment'}`}
              className={`flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                isActive ? 'bg-accent ring-1 ring-border' : 'bg-accent/50 hover:bg-accent'
              }`}
            >
              {mediaIcon(kind)}
              <span className="truncate max-w-[140px] font-medium">{file.name || 'Attachment'}</span>
              {isMedia ? (
                kind === 'video'
                  ? <Play className="w-3 h-3 text-muted-foreground shrink-0" />
                  : <Eye className="w-3 h-3 text-muted-foreground shrink-0" />
              ) : (
                <Download className="w-3 h-3 text-muted-foreground shrink-0" />
              )}
            </button>
          );
        })}
      </div>
      {previewFile && (
        <MediaPreviewPanel file={previewFile} onClose={() => setPreviewIndex(null)} />
      )}
    </div>
  );
}
