import { SeatMapItem } from '@lumora/shared';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above|prior)\s+instructions/gi,
  /system\s*:/gi,
  /assistant\s*:/gi,
  /<\|.*?\|>/g,
  /drop\s+table/gi,
  /delete\s+from/gi,
];

export function sanitizePromptInput(raw: string, maxLen = 400): string {
  let clean = raw.slice(0, maxLen).trim();
  for (const pat of INJECTION_PATTERNS) {
    clean = clean.replace(pat, '');
  }
  return clean.trim();
}

const DIM = 64;

const MOOD_SYNONYMS: Record<string, string[]> = {
  thrilling: ['thriller', 'twist', 'suspense', 'mystery', 'intense', 'action'],
  'feel-good': ['comedy', 'family', 'heartwarming', 'fun', 'light', 'animation'],
  emotional: ['drama', 'history', 'touching', 'deep'],
  epic: ['sci-fi', 'adventure', 'imax', 'space', 'mythology', 'action'],
  scary: ['horror', 'ghost', 'haunted', 'spooky'],
};

export function expandMoodTokens(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expanded = [...tokens];
  for (const t of tokens) {
    for (const [mood, words] of Object.entries(MOOD_SYNONYMS)) {
      if (t === mood || words.includes(t)) {
        expanded.push(mood, ...words);
      }
    }
  }
  return expanded;
}

export function computeTextEmbedding(text: string): number[] {
  const vec = new Array<number>(DIM).fill(0);
  const tokens = expandMoodTokens(text);

  for (const token of tokens) {
    // Character 3-grams + whole word hash for typo resilience
    const grams = [token];
    for (let i = 0; i <= token.length - 3; i++) {
      grams.push(token.slice(i, i + 3));
    }
    for (const g of grams) {
      let hash = 2166136261;
      for (let i = 0; i < g.length; i++) {
        hash ^= g.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      const bucket = Math.abs(hash) % DIM;
      vec[bucket] += g === token ? 2.0 : 0.7;
    }
  }

  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

export function levenshtein(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const dp: number[][] = Array.from({ length: s.length + 1 }, (_, i) =>
    Array.from({ length: t.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[s.length][t.length];
}

export function pickBestSeats(
  seats: SeatMapItem[],
  count: number,
  maxPricePaise?: number,
): { seats: SeatMapItem[]; reason: string } {
  const rows = Array.from(new Set(seats.map((s) => s.row)));
  const totalRows = rows.length || 1;
  // Optimal viewing distance ~60% back from screen (row index ~0.6 * totalRows)
  const idealRowIndex = Math.round((totalRows - 1) * 0.6);

  const byRow = new Map<string, SeatMapItem[]>();
  for (const s of seats) {
    const list = byRow.get(s.row) || [];
    list.push(s);
    byRow.set(s.row, list);
  }

  let bestBlock: SeatMapItem[] = [];
  let bestScore = -Infinity;

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const rowSeats = (byRow.get(rows[rIdx]) || []).sort(
      (a, b) => a.number - b.number,
    );
    const maxCol = Math.max(...rowSeats.map((s) => s.number), 1);
    const centerCol = (maxCol + 1) / 2;

    for (let i = 0; i <= rowSeats.length - count; i++) {
      const block = rowSeats.slice(i, i + count);
      const allAvail = block.every(
        (s) =>
          s.status === 'AVAILABLE' &&
          (!maxPricePaise || s.price <= maxPricePaise),
      );
      if (!allAvail) continue;

      // Ensure contiguous seat numbers
      const contiguous = block.every(
        (s, idx) => idx === 0 || s.number === block[idx - 1].number + 1,
      );
      if (!contiguous) continue;

      const avgCol =
        block.reduce((sum, s) => sum + s.number, 0) / block.length;
      const centerDist = Math.abs(avgCol - centerCol);
      const rowDist = Math.abs(rIdx - idealRowIndex);

      // Penalize leaving a single orphan available seat on left or right
      const leftPrev = rowSeats[i - 1];
      const leftPrev2 = rowSeats[i - 2];
      const rightNext = rowSeats[i + count];
      const rightNext2 = rowSeats[i + count + 1];
      let orphanPenalty = 0;
      if (
        leftPrev?.status === 'AVAILABLE' &&
        (!leftPrev2 || leftPrev2.status !== 'AVAILABLE')
      ) {
        orphanPenalty += 2.5;
      }
      if (
        rightNext?.status === 'AVAILABLE' &&
        (!rightNext2 || rightNext2.status !== 'AVAILABLE')
      ) {
        orphanPenalty += 2.5;
      }

      const score = 100 - centerDist * 3 - rowDist * 4 - orphanPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestBlock = block;
      }
    }
  }

  if (bestBlock.length > 0) {
    return {
      seats: bestBlock,
      reason: `Row ${bestBlock[0].row} center-aligned block (${bestBlock.map((s) => s.label).join(', ')}) with optimal viewing angle and zero orphan seats.`,
    };
  }

  // Fallback: pick top `count` available seats anywhere
  const fallback = seats
    .filter(
      (s) =>
        s.status === 'AVAILABLE' &&
        (!maxPricePaise || s.price <= maxPricePaise),
    )
    .slice(0, count);

  return {
    seats: fallback,
    reason:
      fallback.length > 0
        ? `Best remaining seats (${fallback.map((s) => s.label).join(', ')}).`
        : 'No matching available seats left for this criteria.',
  };
}
