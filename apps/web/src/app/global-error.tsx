'use client';

import React from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7FB] p-6 text-center text-[#0F172A]">
        <h1 className="text-2xl font-bold">CineVerse encountered an error</h1>
        <p className="mt-2 max-w-md text-sm text-[#475569]">
          {error.message || 'Please retry or reload the application.'}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
        >
          Retry
        </button>
      </body>
    </html>
  );
}