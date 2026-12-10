'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, api, ApiError } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { EASE_CINEMATIC, MOTION_DURATION } from '@/lib/motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AiBadge, AiFeedbackButtons } from '@/components/ai/ai-badge';

interface AssistantHandoff {
  movieSlug: string;
  movieTitle: string;
  showId?: string;
  theatreName?: string;
  seatIds?: string[];
  seatLabels?: string[];
  subtotalPaise?: number;
  suggestedCoupon?: string | null;
}

interface AssistantTurn {
  role: 'user' | 'assistant';
  text: string;
  traceId?: string;
  handoff?: AssistantHandoff | null;
}

const SAMPLE_PROMPTS = [
  '2 tickets for a sci-fi movie tonight under 400',
  '2 seats for a feel-good Hindi comedy this evening',
  '1 IMAX seat for an epic adventure',
];

export function AiAssistantWidget() {
  const router = useRouter();
  const { city, user } = useAppStore();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [turns, setTurns] = useState<AssistantTurn[]>([
    {
      role: 'assistant',
      text: 'Hi! Tell me your mood, language, budget, or seat count — I will find a show and pick the best seats for you to confirm.',
    },
  ]);

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;
    setInput('');
    setTurns((prev) => [...prev, { role: 'user', text: query }]);
    setLoading(true);

    // Add placeholder streaming bubble
    setTurns((prev) => [...prev, { role: 'assistant', text: '' }]);

    try {
      const res = await fetch(`${API_BASE_URL}/ai/assistant/stream`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: query, city }),
      });

      if (!res.ok || !res.body) {
        throw new Error('Assistant unavailable');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const lines = evt.split('\n');
          const eventName = lines
            .find((l) => l.startsWith('event:'))
            ?.slice(6)
            .trim();
          const dataRaw = lines
            .find((l) => l.startsWith('data:'))
            ?.slice(5)
            .trim();
          if (!dataRaw) continue;

          if (eventName === 'delta') {
            const parsed = JSON.parse(dataRaw) as { text: string };
            setTurns((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              if (last?.role === 'assistant') {
                copy[copy.length - 1] = {
                  ...last,
                  text: `${last.text}${parsed.text}`,
                };
              }
              return copy;
            });
          } else if (eventName === 'done') {
            const finalPayload = JSON.parse(dataRaw) as {
              traceId: string;
              reply: string;
              handoff: AssistantHandoff | null;
            };
            setTurns((prev) => {
              const copy = [...prev];
              copy[copy.length - 1] = {
                role: 'assistant',
                text: finalPayload.reply,
                traceId: finalPayload.traceId,
                handoff: finalPayload.handoff,
              };
              return copy;
            });
          }
        }
      }
    } catch {
      setTurns((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: 'assistant',
          text: 'Sorry, I hit a snag searching shows. Please try again.',
        };
        return copy;
      });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmHandoff = async (handoff: AssistantHandoff) => {
    if (!handoff.showId || !handoff.seatIds?.length) {
      setOpen(false);
      router.push(`/movies/${handoff.movieSlug}`);
      return;
    }
    if (!user) {
      toast.info('Sign in to lock your seats and continue to checkout');
      setOpen(false);
      router.push('/login');
      return;
    }
    setConfirming(true);
    try {
      const booking = await api.post<{ id: string }>(
        '/bookings/lock',
        {
          showId: handoff.showId,
          seatIds: handoff.seatIds,
          couponCode: handoff.suggestedCoupon || undefined,
        },
        { 'x-idempotency-key': `ai_${handoff.showId}_${Date.now()}` },
      );
      setOpen(false);
      toast.success('Seats locked! Complete your payment.');
      router.push(`/checkout/${booking.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not lock seats');
      router.push(`/shows/${handoff.showId}/seats`);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed bottom-20 right-4 z-50 md:bottom-5 md:right-5">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_CINEMATIC }}
            className="mb-3 flex h-[470px] w-[350px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-card border border-subtle bg-surface shadow-card"
          >
            <div className="flex items-center justify-between border-b border-subtle bg-elevated px-4 py-3">
              <div className="flex items-center gap-2">
                <AiBadge label="CineVerse AI" />
                <span className="text-sm font-bold text-ink">
                  Booking Concierge
                </span>
              </div>
              <button
                type="button"
                aria-label="Close AI assistant"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
              {turns.map((turn, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    turn.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-brand text-brand-foreground'
                        : 'border border-subtle bg-elevated text-ink-secondary'
                    }`}
                  >
                    {turn.text || (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                        <Sparkles className="h-3 w-3 animate-spin" />
                        Finding best show & seats...
                      </span>
                    )}
                  </div>
                  {turn.handoff && (
                    <div className="mt-2 w-full rounded-xl border border-gold/30 bg-elevated p-3">
                      <p className="text-xs font-bold text-ink">
                        {turn.handoff.movieTitle}
                      </p>
                      {turn.handoff.theatreName && (
                        <p className="text-[11px] text-ink-muted">
                          {turn.handoff.theatreName} • Seats:{' '}
                          <span className="text-gold-ink font-semibold">
                            {turn.handoff.seatLabels?.join(', ')}
                          </span>
                          {turn.handoff.subtotalPaise
                            ? ` (${formatINR(turn.handoff.subtotalPaise)})`
                            : ''}
                        </p>
                      )}
                      <Button
                        size="sm"
                        className="mt-2.5 w-full gap-1.5"
                        disabled={confirming}
                        onClick={() => handleConfirmHandoff(turn.handoff!)}
                      >
                        {confirming
                          ? 'Locking seats...'
                          : turn.handoff.showId
                            ? 'Confirm & Checkout'
                            : 'View Movie'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                  {turn.traceId && (
                    <AiFeedbackButtons traceId={turn.traceId} className="mt-1.5" />
                  )}
                </div>
              ))}

              {turns.length === 1 && (
                <div className="space-y-1.5 pt-2">
                  <p className="text-[11px] font-semibold text-ink-muted">
                    Try asking:
                  </p>
                  {SAMPLE_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMessage(p)}
                      className="block w-full rounded-xl border border-subtle bg-elevated/60 px-3 py-2 text-left text-xs text-ink-secondary hover:border-brand/50 hover:text-ink"
                    >
                      “{p}”
                    </button>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-center gap-2 border-t border-subtle bg-elevated p-3"
            >
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask for movie, time, budget..."
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                aria-label="Send message"
                disabled={loading || !input.trim()}
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <Button
        type="button"
        size="lg"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full px-5 shadow-glow"
      >
        <MessageSquare className="h-4 w-4" />
        <span>CineVerse AI</span>
      </Button>
    </div>
  );
}
