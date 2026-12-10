import Link from 'next/link';
import { Film } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand">
        <Film className="h-7 w-7" />
      </div>
      <h1 className="mt-5 font-display text-3xl font-bold text-ink">
        Screening Not Found
      </h1>
      <p className="mt-2 text-sm text-ink-secondary">
        The movie, showtime, or page you requested could not be found.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/">
          <Button>Browse Movies</Button>
        </Link>
        <Link href="/showtimes">
          <Button variant="outline">View Showtimes</Button>
        </Link>
      </div>
    </div>
  );
}