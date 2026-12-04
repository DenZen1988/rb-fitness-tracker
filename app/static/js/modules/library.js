import { apiFetch } from "../api.js";
import { renderBandStacker } from "./bandStacker.js";
import { icon } from "../icons.js";

const COLOR_PRESETS = [
  { label: "Orange", hex: "#f97316" },
  { label: "Yellow", hex: "#eab308" },
  { label: "Red", hex: "#ef4444" },
  { label: "Green", hex: "#22c55e" },
  { label: "Blue", hex: "#3b82f6" },
  { label: "Black", hex: "#27272a" },
  { label: "Purple", hex: "#a855f7" },
];

let editingExerciseId = null;
let expandedHistoryIds = new Set();

export function renderLibrary(container, state, reloadAll, notify) {
  const { categories, exercises, bands = [], workouts = [] } = state;
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  container.innerHTML = `
    <div class="card">
      <h2 class="heading-with-icon">${icon("band")} My Resistance Bands (${bands.length})</h2>
      <form id="add-band-form">
        <div class="grid-2">
          <div class="form-group">
            <label for="band-name">Band Name</label>
            <input type="text" id="band-name" placeholder="e.g., Orange Band, Light Yellow" required />
          </div>
          <div class="form-group">
            <label for="band-color">Color</label>
            <select id="band-color">
              ${COLOR_PRESETS.map((c) => `<option value="${c.hex}">${c.label}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="band-resistance">Resistance</label>
          <div style="display:flex; gap:0.5rem;">
            <input type="text" inputmode="decimal" id="band-resistance" placeholder="e.g., 13,6" required />
            <select id="band-unit" style="width:90px;">
              <option value="kg">kg</option>
              <option value="lbs">lbs</option>
            </select>
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-block">${icon("plus")} Add Band to Kit</button>
      </form>

      <div class="item-list" style="margin-top: 1rem;">
        ${
          bands.length === 0
            ? `<p style="color:var(--text-secondary);">No bands added yet. Add your bands above to tap-stack them in workouts!</p>`
            : bands
                .map(
                  (b) => `
                <div class="list-item">
                  <div class="list-item-info" style="display:flex; align-items:center; gap:0.65rem;">
                    <span class="band-dot" style="background-color:${b.color}; width:16px; height:16px;"></span>
                    <div>
                      <div class="list-item-title">${b.name}</div>
                      <div class="list-item-meta">${b.resistance} ${b.unit}</div>
                    </div>
                  </div>
                  <button type="button" class="btn btn-danger btn-sm del-band-btn" data-id="${b.id}">${icon("trash")}</button>
                </div>
              `
                )
                .join("")
        }
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2 class="heading-with-icon">${icon("folder")} Add Category</h2>
        <form id="add-cat-form">
          <div class="form-group">
            <label for="cat-name">Category Name</label>
            <input type="text" id="cat-name" placeholder="e.g., Upper Body, Legs, Core" required />
          </div>
          <button type="submit" class="btn btn-primary btn-block">${icon("plus")} Add Category</button>
        </form>
      </div>

      <div class="card">
        <h2 class="heading-with-icon">${icon("dumbbell")} Add Exercise</h2>
        ${
          categories.length === 0
            ? `<p style="color:var(--text-secondary);">Create a category first to add exercises.</p>`
            : `
          <form id="add-ex-form">
            <div class="form-group">
              <label for="ex-cat">Category</label>
              <select id="ex-cat" required>
                ${categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label for="ex-name">Exercise Name</label>
              <input type="text" id="ex-name" placeholder="e.g., Banded Face Pulls" required />
            </div>
            <div class="form-group">
              <label>Default Band (optional)</label>
              <div id="add-ex-band-stacker"></div>
            </div>
            <div class="form-group">
              <label for="ex-notes">Anchor Setup & Form Cues (optional)</label>
              <input type="text" id="ex-notes" placeholder="e.g., High door anchor, keep elbows tucked" />
            </div>
            <button type="submit" class="btn btn-primary btn-block">${icon("plus")} Add Exercise</button>
          </form>
        `
        }
      </div>
    </div>

    <div class="card">
      <h2 class="heading-with-icon">${icon("folder")} Your Categories (${categories.length})</h2>
      <div class="item-list">
        ${
          categories.length === 0
            ? `<p style="color:var(--text-secondary);">No categories yet.</p>`
            : categories
                .map(
                  (c) => `
                <div class="list-item">
                  <div class="list-item-title">${c.name}</div>
                  <button type="button" class="btn btn-danger btn-sm del-cat-btn" data-id="${c.id}">${icon("trash")}</button>
                </div>
              `
                )
                .join("")
        }
      </div>
    </div>

    <div class="card">
      <h2 class="heading-with-icon">${icon("dumbbell")} Your Exercises (${exercises.length})</h2>
      <div class="item-list">
        ${
          exercises.length === 0
            ? `<p style="color:var(--text-secondary);">No exercises yet.</p>`
            : exercises
                .map((e) => {
                  const isEditing = editingExerciseId === e.id;
                  const isHistoryOpen = expandedHistoryIds.has(e.id);
                  const exLogs = workouts.filter((w) => w.exercise_id === e.id);
                  const maxReps = exLogs.length ? Math.max(...exLogs.map((l) => l.reps)) : 0;

                  if (isEditing) {
                    return `
                      <div class="list-item" style="flex-direction:column; align-items:stretch; border-color:var(--accent);">
                        <div style="font-weight:700; margin-bottom:0.75rem; color:var(--accent); display:flex; align-items:center; gap:0.4rem;">
                          ${icon("edit")} Editing: ${e.name}
                        </div>
                        <form class="edit-ex-form" data-id="${e.id}">
                          <div class="grid-2">
                            <div class="form-group">
                              <label>Category</label>
                              <select class="edit-ex-cat" required>
                                ${categories
                                  .map(
                                    (c) =>
                                      `<option value="${c.id}" ${c.id === e.category_id ? "selected" : ""}>${c.name}</option>`
                                  )
                                  .join("")}
                              </select>
                            </div>
                            <div class="form-group">
                              <label>Exercise Name</label>
                              <input type="text" class="edit-ex-name" value="${e.name}" required />
                            </div>
                          </div>
                          <div class="form-group">
                            <label>Default Band</label>
                            <div class="edit-ex-band-slot" data-id="${e.id}"></div>
                          </div>
                          <div class="form-group">
                            <label>Anchor Setup & Form Cues</label>
                            <input type="text" class="edit-ex-notes" value="${e.notes || ""}" placeholder="Anchor height, grip width..." />
                          </div>
                          <div style="display:flex; gap:0.5rem;">
                            <button type="submit" class="btn btn-primary btn-sm">${icon("save")} Save Changes</button>
                            <button type="button" class="btn btn-secondary btn-sm cancel-edit-ex-btn">Cancel</button>
                          </div>
                        </form>
                      </div>
                    `;
                  }

                  return `
                    <div class="list-item" style="flex-direction:column; align-items:stretch;">
                      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                        <div class="list-item-info">
                          <div class="list-item-title">${e.name}</div>
                          <div class="list-item-meta">
                            <span class="badge">${catMap[e.category_id] || "Uncategorized"}</span>
                            ${e.default_band ? `<span class="badge">${e.default_band}</span>` : ""}
                            <span class="badge">${exLogs.length} log${exLogs.length === 1 ? "" : "s"}</span>
                          </div>
                          ${e.notes ? `<div class="list-item-meta" style="margin-top:0.25rem;">${e.notes}</div>` : ""}
                        </div>

                        <div style="display:flex; gap:0.4rem;">
                          <button type="button" class="btn btn-secondary btn-sm toggle-ex-history-btn" data-id="${e.id}">
                            ${icon("stats")} ${isHistoryOpen ? "Hide" : "Sets"}
                          </button>
                          <button type="button" class="btn btn-secondary btn-sm edit-ex-btn" data-id="${e.id}">
                            ${icon("edit")}
                          </button>
                          <button type="button" class="btn btn-danger btn-sm del-ex-btn" data-id="${e.id}">
                            ${icon("trash")}
                          </button>
                        </div>
                      </div>

                      ${
                        isHistoryOpen
                          ? `
                        <div style="margin-top:0.75rem; padding-top:0.75rem; border-top:1px solid var(--border-color);">
                          ${
                            exLogs.length === 0
                              ? `<p class="list-item-meta">No sets recorded for this exercise yet.</p>`
                              : `
                            <div style="font-size:0.8rem; font-weight:700; color:var(--accent); margin-bottom:0.5rem;">
                              Best Set: ${maxReps} reps · Total Entries: ${exLogs.length}
                            </div>
                            <div style="display:flex; flex-direction:column; gap:0.35rem; max-height:220px; overflow-y:auto;">
                              ${exLogs
                                .map(
                                  (l) => `
                                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.85rem; padding:0.4rem 0.6rem; background:var(--bg-surface); border-radius:6px;">
                                  <span style="display:inline-flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                                    <strong>${l.sets} × ${l.reps} reps</strong>${l.band_used ? `· ${l.band_used}` : ""}
                                    ${l.is_pr ? `<span class="pr-badge" title="Personal Record">${icon("trophy")} PR</span>` : ""}
                                  </span>
                                  <span style="color:var(--text-secondary);">${l.date}${l.mode === "live" && l.duration_seconds ? ` (${l.duration_seconds}s)` : ""}</span>
                                </div>
                              `
                                )
                                .join("")}
                            </div>
                          `
                          }
                        </div>
                      `
                          : ""
                      }
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;

  let addExBandStacker = null;
  const addExSlot = container.querySelector("#add-ex-band-stacker");
  if (addExSlot) {
    addExBandStacker = renderBandStacker(addExSlot, bands);
  }

  let editExBandStacker = null;
  const editExSlot = container.querySelector(".edit-ex-band-slot");
  if (editExSlot) {
    const exObj = exercises.find((item) => item.id === editingExerciseId);
    editExBandStacker = renderBandStacker(editExSlot, bands, exObj ? exObj.default_band : "");
  }

  container.querySelector("#add-band-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawRes = container.querySelector("#band-resistance").value.trim().replace(",", ".");
    const parsedRes = parseFloat(rawRes);
    if (isNaN(parsedRes) || parsedRes < 0) {
      notify("Please enter a valid resistance number (e.g., 13.6)");
      return;
    }

    try {
      await apiFetch("/api/bands/", {
        method: "POST",
        body: {
          name: container.querySelector("#band-name").value.trim(),
          color: container.querySelector("#band-color").value,
          resistance: parsedRes,
          unit: container.querySelector("#band-unit").value,
        },
      });
      notify("Band added to kit!");
      await reloadAll();
    } catch (err) {
      notify(err.message);
    }
  });

  container.querySelectorAll(".del-band-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await apiFetch(`/api/bands/${btn.dataset.id}`, { method: "DELETE" });
      notify("Band removed");
      await reloadAll();
    });
  });

  container.querySelector("#add-cat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = container.querySelector("#cat-name").value.trim();
    try {
      await apiFetch("/api/categories/", { method: "POST", body: { name } });
      notify(`Category "${name}" added!`); await reloadAll(); } catch (err) { notify(err.message); } });  const exForm = container.querySelector("#add-ex-form"); if (exForm) { exForm.addEventListener("submit", async (e) => { e.preventDefault(); try { await apiFetch("/api/exercises/", { method: "POST", body: { category_id: Number(container.querySelector("#ex-cat").value), name: container.querySelector("#ex-name").value.trim(), default_band: addExBandStacker ? addExBandStacker.getValue() : "", notes: container.querySelector("#ex-notes").value.trim(), }, }); notify("Exercise added!"); await reloadAll(); } catch (err) { notify(err.message); } }); }  container.querySelectorAll(".toggle-ex-history-btn").forEach((btn) => { btn.addEventListener("click", () => { const id = Number(btn.dataset.id); if (expandedHistoryIds.has(id)) { expandedHistoryIds.delete(id); } else { expandedHistoryIds.add(id); } renderLibrary(container, state, reloadAll, notify); }); });  container.querySelectorAll(".edit-ex-btn").forEach((btn) => { btn.addEventListener("click", () => { editingExerciseId = Number(btn.dataset.id); renderLibrary(container, state, reloadAll, notify); }); });  const cancelEditBtn = container.querySelector(".cancel-edit-ex-btn"); if (cancelEditBtn) { cancelEditBtn.addEventListener("click", () => { editingExerciseId = null; renderLibrary(container, state, reloadAll, notify); }); }  const editExForm = container.querySelector(".edit-ex-form"); if (editExForm) { editExForm.addEventListener("submit", async (e) => { e.preventDefault(); const id = editExForm.dataset.id; try { await apiFetch(`/api/exercises/${id}`, {
          method: "PUT",
          body: {
            category_id: Number(editExForm.querySelector(".edit-ex-cat").value),
            name: editExForm.querySelector(".edit-ex-name").value.trim(),
            default_band: editExBandStacker ? editExBandStacker.getValue() : "",
            notes: editExForm.querySelector(".edit-ex-notes").value.trim(),
          },
        });
        editingExerciseId = null;
        notify("Exercise updated!");
        await reloadAll();
      } catch (err) {
        notify(err.message);
      }
    });
  }

  container.querySelectorAll(".del-cat-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this category and all its exercises/logs?")) return;
      await apiFetch(`/api/categories/${btn.dataset.id}`, { method: "DELETE" }); notify("Category deleted"); await reloadAll(); }); });  container.querySelectorAll(".del-ex-btn").forEach((btn) => { btn.addEventListener("click", async () => { if (!confirm("Delete this exercise and its workout logs?")) return; await apiFetch(`/api/exercises/${btn.dataset.id}`, { method: "DELETE" });
      notify("Exercise deleted");
      await reloadAll();
    });
  });
}
