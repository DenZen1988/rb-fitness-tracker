import { apiFetch } from "../api.js";
import { renderBandStacker } from "./bandStacker.js";
import { icon } from "../icons.js";

export function renderManual(container, state, reloadAll, notify) {
  const { exercises, workouts, bands = [] } = state;
  const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const today = new Date().toISOString().split("T")[0];

  container.innerHTML = `
    <div class="card">
      <h2 class="heading-with-icon">${icon("log")} Manual Workout Entry</h2>
      ${
        exercises.length === 0
          ? `<p style="color:var(--text-secondary);">Add exercises in the Library tab before logging workouts.</p>`
          : `
        <form id="manual-log-form">
          <div class="grid-2">
            <div class="form-group">
              <label for="man-exercise">Exercise</label>
              <select id="man-exercise" required>
                ${exercises.map((e) => `<option value="${e.id}">${e.name}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label for="man-date">Date</label>
              <input type="date" id="man-date" value="${today}" required />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label for="man-sets">Sets</label>
              <input type="number" id="man-sets" value="3" min="1" required />
            </div>
            <div class="form-group">
              <label for="man-reps">Reps (per set)</label>
              <input type="number" id="man-reps" value="12" min="1" required />
            </div>
          </div>

          <div class="form-group">
            <label>Band / Resistance Used</label>
            <div id="man-band-stacker"></div>
          </div>

          <div class="form-group">
            <label for="man-notes">Notes (optional)</label>
            <input type="text" id="man-notes" placeholder="Felt strong, slow eccentric..." />
          </div>

          <button type="submit" class="btn btn-primary btn-block">${icon("save")} Save Workout Entry</button>
        </form>
      `
      }
    </div>

    <div class="card">
      <h2 class="heading-with-icon">${icon("calendar")} Workout History</h2>
      <div class="item-list" id="workout-history-list">
        ${
          workouts.length === 0
            ? `<p style="color:var(--text-secondary);">No workouts logged yet.</p>`
            : workouts
                .map((w) => {
                  const exName = exMap[w.exercise_id]?.name || "Unknown Exercise";
                  const durationBadge =
                    w.mode === "live" && w.duration_seconds
                      ? `<span class="badge">${w.duration_seconds}s</span>`
                      : "";
                  const bandBadge = w.band_used ? `<span class="badge">${w.band_used}</span>` : "";
                  const prBadge = w.is_pr
                    ? `<span class="pr-badge" title="Personal Record">${icon("trophy")} PR</span>`
                    : "";
                  return `
                    <div class="list-item">
                      <div class="list-item-info">
                        <div class="list-item-title" style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                          <span>${exName} — ${w.sets} × ${w.reps} reps</span>
                          ${prBadge}
                        </div>
                        <div class="list-item-meta">
                          ${w.date} · ${bandBadge}${durationBadge}
                          ${w.notes ? `<div style="margin-top:0.2rem;">"${w.notes}"</div>` : ""}
                        </div>
                      </div>
                      <button class="btn btn-danger btn-sm del-log-btn" data-id="${w.id}">${icon("close")}</button>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;

  const form = container.querySelector("#manual-log-form");
  if (form) {
    const exSelect = container.querySelector("#man-exercise");
    const bandStacker = renderBandStacker(container.querySelector("#man-band-stacker"), bands);

    const syncBand = () => {
      const ex = exercises.find((e) => String(e.id) === exSelect.value);
      bandStacker.setFromDefault(ex ? ex.default_band : "");
    };
    exSelect.addEventListener("change", syncBand);
    syncBand();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch("/api/workouts/", {
          method: "POST",
          body: {
            exercise_id: Number(exSelect.value),
            date: container.querySelector("#man-date").value,
            sets: Number(container.querySelector("#man-sets").value),
            reps: Number(container.querySelector("#man-reps").value),
            band_used: bandStacker.getValue(),
            duration_seconds: 0,
            mode: "manual",
            notes: container.querySelector("#man-notes").value.trim(),
          },
        });
        const savedLog = await res.json();
        notify(savedLog.is_pr ? "NEW PR! Workout logged!" : "Workout logged!");
        await reloadAll();
      } catch (err) {
        notify(err.message);
      }
    });
  }

  container.querySelectorAll(".del-log-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await apiFetch(`/api/workouts/${btn.dataset.id}`, { method: "DELETE" });
      notify("Entry deleted");
      await reloadAll();
    });
  });
}
