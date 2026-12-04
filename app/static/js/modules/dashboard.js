import { apiFetch } from "../api.js";
import { icon } from "../icons.js";

export async function renderDashboard(container, state, switchTab, startGuidedRoutine) {
  const { user, exercises = [], workouts = [], routines = [] } = state;
  const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));

  container.innerHTML = `<div class="card"><p style="color:var(--text-secondary);">Loading dashboard...</p></div>`;

  let statsData = null;
  try {
    const res = await apiFetch("/api/stats/overview");
    statsData = await res.json();
  } catch (err) {
    console.warn("Could not load overview stats:", err);
  }

  const summary = statsData?.summary || {
    current_streak: 0,
    longest_streak: 0,
    workouts_this_week: 0,
    total_reps: 0,
    total_workouts: 0,
  };
  const last7Days = (statsData?.last_28_days || []).slice(-7);
  const max7DayReps = Math.max(1, ...last7Days.map((d) => d.reps));
  const categoryBreakdown = (statsData?.category_breakdown || []).slice(0, 4);
  const maxCatReps = categoryBreakdown.length ? Math.max(1, categoryBreakdown[0].total_reps) : 1;
  const recentLogs = workouts.slice(0, 4);

  container.innerHTML = `
    <div class="card" style="border-color: var(--accent);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap;">
        <div>
          <div style="font-size:0.78rem; font-weight:700; text-transform:uppercase; color:var(--accent); letter-spacing:0.5px;">
            Welcome back, ${user?.username || "Athlete"}
          </div>
          <h2 style="margin:0.2rem 0 0.35rem; font-size:1.35rem;">Ready for your next band session?</h2>
          <p style="color:var(--text-secondary); font-size:0.88rem; margin:0;">
            ${
              summary.current_streak > 0
                ? `You're on a ${summary.current_streak}-day streak. Keep the momentum going!`
                : `Jump straight into a live set or launch one of your routines.`
            }
          </p>
        </div>

        <button type="button" id="dash-start-live-btn" class="btn btn-primary btn-lg">
          ${icon("play")} Open Live Tracker
        </button>
      </div>

      ${
        routines.length > 0
          ? `
        <div style="margin-top:1rem; padding-top:0.85rem; border-top:1px solid var(--border-color);">
          <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-secondary); margin-bottom:0.5rem;">
            Quick-Start a Routine
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
            ${routines
              .map(
                (r) => `
              <button type="button" class="btn btn-secondary btn-sm dash-routine-btn" data-id="${r.id}">
                ${icon("routines")} ${r.name}
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      `
          : ""
      }
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-value" style="display:flex; align-items:center; justify-content:center; gap:0.3rem;">
          ${icon("flame", "icon-lg")} ${summary.current_streak}d
        </div>
        <div class="kpi-label">Current Streak</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-value" style="display:flex; align-items:center; justify-content:center; gap:0.3rem;">
          ${icon("calendar", "icon-lg")} ${summary.workouts_this_week}/7
        </div>
        <div class="kpi-label">This Week</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-value" style="display:flex; align-items:center; justify-content:center; gap:0.3rem;">
          ${icon("dumbbell", "icon-lg")} ${summary.total_reps}
        </div>
        <div class="kpi-label">Total Reps</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-value" style="display:flex; align-items:center; justify-content:center; gap:0.3rem;">
          ${icon("trophy", "icon-lg")} ${summary.total_workouts}
        </div>
        <div class="kpi-label">Active Days</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2 class="heading-with-icon">${icon("stats")} Last 7 Days Volume (Reps)</h2>
        ${
          last7Days.length === 0
            ? `<p style="color:var(--text-secondary);">Log a set to see your 7-day volume chart.</p>`
            : `
          <div class="prog-chart" style="height:140px;">
            ${last7Days
              .map((d) => {
                const heightPct = d.reps > 0 ? Math.max(12, Math.round((d.reps / max7DayReps) * 100)) : 4;
                const barOpacity = d.reps > 0 ? "1" : "0.2";
                return `
                  <div class="prog-col" title="${d.date}: ${d.sets} sets, ${d.reps} reps">
                    <div class="prog-val" style="color:${d.reps > 0 ? "var(--text-primary)" : "var(--text-secondary)"};">
                      ${d.reps > 0 ? d.reps : "0"}
                    </div>
                    <div class="prog-bar" style="height:${heightPct}%; opacity:${barOpacity};"></div>
                    <div class="prog-date">${d.weekday}</div>
                  </div>
                `;
              })
              .join("")}
          </div>
        `
        }
      </div>

      <div class="card">
        <h2 class="heading-with-icon">${icon("folder")} Focus by Category</h2>
        ${
          categoryBreakdown.length === 0
            ? `<p style="color:var(--text-secondary);">No category volume recorded yet.</p>`
            : categoryBreakdown
                .map((c) => {
                  const pct = Math.round((c.total_reps / maxCatReps) * 100);
                  return `
                    <div class="bar-row">
                      <div class="bar-header">
                        <span>${c.category}</span>
                        <span>${c.total_reps} reps</span>
                      </div>
                      <div class="bar-track">
                        <div class="bar-fill" style="width:${pct}%;"></div>
                      </div>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    </div>

    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem;">
        <h2 class="heading-with-icon" style="margin-bottom:0;">${icon("log")} Recent Sets</h2>
        <button type="button" id="dash-view-history-btn" class="btn-link" style="font-size:0.85rem;">
          View Full History
        </button>
      </div>
      <div class="item-list">
        ${
          recentLogs.length === 0
            ? `<p style="color:var(--text-secondary);">No workouts logged yet. Hit <strong>Open Live Tracker</strong> above to log your first set!</p>`
            : recentLogs
                .map((w) => {
                  const exName = exMap[w.exercise_id]?.name || "Exercise";
                  const prBadge = w.is_pr
                    ? `<span class="pr-badge" title="Personal Record">${icon("trophy")} PR</span>`
                    : "";
                  return `
                    <div class="list-item" style="padding:0.65rem 0.9rem;">
                      <div>
                        <div class="list-item-title" style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                          <span>${exName} — ${w.sets} × ${w.reps} reps</span>
                          ${prBadge}
                        </div>
                        <div class="list-item-meta">${w.band_used || "No band specified"}</div>
                      </div>
                      <span style="font-size:0.8rem; color:var(--text-secondary);">${w.date}</span>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;

  container.querySelector("#dash-start-live-btn").addEventListener("click", () => {
    switchTab("tracker");
  });

  container.querySelector("#dash-view-history-btn").addEventListener("click", () => {
    switchTab("manual");
  });

  container.querySelectorAll(".dash-routine-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const routine = routines.find((r) => String(r.id) === btn.dataset.id);
      if (routine) startGuidedRoutine(routine);
    });
  });
}
