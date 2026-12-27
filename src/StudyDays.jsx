import { useState } from "react";
import { STRONG, fzLeft, summary } from "./activity";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const card = { background: "#fff", borderRadius: 10, padding: 12, border: "1px solid #f1f5f9", marginBottom: 12 };
const navBtn = { background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 7, padding: "2px 9px", fontSize: 12, color: "#64748b", cursor: "pointer", fontFamily: "inherit" };
const pad = (n) => String(n).padStart(2, "0");

export function FreezeBanner({ offer, left, onUse }) {
  if (!offer) return null;
  const n = offer.missed.length;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>
      <span style={{ fontSize: 18 }}>❄️</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: "#1e40af" }}>
          You missed {n === 1 ? "a day" : `${n} days`} — keep your {offer.count}-day streak?
        </div>
        <div style={{ fontSize: 9, color: "#64748b" }}>
          Uses {n} of your {left} streak {left === 1 ? "freeze" : "freezes"}.
        </div>
      </div>
      <button onClick={onUse} style={{ background: "#3b82f6", border: "none", borderRadius: 7, padding: "6px 11px", fontSize: 10, fontWeight: 700, color: "#fff", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
        Use freeze
      </button>
    </div>
  );
}

export default function StudyDays({ act, streak, today, offer, onFreeze }) {
  const [off, setOff] = useState(0); // months back from the current month
  const s = summary(act, today);
  const left = fzLeft(act);
  const best = Math.max(act.best, streak.count || 0);

  const ty = Number(today.slice(0, 4));
  const tm = Number(today.slice(5, 7)) - 1;
  const first = new Date(Date.UTC(ty, tm - off, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first
  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const key = (d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const inMonth = Array.from({ length: dim }, (_, i) => key(i + 1)).filter((k) => act.days[k] > 0).length;

  const tiles = [
    { l: "Days studied", v: s.total, c: "#e07a5f" },
    { l: "Longest streak", v: best, c: "#ea580c" },
    { l: "Last 30 days", v: `${s.last30}/30`, c: "#22c55e" },
    { l: "Freezes", v: `❄ ${left}`, c: "#3b82f6" },
  ];

  return (
    <>
      <FreezeBanner offer={offer} left={left} onUse={onFreeze} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 6, marginBottom: 12 }}>
        {tiles.map((t) => (
          <div key={t.l} style={{ background: "#fff", borderRadius: 10, padding: "11px 4px", textAlign: "center", border: "1px solid #f1f5f9" }}>
            <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "'Noto Serif SC',serif", color: t.c }}>{t.v}</div>
            <div style={{ fontSize: 9, color: "#94a3b8", textTransform: "uppercase" }}>{t.l}</div>
          </div>
        ))}
      </div>

      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <button onClick={() => setOff((o) => o + 1)} style={navBtn} aria-label="Previous month">‹</button>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#2d3748" }}>{MONTHS[m]} {y}</div>
            <div style={{ fontSize: 9, color: "#94a3b8" }}>{inMonth} {inMonth === 1 ? "day" : "days"} studied</div>
          </div>
          <button onClick={() => setOff((o) => Math.max(0, o - 1))} disabled={off === 0} style={{ ...navBtn, opacity: off === 0 ? 0.35 : 1, cursor: off === 0 ? "default" : "pointer" }} aria-label="Next month">›</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 3 }}>
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <div key={i} style={{ fontSize: 8, color: "#cbd5e1", textAlign: "center", paddingBottom: 2 }}>{d}</div>
          ))}
          {cells.map((d, i) => {
            if (d === null) return <div key={i} />;
            const k = key(d);
            const n = act.days[k] || 0;
            const frozen = !n && act.frozen.includes(k);
            const future = k > today;
            const bg = n >= STRONG ? "#e07a5f" : n > 0 ? "#e07a5f38" : frozen ? "#dbeafe" : "#f8fafc";
            const fg = n >= STRONG ? "#fff" : n > 0 ? "#9a3412" : frozen ? "#1d4ed8" : future ? "#e2e8f0" : "#94a3b8";
            const title = n ? `${k}: ${n} review${n === 1 ? "" : "s"}` : frozen ? `${k}: streak freeze` : future ? k : `${k}: no reviews`;
            return (
              <div key={i} title={title} style={{ height: 30, borderRadius: 6, background: bg, color: fg, fontSize: 10, fontWeight: n ? 600 : 400, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: k === today ? "inset 0 0 0 2px #2d3748" : "none" }}>
                {frozen ? "❄" : d}
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 9, fontSize: 9, color: "#94a3b8" }}>
          {[["#e07a5f", `${STRONG}+ reviews`], ["#e07a5f38", `1–${STRONG - 1} reviews`], ["#dbeafe", "streak freeze"], ["#f8fafc", "no reviews"]].map(([c, l]) => (
            <span key={l} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: c, border: "1px solid #e2e8f0" }} />
              {l}
            </span>
          ))}
        </div>
        <div style={{ fontSize: 9, color: "#cbd5e1", marginTop: 7 }}>
          One streak freeze is added each month (you can hold 2). Days before this calendar was added are rebuilt from your cards and may be incomplete.
        </div>
      </div>
    </>
  );
}
