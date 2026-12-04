import { apiFetch } from "../api.js";
import { icon } from "../icons.js";

let selectedChartExId = null;

export async function renderStats(container, state) {
  const { exercises = [] } = state;

  container.innerHTML = `<div class="card"><p style="color:var(--text-secondary);">Loading workout stats...</p></div>`;

  let statsData;
  try {
    const res = await apiFetch("/api/stats/overview");
    statsData = await res.json();
  } catch (err) {
    container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    return;
  }

  const { summary, last_28_days, category_breakdown, exercise_history } = statsData;
  const maxCatReps = category_breakdown.length ? category_breakdown[0].total_reps : 1;

  if (!selectedChartExId && exercises.length > 0) {
    const withData = exercises.find((e) => (exercise_history[e.id] || []).length > 0);
    selectedChartExId = withData ? withData.id : exercises[0].id;
  }

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-value" style="display:flex; align-items:center; justify-content:center; gap:0.3rem;">
          ${icon("flame", "icon-lg")} ${summary.current_streak}d
        </div>
        <div class="kpi-label">Current Streak</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-value" style="display:flex; align-items:center; justify-content:center; gap:0.3rem;">
          ${icon("trophy", "icon-lg")} ${summary.longest_streak}d
        </div>
        <div class="kpi-label">Best Streak</div>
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
        <div class="kpi-label">Total Reps Logged</div>
      </div>
    </div>

    <div class="card">
      <h2 class="heading-with-icon">${icon("calendar")} 28-Day Consistency (${summary.total_workouts} active day${summary.total_workouts === 1 ? "" : "s"} total)</h2>
      <div class="heatmap-grid">
        ${last_28_days
          .map((d) => {
            let lvl = "";
            if (d.sets >= 8) lvl = "lvl-3";
            else if (d.sets >= 4) lvl = "lvl-2";
            else if (d.sets >= 1) lvl = "lvl-1";
            const dayNum = d.date.slice(8, 10);
            return `
              <div class="heatmap-cell ${lvl}" title="${d.date}: ${d.sets} sets, ${d.reps} reps">
                <span>${dayNum}</span>
                <span style="font-size:0.62rem;">${d.sets > 0 ? `${d.sets}s` : d.weekday}</span>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>

    <div class="card">
      <h2 class="heading-with-icon">${icon("stats")} Exercise & Band Progression</h2>
      ${
        exercises.length === 0
          ? `<p style="color:var(--text-secondary);">Add exercises and log sets to see progression charts.</p>`
          : `
        <div class="form-group">
          <label for="stats-ex-select">Select Exercise</label>
          <select id="stats-ex-select">
            ${exercises
              .map(
                (e) =>
                  `<option value="${e.id}" ${Number(selectedChartExId) === e.id ? "selected" : ""}>${e.name}</option>`
              )
              .join("")}
          </select>
        </div>
        <div id="ex-progression-area"></div>
      `
      }
    </div>

    <div class="card">
      <h2 class="heading-with-icon">${icon("folder")} Volume by Category</h2>
      ${
        category_breakdown.length === 0
          ? `<p style="color:var(--text-secondary);">No workout data yet.</p>`
          : category_breakdown
              .map((c) => {
                const pct = Math.round((c.total_reps / maxCatReps) * 100);
                return `
                  <div class="bar-row">
                    <div class="bar-header">
                      <span>${c.category}</span>
                      <span>${c.total_reps} reps</span>
                    </div>
                    <div class="bar-track">
                      <div class="bar-fill" style="width: ${pct}%;"></div>
                    </div>
                  </div>
                `;
              })
              .join("")
      }
    </div>
  `;

  const exSelect = container.querySelector("#stats-ex-select");
  const progArea = container.querySelector("#ex-progression-area");

  function renderExerciseProgression() {
    if (!exSelect || !progArea) return;
    selectedChartExId = Number(exSelect.value);
    const entries = (exercise_history[selectedChartExId] || []).slice(-10);

    if (entries.length === 0) {
      progArea.innerHTML = `<p style="color:var(--text-secondary);">No logs yet for this exercise.</p>`;
      return;
    }

    const useResistance = entries.some((e) => e.max_resistance > 0);
    const maxMetric = Math.max(
      1,
      ...entries.map((e) => (useResistance ? e.max_resistance : e.total_reps))
    );

    progArea.innerHTML = `
      <div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.5rem;">
        Showing last ${entries.length} entries (${useResistance ? "Peak Band Resistance" : "Total Reps per Entry"})
      </div>
      <div class="prog-chart">
        ${entries
          .map((e) => {
            const val = useResistance ? e.max_resistance : e.total_reps;
            const heightPct = Math.max(10, Math.round((val / maxMetric) * 100));
            return `
              <div class="prog-col" title="${e.date}: ${e.sets}×${e.reps} reps ${e.band_used ? `(${e.band_used})` : ""}">
                <div class="prog-val">${val}</div>
                <div class="prog-bar" style="height:${heightPct}%;"></div>
                <div class="prog-date">${e.date.slice(5)}</div>
              </div>
            `;
          })
          .join("")}
      </div>
      <div class="item-list" style="margin-top:0.85rem;">
        ${entries
          .slice()
          .reverse()
          .slice(0, 4)
          .map(
            (e) => `
          <div class="list-item" style="padding:0.55rem 0.8rem;">
            <span style="font-size:0.85rem;"><strong>${e.sets} × ${e.reps} reps</strong> ${e.band_used ? `· ${e.band_used}` : ""}</span>
            <span style="font-size:0.8rem; color:var(--text-secondary);">${e.date}</span>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  if (exSelect) {
    exSelect.addEventListener("change", renderExerciseProgression);
    renderExerciseProgression();
  }
}
