const SESSION_STORAGE_KEY = 'nf_analytics_session';
const VIEWED_FRAMES_KEY = 'nf_viewed_frames';
const VIEW_COOLDOWN_MS = 30 * 60 * 1000;

let fallbackSessionId: string | null = null;
const inMemoryViewedSlugs = new Map<string, number>();

function generateRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `nf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getAnalyticsSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = generateRandomId();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    if (!fallbackSessionId) {
      fallbackSessionId = generateRandomId();
    }
    return fallbackSessionId;
  }
}

export function claimFrameViewSlot(slug: string): boolean {
  const now = Date.now();

  const memTs = inMemoryViewedSlugs.get(slug);
  if (memTs && now - memTs < VIEW_COOLDOWN_MS) {
    return false;
  }

  try {
    const raw = window.sessionStorage.getItem(VIEWED_FRAMES_KEY);
    const parsed: Record<string, number> = raw ? JSON.parse(raw) : {};
    const prevTs = parsed[slug];
    if (typeof prevTs === 'number' && now - prevTs < VIEW_COOLDOWN_MS) {
      inMemoryViewedSlugs.set(slug, prevTs);
      return false;
    }

    // Prune expired entries and record claim immediately before async request
    const next: Record<string, number> = {};
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts < VIEW_COOLDOWN_MS) {
        next[k] = ts;
      }
    }
    next[slug] = now;
    window.sessionStorage.setItem(VIEWED_FRAMES_KEY, JSON.stringify(next));
  } catch {
    // Fallback to in-memory map if sessionStorage is unavailable
  }

  inMemoryViewedSlugs.set(slug, now);
  return true;
}

export function createDownloadAttemptId(): string {
  return generateRandomId();
}
