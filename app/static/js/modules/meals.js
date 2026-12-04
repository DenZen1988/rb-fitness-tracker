import { apiFetch } from "../api.js";
import { icon } from "../icons.js";

const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snack", "Workout Fuel"];
let selectedDiaryDate = new Date().toISOString().split("T")[0];

function shiftDate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().split("T")[0];
}

export function renderMeals(container, state, reloadAll, notify) {
  const meals = state.meals || [];
  const dayMeals = meals.filter((m) => m.date === selectedDiaryDate);

  const totalCalories = dayMeals.reduce((sum, m) => sum + Number(m.calories || 0), 0);
  const totalProtein = dayMeals.reduce((sum, m) => sum + Number(m.protein_g || 0), 0);
  const formattedProtein = Number.isInteger(totalProtein)
    ? String(totalProtein)
    : totalProtein.toFixed(1).replace(/\.0$/, "");

  container.innerHTML = `
    <div class="card">
      <h2 class="heading-with-icon">${icon("meals")} Log Meal</h2>
      <form id="meal-log-form">
        <div class="grid-2">
          <div class="form-group">
            <label for="meal-date">Date</label>
            <input type="date" id="meal-date" value="${selectedDiaryDate}" required />
          </div>
          <div class="form-group">
            <label for="meal-type">Meal Type</label>
            <select id="meal-type">
              ${MEAL_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="meal-food">What did you eat?</label>
          <input type="text" id="meal-food" placeholder="e.g., Scrambled eggs on sourdough, Chicken rice bowl..." required />
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label for="meal-calories">Calories (kcal, optional)</label>
            <input type="number" id="meal-calories" min="0" placeholder="e.g., 550" />
          </div>
          <div class="form-group">
            <label for="meal-protein">Protein (g, optional)</label>
            <input type="text" inputmode="decimal" id="meal-protein" placeholder="e.g., 38,5" />
          </div>
        </div>

        <div class="form-group">
          <label for="meal-notes">Notes / How You Felt (optional)</label>
          <input type="text" id="meal-notes" placeholder="High energy, post-workout recovery..." />
        </div>

        <button type="submit" class="btn btn-primary btn-block">${icon("save")} Save Meal Entry</button>
      </form>
    </div>

    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:1rem;">
        <h2 class="heading-with-icon" style="margin-bottom:0;">${icon("calendar")} Daily Diary</h2>

        <div style="display:flex; align-items:center; gap:0.35rem;">
          <button type="button" id="meal-prev-day" class="btn btn-secondary btn-sm" title="Previous Day">◀</button>
          <input type="date" id="meal-filter-date" value="${selectedDiaryDate}" style="width:auto; padding:0.3rem 0.55rem; font-size:0.85rem;" />
          <button type="button" id="meal-next-day" class="btn btn-secondary btn-sm" title="Next Day">▶</button>
        </div>
      </div>

      ${
        dayMeals.length > 0 && (totalCalories > 0 || totalProtein > 0)
          ? `
        <div class="kpi-grid" style="margin-bottom:1rem;">
          <div class="kpi-card" style="padding:0.75rem;">
            <div class="kpi-value" style="font-size:1.35rem;">${dayMeals.length}</div>
            <div class="kpi-label">Meals Logged</div>
          </div>
          ${
            totalCalories > 0
              ? `
            <div class="kpi-card" style="padding:0.75rem;">
              <div class="kpi-value" style="font-size:1.35rem;">${totalCalories}</div>
              <div class="kpi-label">Total kcal</div>
            </div>
          `
              : ""
          }
          ${
            totalProtein > 0
              ? `
            <div class="kpi-card" style="padding:0.75rem;">
              <div class="kpi-value" style="font-size:1.35rem;">${formattedProtein}g</div>
              <div class="kpi-label">Total Protein</div>
            </div>
          `
              : ""
          }
        </div>
      `
          : ""
      }

      <div class="item-list">
        ${
          dayMeals.length === 0
            ? `<p style="color:var(--text-secondary);">No meals logged for <strong>${selectedDiaryDate}</strong>.</p>`
            : dayMeals
                .map((m) => {
                  const kcalBadge = m.calories > 0 ? `<span class="badge">${m.calories} kcal</span>` : "";
                  const protBadge = m.protein_g > 0 ? `<span class="badge">${m.protein_g}g protein</span>` : "";
                  return `
                    <div class="list-item">
                      <div class="list-item-info">
                        <div class="list-item-title">${m.food}</div>
                        <div class="list-item-meta">
                          <span class="badge">${m.meal_type}</span>
                          ${kcalBadge}${protBadge}
                          ${m.notes ? `<div style="margin-top:0.25rem;">"${m.notes}"</div>` : ""}
                        </div>
                      </div>
                      <button type="button" class="btn btn-danger btn-sm del-meal-btn" data-id="${m.id}">${icon("close")}</button>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;

  const filterDateInput = container.querySelector("#meal-filter-date");
  const formDateInput = container.querySelector("#meal-date");

  function changeDiaryDate(newDate) {
    if (!newDate) return;
    selectedDiaryDate = newDate;
    renderMeals(container, state, reloadAll, notify);
  }

  filterDateInput.addEventListener("change", () => changeDiaryDate(filterDateInput.value));
  formDateInput.addEventListener("change", () => {
    selectedDiaryDate = formDateInput.value;
    renderMeals(container, state, reloadAll, notify);
  });

  container.querySelector("#meal-prev-day").addEventListener("click", () => {
    changeDiaryDate(shiftDate(selectedDiaryDate, -1));
  });

  container.querySelector("#meal-next-day").addEventListener("click", () => {
    changeDiaryDate(shiftDate(selectedDiaryDate, 1));
  });

  container.querySelector("#meal-log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawProt = container.querySelector("#meal-protein").value.trim().replace(",", ".");
    const parsedProt = rawProt ? parseFloat(rawProt) : 0;
    const rawCal = container.querySelector("#meal-calories").value.trim();
    const parsedCal = rawCal ? parseInt(rawCal, 10) : 0;

    if (isNaN(parsedProt) || parsedProt < 0 || isNaN(parsedCal) || parsedCal < 0) {
      notify("Please enter valid positive numbers for calories or protein.");
      return;
    }

    try {
      await apiFetch("/api/meals/", {
        method: "POST",
        body: {
          date: formDateInput.value,
          meal_type: container.querySelector("#meal-type").value,
          food: container.querySelector("#meal-food").value.trim(),
          calories: parsedCal,
          protein_g: parsedProt,
          notes: container.querySelector("#meal-notes").value.trim(),
        },
      });
      selectedDiaryDate = formDateInput.value;
      notify("Meal saved!");
      await reloadAll();
    } catch (err) {
      notify(err.message);
    }
  });

  container.querySelectorAll(".del-meal-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await apiFetch(`/api/meals/${btn.dataset.id}`, { method: "DELETE" });
      notify("Meal removed");
      await reloadAll();
    });
  });
}
