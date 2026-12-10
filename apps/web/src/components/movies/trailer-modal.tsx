'use client';

import React from 'react';
import { X } from 'lucide-react';

export default function TrailerModal({
  title,
  trailerUrl,
  onClose,
}: {
  title: string;
  trailerUrl: string;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} Trailer`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-4xl overflow-hidden rounded-card border border-subtle bg-surface">
        <button
          type="button"
          aria-label="Close trailer"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 rounded-full bg-black/80 p-2 text-white hover:bg-brand"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="aspect-video w-full">
          <iframe
            src={trailerUrl}
            title={`${title} Trailer`}
            className="h-full w-full"
            allowFullScreen
          />
        </div>
      </div>
    </div>
  );
}
