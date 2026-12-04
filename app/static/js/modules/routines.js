import { apiFetch } from "../api.js";
import { renderBandStacker } from "./bandStacker.js";
import { icon } from "../icons.js";

let draftItems = [];
let isBuilderOpen = false;
let editingRoutineId = null;
let draftName = "";
let draftDesc = "";

export function renderRoutines(container, state, reloadAll, notify, startGuidedRoutine) {
  const { exercises, routines = [], bands = [] } = state;
  const exMap = Object.fromEntries(exercises.map((e) => [e.id, e]));

  container.innerHTML = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
        <h2 class="heading-with-icon" style="margin-bottom:0;">${icon("routines")} Workout Routines (${routines.length})</h2>
        <button type="button" id="toggle-builder-btn" class="btn btn-primary btn-sm">
          ${isBuilderOpen ? `${icon("close")} Close` : `${icon("plus")} New Routine`}
        </button>
      </div>

      <div class="item-list">
        ${
          routines.length === 0
            ? `<p style="color:var(--text-secondary);">No routines created yet.</p>`
            : routines
                .map(
                  (r) => `
                <div class="list-item" style="flex-direction: column; align-items: stretch;">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                    <div>
                      <div class="list-item-title">${r.name}</div>
                      ${r.description ? `<div class="list-item-meta">${r.description}</div>` : ""}
                    </div>
                    <div style="display:flex; gap:0.4rem;">
                      <button type="button" class="btn btn-primary btn-sm start-routine-btn" data-id="${r.id}">${icon("play")} Start</button>
                      <button type="button" class="btn btn-secondary btn-sm edit-routine-btn" data-id="${r.id}">${icon("edit")} Edit</button>
                      <button type="button" class="btn btn-danger btn-sm del-routine-btn" data-id="${r.id}">${icon("trash")}</button>
                    </div>
                  </div>
                  <div class="list-item-meta" style="margin-top:0.5rem; padding-top:0.5rem; border-top:1px solid var(--border-color);">
                    ${r.items
                      .map((it, idx) => {
                        const name = exMap[it.exercise_id]?.name || "Exercise";
                        return `<div>${idx + 1}. <strong>${name}</strong> — ${it.target_sets}×${it.target_reps} ${
                          it.band_override ? `(${it.band_override})` : ""
                        }</div>`;
                      })
                      .join("")}
                  </div>
                </div>
              `
                )
                .join("")
        }
      </div>
    </div>

    <div id="routine-builder-card" class="card ${isBuilderOpen ? "" : "hidden"}">
      <h2 class="heading-with-icon">${editingRoutineId ? `${icon("edit")} Edit Routine: ${draftName}` : `${icon("plus")} Create New Routine`}</h2>
      ${
        exercises.length === 0
          ? `
        <p style="color:var(--text-secondary); margin-bottom:1rem;">
          You need at least one exercise before creating a routine.
        </p>
        <button type="button" id="routine-go-exercises-btn" class="btn btn-primary">Go to Library</button>
      `
          : `
        <form id="create-routine-form">
          <div class="grid-2">
            <div class="form-group">
              <label for="routine-name">Routine Name</label>
              <input type="text" id="routine-name" value="${draftName}" placeholder="e.g., Upper Body Push, Full Body" required />
            </div>
            <div class="form-group">
              <label for="routine-desc">Notes / Focus (optional)</label>
              <input type="text" id="routine-desc" value="${draftDesc}" placeholder="e.g., 60s rest between sets" />
            </div>
          </div>

          <div class="form-group">
            <label>Exercises in Order</label>
            <div id="routine-draft-list"></div>
            <button type="button" id="add-draft-item-btn" class="btn btn-secondary btn-sm" style="margin-top:0.4rem;">
              ${icon("plus")} Add Exercise
            </button>
          </div>

          <div style="display:flex; gap:0.5rem; margin-top:1rem;">
            <button type="submit" class="btn btn-primary btn-block">
              ${icon("save")} ${editingRoutineId ? "Update Routine" : "Save Routine Template"}
            </button>
            <button type="button" id="cancel-edit-routine-btn" class="btn btn-secondary">Cancel</button>
          </div>
        </form>
      `
      }
    </div>
  `;

  function resetDraft() {
    editingRoutineId = null;
    draftName = "";
    draftDesc = "";
    draftItems = [];
  }

  container.querySelector("#toggle-builder-btn").addEventListener("click", () => {
    if (isBuilderOpen) {
      isBuilderOpen = false;
      resetDraft();
    } else {
      resetDraft();
      if (exercises.length > 0) {
        draftItems = [
          {
            exercise_id: exercises[0].id,
            target_sets: 3,
            target_reps: 12,
            band_override: exercises[0].default_band || "",
          },
        ];
      }
      isBuilderOpen = true;
    }
    renderRoutines(container, state, reloadAll, notify, startGuidedRoutine);
  });

  const cancelEditBtn = container.querySelector("#cancel-edit-routine-btn");
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      isBuilderOpen = false;
      resetDraft();
      renderRoutines(container, state, reloadAll, notify, startGuidedRoutine);
    });
  }

  const goExBtn = container.querySelector("#routine-go-exercises-btn");
  if (goExBtn) {
    goExBtn.addEventListener("click", () => {
      document.querySelector('[data-tab="library"]').click();
    });
    return;
  }

  container.querySelectorAll(".start-routine-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const routine = routines.find((r) => String(r.id) === btn.dataset.id);
      if (routine) startGuidedRoutine(routine);
    });
  });

  container.querySelectorAll(".edit-routine-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const routine = routines.find((r) => String(r.id) === btn.dataset.id);
      if (!routine) return;
      editingRoutineId = routine.id;
      draftName = routine.name;
      draftDesc = routine.description || "";
      draftItems = routine.items.map((it) => ({
        exercise_id: it.exercise_id,
        target_sets: it.target_sets,
        target_reps: it.target_reps,
        band_override: it.band_override || "",
      }));
      isBuilderOpen = true;
      renderRoutines(container, state, reloadAll, notify, startGuidedRoutine);
      container.querySelector("#routine-builder-card").scrollIntoView({ behavior: "smooth" });
    });
  });

  container.querySelectorAll(".del-routine-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this workout routine?")) return;
      await apiFetch(`/api/routines/${btn.dataset.id}`, { method: "DELETE" });
      if (String(editingRoutineId) === btn.dataset.id) {
        resetDraft();
        isBuilderOpen = false;
      }
      notify("Routine deleted");
      await reloadAll();
    });
  });

  const draftContainer = container.querySelector("#routine-draft-list");
  if (!draftContainer) return;

  const bandStackers = [];

  function syncDraftHeaderInputs() {
    const nameEl = container.querySelector("#routine-name");
    const descEl = container.querySelector("#routine-desc");
    if (nameEl) draftName = nameEl.value;
    if (descEl) draftDesc = descEl.value;
  }

  function renderDraftRows() {
    bandStackers.length = 0;

    if (draftItems.length === 0) {
      draftContainer.innerHTML = `<p style="color:var(--text-secondary); font-size:0.88rem; margin-bottom:0.5rem;">No exercises added yet. Click <strong>+ Add Exercise</strong> below.</p>`;
      return;
    }

    draftContainer.innerHTML = draftItems
      .map(
        (item, idx) => `
        <div class="list-item" style="flex-direction:column; align-items:stretch; margin-bottom:0.65rem;">
          <div class="builder-row">
            <select class="draft-ex" data-idx="${idx}">
              ${exercises
                .map(
                  (e) =>
                    `<option value="${e.id}" ${Number(item.exercise_id) === e.id ? "selected" : ""}>${e.name}</option>`
                )
                .join("")}
            </select>
            <input type="number" class="draft-sets" data-idx="${idx}" value="${item.target_sets}" min="1" title="Sets" />
            <input type="number" class="draft-reps" data-idx="${idx}" value="${item.target_reps}" min="1" title="Reps" />
            <button type="button" class="btn btn-danger btn-sm remove-draft-btn" data-idx="${idx}" ${
              draftItems.length === 1 ? "disabled" : ""
            }>${icon("close")}</button>
          </div>
          <div class="draft-band-slot" data-idx="${idx}"></div>
        </div>
      `
      )
      .join("");

    draftContainer.querySelectorAll(".draft-band-slot").forEach((slot) => {
      const idx = Number(slot.dataset.idx);
      const stacker = renderBandStacker(slot, bands, draftItems[idx].band_override);
      bandStackers[idx] = stacker;
    });

    draftContainer.querySelectorAll(".draft-ex").forEach((sel) => {
      sel.addEventListener("change", () => {
        syncDraftHeaderInputs();
        const idx = Number(sel.dataset.idx);
        const exId = Number(sel.value);
        const ex = exMap[exId];
        draftItems[idx].exercise_id = exId;
        draftItems[idx].band_override = ex ? ex.default_band : "";
        renderDraftRows();
      });
    });

    draftContainer.querySelectorAll(".draft-sets").forEach((inp) => {
      inp.addEventListener("change", () => {
        draftItems[Number(inp.dataset.idx)].target_sets = Math.max(1, Number(inp.value));
      });
    });

    draftContainer.querySelectorAll(".draft-reps").forEach((inp) => {
      inp.addEventListener("change", () => {
        draftItems[Number(inp.dataset.idx)].target_reps = Math.max(1, Number(inp.value));
      });
    });

    draftContainer.querySelectorAll(".remove-draft-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncDraftHeaderInputs();
        draftItems.splice(Number(btn.dataset.idx), 1);
        renderDraftRows();
      });
    });
  }

  renderDraftRows();

  container.querySelector("#add-draft-item-btn").addEventListener("click", () => {
    syncDraftHeaderInputs();
    draftItems.forEach((item, i) => {
      if (bandStackers[i]) item.band_override = bandStackers[i].getValue();
    });
    const firstEx = exercises[0];
    draftItems.push({
      exercise_id: firstEx.id,
      target_sets: 3,
      target_reps: 12,
      band_override: firstEx.default_band || "",
    });
    renderDraftRows();
  });

  container.querySelector("#create-routine-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (draftItems.length === 0) {
      notify("Add at least one exercise to the routine.");
      return;
    }

    const itemsPayload = draftItems.map((item, idx) => ({
      exercise_id: Number(item.exercise_id),
      position: idx,
      target_sets: Number(item.target_sets),
      target_reps: Number(item.target_reps),
      band_override: bandStackers[idx] ? bandStackers[idx].getValue() : item.band_override,
    }));

    const endpoint = editingRoutineId ? `/api/routines/${editingRoutineId}` : "/api/routines/";
    const method = editingRoutineId ? "PUT" : "POST";

    try {
      await apiFetch(endpoint, {
        method,
        body: {
          name: container.querySelector("#routine-name").value.trim(),
          description: container.querySelector("#routine-desc").value.trim(),
          items: itemsPayload,
        },
      });
      notify(editingRoutineId ? "Routine updated!" : "Routine saved!");
      resetDraft();
      isBuilderOpen = false;
      await reloadAll();
    } catch (err) {
      notify(err.message);
    }
  });
}
