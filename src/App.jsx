import React, { useEffect, useState } from "react";

/**
 * StreakTracker - App.jsx (freeze behavior fixed)
 *
 * Guarantees:
 * - freezePoints only increment when a full week (Mon→Sun) fully inside range becomes green,
 *   and that week wasn't processed earlier.
 * - freezePoints only decrement when a freeze is actually consumed to auto-fill a missed past day.
 * - no other operation can reset freezePoints to 0.
 *
 * Paste this file into src/App.jsx and restart dev server.
 */

/* ---------------- CONFIG ---------------- */
const RANGE_START = new Date(2025, 10, 14); // Nov 14, 2025 (local)
const RANGE_END = new Date(2026, 10, 15); // Nov 15, 2026 (local)
const KEY = "streaktracker_v1";

/* ---------------- HELPERS ---------------- */
function isoKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
function parseKey(k) {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function eachDayArrayLocal(start, end) {
  const arr = [];
  let cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cur <= last) {
    arr.push(new Date(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return arr;
}
function defaultDay() {
  return { checks: [false, false, false, false], freezeApplied: false };
}

/* ---------------- APP ---------------- */
export default function App() {
  const daysList = eachDayArrayLocal(RANGE_START, RANGE_END).map((d) => isoKey(d));

  const [store, setStore] = useState(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return { days: {}, freezePoints: 0, weeksProcessed: {} };
      const parsed = JSON.parse(raw);
      // safety: ensure freezePoints field exists and is a non-negative integer
      parsed.freezePoints = Number.isFinite(parsed.freezePoints) ? Math.max(0, parsed.freezePoints) : 0;
      parsed.days = parsed.days || {};
      parsed.weeksProcessed = parsed.weeksProcessed || {};
      return parsed;
    } catch {
      return { days: {}, freezePoints: 0, weeksProcessed: {} };
    }
  });

  const [page, setPage] = useState("home");
  const [todayKey, setTodayKey] = useState(isoKey(new Date()));
  const [editingKey, setEditingKey] = useState(null);
  const [toast, setToast] = useState(null);

  function showToast(msg, ms = 2200) {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  }

  // Ensure days exist and process store on mount
  useEffect(() => {
    const s = JSON.parse(JSON.stringify(store));
    let changed = false;
    if (!s.days) s.days = {};
    if (!s.weeksProcessed) s.weeksProcessed = {};

    for (const k of daysList) {
      if (!s.days[k]) {
        s.days[k] = defaultDay();
        changed = true;
      }
    }

    // process awarding/auto-apply but in conservative way
    const result = processStore(s, { verbose: false });
    if (result.changed) changed = true;

    if (changed) {
      setStore(result.store);
      localStorage.setItem(KEY, JSON.stringify(result.store));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // persist on every store change
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(store));
  }, [store]);

  // Toggle one checkbox for dateKey
  function toggleCheck(dateKey, idx) {
    const s = JSON.parse(JSON.stringify(store || { days: {}, freezePoints: 0, weeksProcessed: {} }));
    s.days = s.days || {};
    if (!s.days[dateKey]) s.days[dateKey] = defaultDay();
    s.days[dateKey].checks[idx] = !s.days[dateKey].checks[idx];

    // If it had a freezeApplied and user unchecks something, clear freezeApplied (we keep freezePoints intact)
    if (s.days[dateKey].freezeApplied && s.days[dateKey].checks.some((v) => !v)) {
      s.days[dateKey].freezeApplied = false;
    }

    // Immediately run processing with verbose true so awarding happens right away
    const beforeFP = s.freezePoints || 0;
    const result = processStore(s, { verbose: true, showToast });
    const afterFP = result.store.freezePoints || 0;
    if (afterFP > beforeFP) showToast(`+${afterFP - beforeFP} freeze(s) awarded`);
    setStore(result.store);
    localStorage.setItem(KEY, JSON.stringify(result.store));
  }

  // Save full day checks (from modal)
  function setDayChecks(dateKey, checksArray) {
    const s = JSON.parse(JSON.stringify(store || { days: {}, freezePoints: 0, weeksProcessed: {} }));
    s.days = s.days || {};
    s.days[dateKey] = { checks: checksArray.slice(), freezeApplied: false };

    const beforeFP = s.freezePoints || 0;
    const result = processStore(s, { verbose: true, showToast });
    const afterFP = result.store.freezePoints || 0;
    if (afterFP > beforeFP) showToast(`+${afterFP - beforeFP} freeze(s) awarded`);
    setStore(result.store);
    localStorage.setItem(KEY, JSON.stringify(result.store));
  }

  function progressFor(dateKey) {
    const dd = (store.days && store.days[dateKey]) || defaultDay();
    const c = (dd.checks || []).filter(Boolean).length;
    return (c / 4) * 100;
  }

  function circleMarkup(p) {
    const r = 16;
    const c = Math.PI * 2 * r;
    const offset = c - (p / 100) * c;
    return { r, c, offset };
  }

  // debug helper: force processing and print logs
  function debugForceProcess() {
    const result = processStore(JSON.parse(JSON.stringify(store)), { verbose: true, showToast, forceLog: true });
    setStore(result.store);
    localStorage.setItem(KEY, JSON.stringify(result.store));
    alert("Processing complete — check console for details.");
  }

  return (
    <div style={{ minHeight: "100vh", padding: 18, background: "linear-gradient(180deg,#071025,#0b1220)" }}>
      <style>{`
        :root { --card-bg: rgba(255,255,255,0.04); --muted: #9ca3af; --accent: #6366f1; }
        * { box-sizing: border-box; font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial; }
        .app-wrap { max-width: 980px; margin: 18px auto; background: linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.01)); color: white; border-radius: 14px; padding: 20px; }
        header { display:flex; justify-content:space-between; align-items:center; margin-bottom: 12px; }
        h1 { font-size: 20px; margin: 0; }
        .freeze { font-weight: 700; }
        .grid-2 { display:grid; grid-template-columns: repeat(2,1fr); gap: 12px; }
        .card { background: var(--card-bg); padding: 12px; border-radius: 12px; }
        .checkbox-label { display:flex; align-items:center; gap:10px; padding:12px; background: rgba(255,255,255,0.02); border-radius:10px; cursor:pointer; }
        .btn { background: var(--accent); padding: 8px 14px; border-radius: 10px; color: white; border: none; cursor: pointer; }
        .progress-svg { width:80px; height:80px; display:block; }
        .fire-ctn { display:inline-block; animation: pop 800ms ease; }
        @keyframes pop { 0% { transform: scale(.6); opacity: 0 } 60% { transform: scale(1.05); opacity: 1 } 100% { transform: scale(1); } }
        .week-row { display:flex; gap:8px; margin-bottom:8px; }
        .week-day { width:44px; height:44px; border-radius:8px; display:flex; align-items:center; justify-content:center; background:#374151; color:white; font-weight:600; cursor:pointer; }
        .legend { font-size:12px; color:#cbd5e1; margin-top:8px; }
        .small-month { background: rgba(255,255,255,0.02); padding:8px; border-radius:8px; }
        .month-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap:6px; }
        .month-day { height: 18px; border-radius:3px; display:flex; align-items:center; justify-content:center; font-size:10px; color: #0b1220; }
        .month-day.muted { background: rgba(255,255,255,0.02); color: #94a3b8; }
        .month-title { font-weight:700; font-size:13px; margin-bottom:6px; color:#e6eefc; }
        .month-row { margin-bottom:10px; }
        .month-weekday-headers { display:grid; grid-template-columns: repeat(7, 1fr); gap:6px; font-size:9px; color:#9ca3af; margin-bottom:6px; }
        .month-weekday-headers div { text-align:center; }
        .modal-backdrop { position: fixed; left:0; top:0; right:0; bottom:0; background: rgba(2,6,23,0.6); display:flex; align-items:center; justify-content:center; z-index:60; }
        .modal { background: white; color:#071025; padding:14px; border-radius:10px; width:320px; max-width:90%; box-shadow: 0 8px 24px rgba(2,6,23,0.6); }
        .modal h3{ margin:0 0 8px 0; }
        .modal .check-row { display:flex; gap:8px; align-items:center; margin-bottom:8px; }
        .debug-bar { display:flex; gap:8px; align-items:center; margin-top:10px; }
      `}</style>

      <div className="app-wrap">
        <header>
          <h1>StreakTracker</h1>
          <div className="freeze">Freeze: <span>{store.freezePoints || 0}</span></div>
        </header>

        {page === "home" && (
          <main>
            <p style={{ marginBottom: 12, color: "#cbd5e1" }}>Track these 4 habits — click them each day to build streaks.</p>

            <div className="grid-2" style={{ marginBottom: 14 }}>
              {["GYM", "DSA", "CTS", "NNY"].map((label, i) => (
                <label key={label} className="checkbox-label card">
                  <input
                    type="checkbox"
                    checked={(store.days && store.days[todayKey] && store.days[todayKey].checks[i]) || false}
                    onChange={() => toggleCheck(todayKey, i)}
                    style={{ width: 18, height: 18 }}
                  />
                  <span style={{ fontWeight: 600 }}>{label}</span>
                </label>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <button onClick={() => setPage("calendar")} className="btn">Next</button>

              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ position: "relative", width: 80, height: 80 }}>
                  <svg viewBox="0 0 40 40" className="progress-svg" aria-hidden>
                    <circle cx="20" cy="20" r="16" strokeWidth="6" stroke="#1f2937" fill="transparent" />
                    {(() => {
                      const p = progressFor(todayKey);
                      const { r, c, offset } = circleMarkup(p);
                      const color = p >= 100 ? "#22c55e" : p >= 75 ? "#f59e0b" : p >= 50 ? "#fb923c" : p >= 25 ? "#ef4444" : "#9ca3af";
                      return (
                        <circle
                          cx="20"
                          cy="20"
                          r={r}
                          strokeWidth="6"
                          stroke={color}
                          strokeDasharray={`${c} ${c}`}
                          strokeDashoffset={offset}
                          strokeLinecap="round"
                          fill="transparent"
                          transform="rotate(-90 20 20)"
                        />
                      );
                    })()}
                  </svg>
                  <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
                    {Math.round(progressFor(todayKey))}%
                  </div>
                </div>

                {progressFor(todayKey) >= 100 && (
                  <div className="fire-ctn" style={{ fontSize: 24 }}>🔥</div>
                )}
              </div>
            </div>

            <div className="debug-bar">
              <button onClick={debugForceProcess} style={{ background: "#111827", color: "white", padding: "6px 10px", borderRadius: 8 }}>Force process & log</button>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>Use this to see why freezes are/aren't awarded (check console).</div>
            </div>

            <p style={{ marginTop: 12, color: "#94a3b8", fontSize: 13 }}>Tip: open this on your phone and add to home screen for an app-like experience.</p>
          </main>
        )}

        {page === "calendar" && (
          <div>
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
              <button onClick={() => setPage("home")} className="btn" style={{ background: "#374151" }}>Back</button>
              <h2 style={{ margin: 0 }}>Calendar Views</h2>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="card">
                <h3 style={{ marginTop: 0, marginBottom: 8 }}>Weekly View</h3>
                <WeeklyView daysList={daysList} store={store} toggleCheck={toggleCheck} onEdit={setEditingKey} />
              </div>

              <div className="card" style={{ overflow: "auto", maxHeight: "65vh" }}>
                <h3 style={{ marginTop: 0, marginBottom: 8 }}>Yearly View</h3>
                <YearlyView daysList={daysList} store={store} onEdit={setEditingKey} />
              </div>
            </div>
          </div>
        )}
      </div>

      {editingKey && (
        <EditModal
          dateKey={editingKey}
          store={store}
          onClose={() => setEditingKey(null)}
          onSave={(checks) => {
            setDayChecks(editingKey, checks);
            setEditingKey(null);
          }}
        />
      )}

      {toast && <div style={{ position: "fixed", right: 18, bottom: 18, background: "rgba(0,0,0,0.6)", color: "white", padding: "8px 12px", borderRadius: 10 }}>{toast}</div>}
    </div>
  );
}

/* ---------------- processStore ----------------
   - awards freezePoints when a full Mon→Sun week (all 7 days) that are within the range are all green
   - marks that week in weeksProcessed (idempotent)
   - ONLY consumes freezePoints when auto-applying to earliest missed past day(s)
   - this function never resets freezePoints to 0 or clears weeksProcessed
-------------------------------------------------*/
function processStore(sRaw, opts = {}) {
  const { verbose = false, showToast = null, forceLog = false } = opts;
  const s = sRaw || { days: {}, freezePoints: 0, weeksProcessed: {} };
  let changed = false;

  // defensive initialization
  s.days = s.days || {};
  s.weeksProcessed = s.weeksProcessed || {};
  s.freezePoints = Number.isFinite(s.freezePoints) ? Math.max(0, s.freezePoints) : 0;

  // ensure days exist for full range
  const allDays = eachDayArrayLocal(RANGE_START, RANGE_END).map((d) => isoKey(d));
  for (const k of allDays) {
    if (!s.days[k]) {
      s.days[k] = defaultDay();
      changed = true;
    }
  }

  // compute week starts (mon) - we'll examine each Mon..Sun block
  const getWeekStartDates = (start, end) => {
    const arr = [];
    const s0 = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (s0.getDay() !== 1) s0.setDate(s0.getDate() - 1);
    for (let d = new Date(s0); d <= end; d.setDate(d.getDate() + 7)) arr.push(new Date(d));
    return arr;
  };
  const weekStarts = getWeekStartDates(RANGE_START, RANGE_END);

  if (verbose || forceLog) console.log("processStore: evaluating week starts:", weekStarts.map(w => isoKey(w)));

  // Award freezes only for weeks fully inside range and not yet processed
  for (const ws of weekStarts) {
    const wkKey = isoKey(ws);
    // Build the week days Mon..Sun
    const weekDates = eachDayArrayLocal(ws, new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6));
    // Filter to those inside our range
    const inRangeDays = weekDates.filter((d) => {
      const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const sdt = new Date(RANGE_START.getFullYear(), RANGE_START.getMonth(), RANGE_START.getDate());
      const edt = new Date(RANGE_END.getFullYear(), RANGE_END.getMonth(), RANGE_END.getDate(), 23, 59, 59);
      return dt >= sdt && dt <= edt;
    });

    // Only eligible if all 7 days are within the range
    if (inRangeDays.length < 7) {
      if (verbose || forceLog) console.log(`Week ${wkKey} skipped (not fully inside range): ${inRangeDays.length}/7 days inside`);
      continue;
    }

    // Skip if already processed
    if (s.weeksProcessed && s.weeksProcessed[wkKey]) {
      if (verbose || forceLog) console.log(`Week ${wkKey} already processed. skip.`);
      continue;
    }

    // Check if all days are green (or freezeApplied)
    const allGreen = inRangeDays.every((d) => {
      const k = isoKey(d);
      const dd = s.days[k] || defaultDay();
      return (dd.checks && dd.checks.every(Boolean)) || dd.freezeApplied;
    });

    if (allGreen) {
      // award freeze — important: only increment, never decrement here
      s.freezePoints = (s.freezePoints || 0) + 1;
      s.weeksProcessed[wkKey] = true;
      changed = true;
      if (verbose || forceLog) console.log("Awarded freeze for week starting", wkKey, " — total freezePoints:", s.freezePoints);
      if (showToast) showToast(`+1 freeze (week ${wkKey})`);
    } else {
      if (verbose || forceLog) {
        const statuses = inRangeDays.map(d => {
          const k = isoKey(d);
          const dd = s.days[k] || defaultDay();
          const pct = (dd.checks.filter(Boolean).length / 4) * 100;
          return `${k}:${Math.round(pct)}%`;
        });
        console.log(`Week ${wkKey} not green — statuses:`, statuses.join(" | "));
      }
    }
  }

  // Auto-apply freezePoints to earliest missed past days (consume freezePoints)
  // ONLY operate on days strictly before today
  const today = new Date(); // local
  for (const k of allDays) {
    const d = parseKey(k);
    if (d >= today) break; // only past days
    const dd = s.days[k] || defaultDay();
    const allChecked = (dd.checks && dd.checks.every(Boolean)) || dd.freezeApplied;
    if (!allChecked && (s.freezePoints || 0) > 0 && !dd.freezeApplied) {
      // consume one freeze point and mark this day green via freeze
      dd.checks = [true, true, true, true];
      dd.freezeApplied = true;
      s.freezePoints = Math.max(0, s.freezePoints - 1);
      changed = true;
      if (verbose || forceLog) console.log("Auto-applied freeze to", k, " — remaining freezePoints:", s.freezePoints);
      if (showToast) showToast(`Auto-applied freeze to ${k}`);
      // continue to next missed past day if still have freezePoints
    }
  }

  // DO NOT reset freezePoints or weeksProcessed anywhere — that's the core invariant
  return { store: s, changed };
}

/* ---------------- WEEKLY VIEW ---------------- */
function WeeklyView({ daysList, store, toggleCheck, onEdit }) {
  const today = new Date();
  const monday = new Date(today);
  const day = monday.getDay();
  const diff = (day + 6) % 7;
  monday.setDate(monday.getDate() - diff);
  const weekDates = eachDayArrayLocal(monday, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6));

  return (
    <div>
      <div className="week-row">
        {weekDates.map((d) => {
          const k = isoKey(d);
          const dd = (store.days && store.days[k]) || defaultDay();
          const pct = (dd.checks.filter(Boolean).length / 4) * 100;
          const bg = pct >= 100 ? "#22c55e" : pct >= 75 ? "#f59e0b" : pct >= 50 ? "#fb923c" : pct >= 25 ? "#ef4444" : "#374151";
          return (
            <div
              key={k}
              title={`${k} — ${Math.round(pct)}%`}
              className="week-day"
              style={{ background: bg }}
              onClick={() => onEdit(k)}
            >
              {d.getDate()}
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 10 }}>
        {["GYM", "DSA", "CTS", "NNY"].map((label, i) => {
          let count = 0;
          weekDates.forEach((d) => {
            const k = isoKey(d);
            if (store.days && store.days[k] && store.days[k].checks[i]) count++;
          });
          return (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, background: "rgba(255,255,255,0.02)", borderRadius: 8, marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 10, height: 10, borderRadius: 6, background: count >= 7 ? "#22c55e" : count >= 4 ? "#fb923c" : "#94a3b8" }} />
                <div style={{ fontWeight: 600 }}>{label}</div>
              </div>
              <div style={{ fontSize: 12, color: "#94a3b8" }}>{count}/7 days this week</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- YEARLY VIEW ---------------- */
function YearlyView({ daysList, store, onEdit }) {
  function buildMonthWeeks(year, month) {
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const firstDayIndex = (firstOfMonth.getDay() + 6) % 7; // monday-based
    const daysInMonth = lastOfMonth.getDate();
    const cells = [];
    for (let i = 0; i < firstDayIndex; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  const startYear = RANGE_START.getFullYear();
  const startMonth = RANGE_START.getMonth();
  const endYear = RANGE_END.getFullYear();
  const endMonth = RANGE_END.getMonth();
  const months = [];
  let y = startYear,
    m = startMonth;
  while (y < endYear || (y === endYear && m <= endMonth)) {
    months.push({ y, m });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }

  const inRange = (d) => {
    if (!d) return false;
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const s = new Date(RANGE_START.getFullYear(), RANGE_START.getMonth(), RANGE_START.getDate());
    const e = new Date(RANGE_END.getFullYear(), RANGE_END.getMonth(), RANGE_END.getDate(), 23, 59, 59);
    return t >= s && t <= e;
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
      {months.map(({ y, m }) => {
        const weeks = buildMonthWeeks(y, m);
        return (
          <div key={`${y}-${m}`} className="small-month month-row">
            <div className="month-title">{new Date(y, m, 1).toLocaleString(undefined, { month: "long", year: "numeric" })}</div>
            <div className="month-weekday-headers">
              <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div><div>Sun</div>
            </div>

            <div className="month-grid">
              {weeks.flat().map((cell, idx) => {
                if (!cell) return <div key={idx} className="month-day muted" />;
                const k = isoKey(cell);
                const dd = (store.days && store.days[k]) || defaultDay();
                const pct = (dd.checks.filter(Boolean).length / 4) * 100;
                if (!inRange(cell)) {
                  return (
                    <div key={idx} className="month-day muted" title={k}>
                      {cell.getDate()}
                    </div>
                  );
                }
                const bg = pct >= 100 ? "#22c55e" : pct >= 75 ? "#f59e0b" : pct >= 50 ? "#fb923c" : pct >= 25 ? "#ef4444" : "rgba(255,255,255,0.02)";
                const color = pct >= 25 ? "#071025" : "#94a3b8";
                return (
                  <div
                    key={idx}
                    title={`${k} — ${Math.round(pct)}%`}
                    className="month-day"
                    style={{ background: bg, color, cursor: "pointer" }}
                    onClick={() => onEdit(k)}
                  >
                    {cell.getDate()}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- EDIT MODAL ---------------- */
function EditModal({ dateKey, store, onClose, onSave }) {
  const initial = (store.days && store.days[dateKey] && store.days[dateKey].checks) || [false, false, false, false];
  const [checks, setChecks] = useState(initial);

  useEffect(() => {
    setChecks(initial);
  }, [dateKey]);

  function toggle(i) {
    const c = checks.slice();
    c[i] = !c[i];
    setChecks(c);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{dateKey}</h3>
        <div style={{ marginBottom: 8 }}>
          <div className="check-row">
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={checks[0]} onChange={() => toggle(0)} />GYM</label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={checks[1]} onChange={() => toggle(1)} />DSA</label>
          </div>
          <div className="check-row">
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={checks[2]} onChange={() => toggle(2)} />CTS</label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={checks[3]} onChange={() => toggle(3)} />NNY</label>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button onClick={onClose} style={{ padding: "6px 10px", borderRadius: 8 }}>Cancel</button>
          <button onClick={() => onSave(checks)} style={{ padding: "6px 10px", borderRadius: 8, background: "#2563eb", color: "white" }}>Save</button>
        </div>
      </div>
    </div>
  );
}
