import { apiFetch } from "../api.js";
import { renderBandStacker } from "./bandStacker.js";
import { icon } from "../icons.js";

let timerInterval = null;
let startTime = null;
let elapsedSeconds = 0;
let selectedReps = 10;

const REST_ENABLED_KEY = "ft_rest_enabled";
const REST_DURATION_KEY = "ft_rest_duration";

let restEnabled = localStorage.getItem(REST_ENABLED_KEY) !== "false";
let restDurationSeconds = Number(localStorage.getItem(REST_DURATION_KEY)) || 60;
let restInterval = null;
let restRemainingSeconds = 0;

function formatTime(sec) {
  const mins = String(Math.floor(sec / 60)).padStart(2, "0");
  const secs = String(sec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function playRestChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;

      const startAt = ctx.currentTime + idx * 0.18;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.25, startAt + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.36);
    });

    if (navigator.vibrate) {
      navigator.vibrate([200, 100, 200]);
    }
  } catch (e) {
    console.warn("Audio chime unavailable:", e);
  }
}

function renderAssignedBandReadOnly(bandText, bands) {
  const cleanText = (bandText || "").trim();
  if (!cleanText) {
    return `<div style="font-size:0.9rem; color:var(--text-secondary);">None</div>`;
  }

  const lower = cleanText.toLowerCase();
  const matchedBands = (bands || []).filter((b) => lower.includes(b.name.toLowerCase()));

  if (matchedBands.length > 0) {
    return `
      <div class="band-stack-grid" style="margin-bottom:0.35rem;">
        ${matchedBands
          .map(
            (b) => `
          <div class="band-pill selected" style="cursor:default;">
            <span class="band-dot" style="background-color: ${b.color};"></span>
            <span>${b.name}</span>
            ${
              Number(b.resistance) > 0
                ? `<span style="color:var(--text-secondary);font-size:0.75rem;">${b.resistance}${b.unit}</span>`
                : ""
            }
          </div>
        `
          )
          .join("")}
      </div>
      <div style="font-size:0.82rem; font-weight:600; color:var(--accent);">${cleanText}</div>
    `;
  }

  return `
    <div class="band-stack-grid">
      <div class="band-pill selected" style="cursor:default;">
        <span>${cleanText}</span>
      </div>
    </div>
  `;
}

export function renderTracker(container, state, reloadAll, notify, exitGuidedRoutine) {
  const { exercises, bands = [], routines = [], activeRoutine } = state;

  if (exercises.length === 0) {
    container.innerHTML = `
      <div class="card">
        <h2 class="heading-with-icon">${icon("timer")} Live Workout Tracker</h2>
        <p style="color: var(--text-secondary); margin-bottom: 1rem;">
          You haven't added any exercises yet. Create a category and at least one exercise first!
        </p>
        <button class="btn btn-primary" id="go-to-library-btn">Go to Library</button>
      </div>
    `;
    container.querySelector("#go-to-library-btn").addEventListener("click", () => {
      document.querySelector('[data-tab="library"]').click();
    });
    return;
  }

  const currentStep = activeRoutine ? activeRoutine.routine.items[activeRoutine.itemIndex] : null;
  const activeStepExercise = currentStep
    ? exercises.find((e) => e.id === currentStep.exercise_id)
    : null;

  if (currentStep && !timerInterval) {
    selectedReps = currentStep.target_reps;
  }

  const routineSelectorHtml =
    routines.length > 0
      ? `
      <div class="form-group">
        <label for="live-routine-select" style="display:flex; align-items:center; gap:0.35rem;">
          ${icon("routines")} Workout Routine
        </label>
        <select id="live-routine-select">
          <option value="" ${!activeRoutine ? "selected" : ""}>Free Workout (No Routine)</option>
          ${routines
            .map(
              (r) =>
                `<option value="${r.id}" ${
                  activeRoutine && activeRoutine.routine.id === r.id ? "selected" : ""
                }>${r.name} (${r.items.length} exercise${r.items.length === 1 ? "" : "s"})</option>`
            )
            .join("")}
        </select>
      </div>
    `
      : "";

  const routineBannerHtml = activeRoutine
    ? `
      <div class="routine-banner">
        <div>
          <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--accent); display:flex; align-items:center; gap:0.35rem;">
            ${icon("routines")} Routine: ${activeRoutine.routine.name}
          </div>
          <div style="font-weight:800; font-size:1.15rem; margin:0.15rem 0;">
            ${activeStepExercise ? activeStepExercise.name : "Exercise"}
          </div>
          <div style="font-size:0.88rem; color:var(--text-secondary);">
            Exercise ${activeRoutine.itemIndex + 1} of${activeRoutine.routine.items.length} · Set ${activeRoutine.currentSet} of${currentStep.target_sets}
          </div>
          <div class="routine-progress-dots">
            ${Array.from({ length: currentStep.target_sets })
              .map((_, i) => {
                const setNum = i + 1;
                const cls =
                  setNum < activeRoutine.currentSet
                    ? "done"
                    : setNum === activeRoutine.currentSet
                    ? "current"
                    : "";
                return `<span class="routine-dot ${cls}"></span>`;
              })
              .join("")}
          </div>
        </div>
        <div style="display:flex; gap:0.4rem;">
          <button type="button" id="skip-step-btn" class="btn btn-secondary btn-sm">Skip ${icon("skip")}</button>
          <button type="button" id="exit-routine-btn" class="btn btn-danger btn-sm">Exit</button>
        </div>
      </div>
    `
    : "";

  const freeExerciseHtml = !activeRoutine
    ? `
      <div class="form-group">
        <label for="live-exercise">Exercise</label>
        <select id="live-exercise">
          ${exercises.map((e) => `<option value="${e.id}">${e.name}</option>`).join("")}
        </select>
      </div>
    `
    : "";

  container.innerHTML = `
    <div class="card">
      <h2 class="heading-with-icon">${icon("timer")} Live Workout Tracker</h2>

      <div class="rest-config-bar">
        <label class="rest-toggle-label">
          <input type="checkbox" id="rest-enabled-toggle" ${restEnabled ? "checked" : ""} />
          ${icon("bell")}
          <span>Auto Rest Timer</span>
        </label>

        <div class="rest-presets-row ${restEnabled ? "" : "hidden"}" id="rest-settings-controls">
          ${[30, 45, 60, 90, 120]
            .map(
              (sec) =>
                `<button type="button" class="rep-preset-btn rest-preset-btn ${
                  restDurationSeconds === sec ? "active" : ""
                }" data-sec="${sec}" style="padding:0.25rem 0.6rem; font-size:0.8rem;">${sec}s</button>`
            )
            .join("")}
          <input
            type="number"
            id="rest-custom-sec"
            value="${restDurationSeconds}"
            min="5"
            max="600"
            title="Custom rest seconds"
            style="width:68px; padding:0.25rem 0.45rem; font-size:0.85rem; text-align:center;"
          />
        </div>
      </div>

      <div id="rest-countdown-box" class="rest-overlay-box ${restInterval ? "" : "hidden"}">
        <div style="font-size:0.8rem; font-weight:700; text-transform:uppercase; color:var(--warning);">
          Rest Period
        </div>
        <div class="rest-countdown-value" id="rest-countdown-display">${formatTime(restRemainingSeconds)}</div>
        <div style="display:flex; justify-content:center; gap:0.6rem;">
          <button type="button" id="rest-add-15-btn" class="btn btn-secondary btn-sm">+15s</button>
          <button type="button" id="rest-skip-btn" class="btn btn-primary btn-sm">Skip Rest ${icon("skip")}</button>
        </div>
      </div>

      ${routineSelectorHtml}
      ${routineBannerHtml}${freeExerciseHtml}

      <div id="live-exercise-cues"></div>

      <div class="form-group">
        <label>Band / Resistance Used</label>
        <div id="live-band-display"></div>
      </div>

      <div class="timer-display" id="live-timer">${formatTime(elapsedSeconds)}</div>

      <div class="rep-selector">
        <label style="font-size:0.85rem; font-weight:600; color:var(--text-secondary);">TARGET / COMPLETED REPS</label>
        <div class="rep-stepper">
          <button type="button" class="btn btn-secondary btn-lg" id="rep-minus">−</button>
          <span class="rep-count-value" id="rep-value">${selectedReps}</span>
          <button type="button" class="btn btn-secondary btn-lg" id="rep-plus">+</button>
        </div>
        <div class="rep-presets">
          ${[5, 8, 10, 12, 15, 20]
            .map(
              (r) =>
                `<button type="button" class="rep-preset-btn ${r === selectedReps ? "active" : ""}" data-reps="${r}">${r} reps</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="tracker-controls">
        <button type="button" id="live-start-btn" class="btn btn-primary btn-lg" ${timerInterval ? "disabled" : ""}>
          ${icon("play")} Start Set
        </button>
        <button type="button" id="live-stop-btn" class="btn btn-danger btn-lg" ${!timerInterval ? "disabled" : ""}>
          ${icon("stop")} Stop & Save
        </button>
      </div>

      <div id="live-recent-sets" style="margin-top:1.25rem;"></div>
    </div>
  `;

  const routineSelect = container.querySelector("#live-routine-select");
  const exSelect = container.querySelector("#live-exercise");
  const bandDisplayEl = container.querySelector("#live-band-display");
  const timerEl = container.querySelector("#live-timer");
  const repValEl = container.querySelector("#rep-value");
  const startBtn = container.querySelector("#live-start-btn");
  const stopBtn = container.querySelector("#live-stop-btn");

  const restToggle = container.querySelector("#rest-enabled-toggle");
  const restSettingsControls = container.querySelector("#rest-settings-controls");
  const restCustomInput = container.querySelector("#rest-custom-sec");
  const restBox = container.querySelector("#rest-countdown-box");
  const restDisplay = container.querySelector("#rest-countdown-display");

  let freeBandStacker = null;

  function getCurrentExerciseId() {
    if (activeRoutine && currentStep) {
      return currentStep.exercise_id;
    }
    return exSelect ? Number(exSelect.value) : exercises[0].id;
  }

  function getCurrentBandValue() {
    if (activeRoutine && currentStep) {
      return (currentStep.band_override || "").trim();
    }
    if (freeBandStacker) {
      return freeBandStacker.getValue();
    }
    const ex = exercises.find((e) => e.id === getCurrentExerciseId());
    return ex ? (ex.default_band || "").trim() : "";
  }

  function stopRestTimer() {
    if (restInterval) {
      clearInterval(restInterval);
      restInterval = null;
    }
    restRemainingSeconds = 0;
    if (restBox) restBox.classList.add("hidden");
  }

  if (routineSelect) {
    routineSelect.addEventListener("change", () => {
      stopRestTimer();
      const chosenId = routineSelect.value;
      if (!chosenId) {
        exitGuidedRoutine();
        return;
      }
      const chosenRoutine = routines.find((r) => String(r.id) === chosenId);
      if (chosenRoutine) {
        state.activeRoutine = {
          routine: chosenRoutine,
          itemIndex: 0,
          currentSet: 1,
        };
        notify(`Loaded routine: ${chosenRoutine.name}`);
        renderTracker(container, state, reloadAll, notify, exitGuidedRoutine);
      }
    });
  }

  function renderExerciseCues(isEditingCue = false) {
    const cueBox = container.querySelector("#live-exercise-cues");
    if (!cueBox) return;
    const selectedEx = exercises.find((e) => e.id === getCurrentExerciseId());
    if (!selectedEx) {
      cueBox.innerHTML = "";
      return;
    }

    if (isEditingCue) {
      cueBox.innerHTML = `
        <div class="exercise-cue-box" style="flex-direction:column; align-items:stretch;">
          <div class="exercise-cue-label" style="display:flex; align-items:center; gap:0.35rem;">
            ${icon("anchor")} Anchor Setup & Form Cues
          </div>
          <input type="text" id="inline-cue-input" value="${selectedEx.notes || ""}" placeholder="e.g., High door anchor, step back 2 paces, squeeze shoulder blades" />
          <div style="display:flex; gap:0.5rem; margin-top:0.5rem;">
            <button type="button" id="save-inline-cue-btn" class="btn btn-primary btn-sm">${icon("save")} Save Cue</button>
            <button type="button" id="cancel-inline-cue-btn" class="btn btn-secondary btn-sm">Cancel</button>
          </div>
        </div>
      `;
      cueBox.querySelector("#cancel-inline-cue-btn").addEventListener("click", () => renderExerciseCues(false));
      cueBox.querySelector("#save-inline-cue-btn").addEventListener("click", async () => {
        const newNotes = cueBox.querySelector("#inline-cue-input").value.trim();
        try {
          await apiFetch(`/api/exercises/${selectedEx.id}`, {
            method: "PUT",
            body: {
              category_id: selectedEx.category_id,
              name: selectedEx.name,
              default_band: selectedEx.default_band || "",
              notes: newNotes,
            },
          });
          selectedEx.notes = newNotes;
          notify("Anchor & form cues updated!");
          renderExerciseCues(false);
        } catch (err) {
          notify(err.message);
        }
      });
      return;
    }

    if (selectedEx.notes) {
      cueBox.innerHTML = `
        <div class="exercise-cue-box">
          <div>
            <div class="exercise-cue-label" style="display:flex; align-items:center; gap:0.35rem;">
              ${icon("anchor")} Anchor Setup & Form Cues
            </div>
            <div>${selectedEx.notes}</div>
          </div>
          <button type="button" id="edit-inline-cue-btn" class="btn btn-secondary btn-sm" title="Edit Cues">${icon("edit")}</button>
        </div>
      `;
    } else {
      cueBox.innerHTML = `
        <div style="margin-bottom:0.85rem; text-align:right;">
          <button type="button" id="edit-inline-cue-btn" class="btn-link" style="font-size:0.8rem;">
            + Add anchor setup / form cue
          </button>
        </div>
      `;
    }

    cueBox.querySelector("#edit-inline-cue-btn").addEventListener("click", () => renderExerciseCues(true));
  }

  function startRestTimer(seconds) {
    stopRestTimer();
    if (!restEnabled || seconds <= 0) return;

    restRemainingSeconds = seconds;
    if (restDisplay) restDisplay.textContent = formatTime(restRemainingSeconds);
    if (restBox) restBox.classList.remove("hidden");

    const endAt = Date.now() + seconds * 1000;
    restInterval = setInterval(() => {
      const left = Math.ceil((endAt - Date.now()) / 1000);
      if (left <= 0) {
        stopRestTimer();
        playRestChime();
        notify("Rest complete — ready for your next set!");
      } else {
        restRemainingSeconds = left;
        const liveDisplay = document.getElementById("rest-countdown-display");
        if (liveDisplay) liveDisplay.textContent = formatTime(restRemainingSeconds);
      }
    }, 250);
  }

  function updateRestDuration(sec) {
    restDurationSeconds = Math.max(5, Math.min(600, Number(sec) || 60));
    localStorage.setItem(REST_DURATION_KEY, String(restDurationSeconds));
    restCustomInput.value = restDurationSeconds;
    container.querySelectorAll(".rest-preset-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.sec) === restDurationSeconds);
    });
  }

  restToggle.addEventListener("change", () => {
    restEnabled = restToggle.checked;
    localStorage.setItem(REST_ENABLED_KEY, String(restEnabled));
    restSettingsControls.classList.toggle("hidden", !restEnabled);
    if (!restEnabled) stopRestTimer();
  });

  container.querySelectorAll(".rest-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => updateRestDuration(Number(btn.dataset.sec)));
  });

  restCustomInput.addEventListener("change", () => updateRestDuration(restCustomInput.value));

  container.querySelector("#rest-skip-btn").addEventListener("click", () => {
    stopRestTimer();
  });

  container.querySelector("#rest-add-15-btn").addEventListener("click", () => {
    if (restRemainingSeconds > 0) {
      startRestTimer(restRemainingSeconds + 15);
    }
  });

  function renderRecentForExercise() {
    const recentBox = container.querySelector("#live-recent-sets");
    if (!recentBox) return;
    const exId = getCurrentExerciseId();
    const recent = (state.workouts || []).filter((w) => w.exercise_id === exId).slice(0, 3);

    if (recent.length === 0) {
      recentBox.innerHTML = `<p style="font-size:0.85rem; color:var(--text-secondary); text-align:center;">No previous sets logged for this exercise.</p>`;
      return;
    }

    recentBox.innerHTML = `
      <div style="font-size:0.8rem; font-weight:700; color:var(--text-secondary); margin-bottom:0.4rem;">
        RECENT SETS FOR THIS EXERCISE
      </div>
      <div class="item-list">
        ${recent
          .map(
            (r) => `
          <div class="list-item" style="padding:0.55rem 0.8rem;">
            <span style="font-size:0.9rem; font-weight:600; display:inline-flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
              ${r.sets} × ${r.reps} reps ${r.band_used ? `(${r.band_used})` : ""}
              ${r.is_pr ? `<span class="pr-badge" title="Personal Record">${icon("trophy")} PR</span>` : ""}
            </span>
            <span style="font-size:0.8rem; color:var(--text-secondary);">${r.date}</span>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  function advanceRoutineStep() {
    if (!state.activeRoutine) return false;
    const { routine, itemIndex, currentSet } = state.activeRoutine;
    const item = routine.items[itemIndex];

    if (currentSet < item.target_sets) {
      state.activeRoutine.currentSet += 1;
      return true;
    } else if (itemIndex + 1 < routine.items.length) {
      state.activeRoutine.itemIndex += 1;
      state.activeRoutine.currentSet = 1;
      return true;
    } else {
      notify(`Routine "${routine.name}" complete!`); exitGuidedRoutine(); return false; } }  if (activeRoutine && currentStep) { bandDisplayEl.innerHTML = renderAssignedBandReadOnly(currentStep.band_override, bands); renderExerciseCues(false); renderRecentForExercise();  container.querySelector("#exit-routine-btn").addEventListener("click", () => { stopRestTimer(); exitGuidedRoutine(); }); container.querySelector("#skip-step-btn").addEventListener("click", () => { advanceRoutineStep(); renderTracker(container, state, reloadAll, notify, exitGuidedRoutine); }); } else if (exSelect) { freeBandStacker = renderBandStacker(bandDisplayEl, bands); const syncFreeExercise = () => { const selectedEx = exercises.find((e) => e.id === getCurrentExerciseId()); freeBandStacker.setFromDefault(selectedEx ? selectedEx.default_band : ""); const textInput = bandDisplayEl.querySelector(".stacker-text-input"); if (textInput) textInput.classList.add("hidden"); renderExerciseCues(false); renderRecentForExercise(); }; exSelect.addEventListener("change", syncFreeExercise); syncFreeExercise(); }  function updateReps(newVal) { selectedReps = Math.max(1, newVal); repValEl.textContent = selectedReps; container.querySelectorAll(".rep-preset-btn[data-reps]").forEach((btn) => { btn.classList.toggle("active", Number(btn.dataset.reps) === selectedReps); }); }  container.querySelector("#rep-minus").addEventListener("click", () => updateReps(selectedReps - 1)); container.querySelector("#rep-plus").addEventListener("click", () => updateReps(selectedReps + 1)); container.querySelectorAll(".rep-preset-btn[data-reps]").forEach((btn) => { btn.addEventListener("click", () => updateReps(Number(btn.dataset.reps))); });  startBtn.addEventListener("click", () => { if (timerInterval) return; stopRestTimer(); elapsedSeconds = 0; timerEl.textContent = "00:00"; startTime = Date.now(); startBtn.disabled = true; stopBtn.disabled = false;  timerInterval = setInterval(() => { elapsedSeconds = Math.floor((Date.now() - startTime) / 1000); timerEl.textContent = formatTime(elapsedSeconds); }, 250); });  stopBtn.addEventListener("click", async () => { if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }  const duration = Math.max(1, elapsedSeconds); const today = new Date().toISOString().split("T")[0]; const routineNote = activeRoutine ? `Routine: ${activeRoutine.routine.name}` : "";

    try {
      const res = await apiFetch("/api/workouts/", {
        method: "POST",
        body: {
          exercise_id: getCurrentExerciseId(),
          date: today,
          reps: selectedReps,
          sets: 1,
          band_used: getCurrentBandValue(),
          duration_seconds: duration,
          mode: "live",
          notes: routineNote,
        },
      });
      const savedLog = await res.json();
      elapsedSeconds = 0;
      notify(
        savedLog.is_pr
          ? `NEW PR! Saved ${selectedReps} reps (${duration}s)!`
          : `Saved ${selectedReps} reps (${duration}s)!`
      );

      let shouldStartRest = true;
      if (state.activeRoutine) {
        shouldStartRest = advanceRoutineStep();
      }

      await reloadAll();

      if (shouldStartRest && restEnabled) {
        startRestTimer(restDurationSeconds);
      }
    } catch (err) {
      notify(err.message);
      startBtn.disabled = false;
      stopBtn.disabled = true;
    }
  });
}
