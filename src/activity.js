// Study-day history + streak freezes.
//
// Lives in its own Firestore document (users/{uid}/stats/activity) and its own localStorage key,
// completely separate from the SRS progress document — nothing here can overwrite card progress,
// and an older client that doesn't know about it can't wipe it.
//
// Every field is merged conflict-free across devices: `days` takes the per-day max, `frozen` and
// `grants` are grow-only sets, `best` is a max. Freezes available = grants - frozen (never stored
// as a counter, so two devices can't disagree about it).
//
// Dates are the same UTC "YYYY-MM-DD" strings the streak already uses (see td() in App.jsx).

const DAY = 864e5;
export const FZ_CAP = 2; // max freezes that can be held at once
export const GOAL = 10; // reviews per day that count as a full study day (same threshold as the streak)
export const STRONG = 30; // reviews per day shown in the strong calendar colour

const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isMonth = (s) => typeof s === "string" && /^\d{4}-\d{2}$/.test(s);
const dstr = (ms) => new Date(ms).toISOString().slice(0, 10);
const toMs = (d) => Date.parse(d + "T00:00:00Z");

export const addDays = (d, n) => dstr(toMs(d) + n * DAY);
// Number of whole days strictly between two dates (last=Mon, today=Wed -> 1 missed day).
export const gapDays = (last, today) => Math.round((toMs(today) - toMs(last)) / DAY) - 1;

export const emptyAct = () => ({ days: {}, frozen: [], grants: [], best: 0, lost: null, bf: 0 });

export const cleanAct = (a) => {
  const out = emptyAct();
  if (!a || typeof a !== "object") return out;
  if (a.days && typeof a.days === "object") {
    Object.keys(a.days).forEach((k) => {
      const n = Math.floor(Number(a.days[k]) || 0);
      if (isDate(k) && n > 0) out.days[k] = n;
    });
  }
  out.frozen = Array.from(new Set((Array.isArray(a.frozen) ? a.frozen : []).filter(isDate))).sort();
  out.grants = Array.from(new Set((Array.isArray(a.grants) ? a.grants : []).filter(isMonth))).sort();
  out.best = Math.max(0, Math.floor(Number(a.best) || 0));
  const l = a.lost;
  if (l && isDate(l.last) && isDate(l.on) && Number(l.count) > 0) {
    out.lost = { count: Math.floor(Number(l.count)), last: l.last, on: l.on };
  }
  out.bf = a.bf ? 1 : 0;
  return out;
};

export const mergeAct = (local, remote) => {
  const l = cleanAct(local);
  if (!remote) return l;
  const r = cleanAct(remote);
  const days = { ...r.days };
  Object.keys(l.days).forEach((k) => {
    days[k] = Math.max(days[k] || 0, l.days[k]);
  });
  let lost = l.lost || r.lost;
  if (l.lost && r.lost) lost = l.lost.on >= r.lost.on ? l.lost : r.lost;
  return {
    days,
    frozen: Array.from(new Set([...l.frozen, ...r.frozen])).sort(),
    grants: Array.from(new Set([...l.grants, ...r.grants])).sort(),
    best: Math.max(l.best, r.best),
    lost,
    bf: l.bf || r.bf ? 1 : 0,
  };
};

export const fzLeft = (a) => Math.max(0, a.grants.length - a.frozen.length);

// One freeze per calendar month, held up to FZ_CAP. The first call ever grants one immediately.
export const grantMonthly = (a, today) => {
  const m = today.slice(0, 7);
  if (a.grants.includes(m) || fzLeft(a) >= FZ_CAP) return a;
  return { ...a, grants: [...a.grants, m].sort() };
};

// One-time reconstruction of past study days from data that already exists. Read-only on progress.
//  - every card's last-review timestamp marks its day (so a day's count is a lower bound)
//  - the current streak's days are known full study days
// Timestamps landing exactly on a whole minute are skipped: those are schedule-derived values
// written by the overdue reshuffle, not real reviews.
export const backfill = (a, srs, streak) => {
  const days = { ...a.days };
  const seen = {};
  (srs || []).forEach((c) => {
    if (typeof c.lr !== "number" || c.lr <= 0 || c.lr % 60000 === 0) return;
    const d = dstr(c.lr);
    seen[d] = (seen[d] || 0) + 1;
  });
  Object.keys(seen).forEach((d) => {
    days[d] = Math.max(days[d] || 0, seen[d]);
  });
  const n = Math.floor(Number(streak?.count) || 0);
  if (n > 0 && isDate(streak.last)) {
    for (let i = 0; i < n; i++) {
      const d = addDays(streak.last, -i);
      days[d] = Math.max(days[d] || 0, GOAL);
    }
  }
  return { ...a, days, best: Math.max(a.best, n), bf: 1 };
};

// Is there a streak a freeze could save right now? Returns null or {mode,count,missed[]}.
//  mode "A": the streak hasn't been reset yet (no qualifying session since the missed day/s)
//  mode "B": it was already reset by studying today — the pre-reset streak is in `lost`
export const freezeOffer = (a, streak, today) => {
  const y = addDays(today, -1);
  let base = null;
  let mode = null;
  if (streak && streak.count > 0 && isDate(streak.last) && streak.last < y) {
    base = streak;
    mode = "A";
  } else if (a.lost && a.lost.on === today && streak && streak.last === today) {
    base = a.lost;
    mode = "B";
  }
  if (!base) return null;
  const g = gapDays(base.last, today);
  if (g < 1 || g > fzLeft(a)) return null;
  const missed = [];
  for (let i = 1; i <= g; i++) missed.push(addDays(base.last, i));
  return { mode, count: base.count, missed };
};

// Applies an offer. Returns the new activity record and the new streak ({count,last} — same shape as before).
export const applyFreeze = (a, offer, today) => ({
  act: { ...a, frozen: Array.from(new Set([...a.frozen, ...offer.missed])).sort(), lost: null },
  streak: offer.mode === "A" ? { count: offer.count, last: addDays(today, -1) } : { count: offer.count + 1, last: today },
});

export const summary = (a, today) => {
  const studied = Object.keys(a.days).filter((d) => a.days[d] > 0).sort();
  let last30 = 0;
  for (let i = 0; i < 30; i++) if (a.days[addDays(today, -i)] > 0) last30++;
  return { total: studied.length, first: studied[0] || null, last30 };
};
