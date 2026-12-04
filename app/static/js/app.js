import { apiFetch, getToken } from "./api.js";
import { applyTheme, initThemeSwitcher } from "./theme.js";
import { initPWA, setScreenWakeLock } from "./pwa.js";
import { initAuthModule } from "./modules/auth.js";
import { renderDashboard } from "./modules/dashboard.js";
import { renderTracker } from "./modules/tracker.js";
import { renderRoutines } from "./modules/routines.js";
import { renderStats } from "./modules/stats.js";
import { renderManual } from "./modules/manual.js";
import { renderLibrary } from "./modules/library.js";
import { renderSettings } from "./modules/settings.js";
import { renderMeals } from "./modules/meals.js";

const VALID_TABS = ["dashboard", "tracker", "routines", "stats", "manual", "meals", "library", "settings"];
const TAB_STORAGE_KEY = "ft_active_tab";

function getInitialTab() {
  const hashTab = window.location.hash.replace("#", "").trim();
  if (VALID_TABS.includes(hashTab)) return hashTab;
  const savedTab = localStorage.getItem(TAB_STORAGE_KEY);
  if (VALID_TABS.includes(savedTab)) return savedTab;
  return "dashboard";
}

const state = {
  user: null,
  categories: [],
  exercises: [],
  workouts: [],
  bands: [],
  meals: [],
  routines: [],
  activeRoutine: null,
  activeTab: getInitialTab(),
};

function notify(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 2800);
}

function showAuthView() {
  document.getElementById("app-view").classList.add("hidden");
  document.getElementById("auth-view").classList.remove("hidden");
}

function showAppView() {
  document.getElementById("auth-view").classList.add("hidden");
  document.getElementById("app-view").classList.remove("hidden");
}

function syncNavButtons(tabName) {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
}

function switchTab(tabName) {
  const targetTab = VALID_TABS.includes(tabName) ? tabName : "dashboard";
  state.activeTab = targetTab;
  localStorage.setItem(TAB_STORAGE_KEY, targetTab);
  if (window.location.hash !== `#${targetTab}`) {
    history.replaceState(null, "", `#${targetTab}`);
  }
  syncNavButtons(targetTab);
  renderActiveTab();
}

function startGuidedRoutine(routine) {
  state.activeRoutine = {
    routine,
    itemIndex: 0,
    currentSet: 1,
  };
  notify(`Started routine: ${routine.name}`);
  switchTab("tracker");
}

function exitGuidedRoutine() {
  state.activeRoutine = null;
  renderActiveTab();
}

function renderActiveTab() {
  syncNavButtons(state.activeTab);
  setScreenWakeLock(state.activeTab === "tracker");

  document.querySelectorAll(".tab-section").forEach((sec) => sec.classList.add("hidden"));
  const target = document.getElementById(`tab-${state.activeTab}`);
  if (!target) return;
  target.classList.remove("hidden");

  if (state.activeTab === "dashboard") {
    renderDashboard(target, state, switchTab, startGuidedRoutine);
  } else if (state.activeTab === "tracker") {
    renderTracker(target, state, loadAppData, notify, exitGuidedRoutine);
  } else if (state.activeTab === "routines") {
    renderRoutines(target, state, loadAppData, notify, startGuidedRoutine);
  } else if (state.activeTab === "stats") {
    renderStats(target, state);
  } else if (state.activeTab === "manual") {
    renderManual(target, state, loadAppData, notify);
  } else if (state.activeTab === "library") {
    renderLibrary(target, state, loadAppData, notify);
    } else if (state.activeTab === "meals") {
    renderMeals(target, state, loadAppData, notify);
  } else if (state.activeTab === "settings") {
    renderSettings(target, state, loadAppData, notify);
  }
}

async function loadAppData() {
  const [userRes, catRes, exRes, workRes, bandsRes, routinesRes, mealsRes] = await Promise.all([
    apiFetch("/api/auth/me"),
    apiFetch("/api/categories/"),
    apiFetch("/api/exercises/"),
    apiFetch("/api/workouts/"),
    apiFetch("/api/bands/"),
    apiFetch("/api/routines/"),
    apiFetch("/api/meals/"),
  ]);

  state.user = await userRes.json();
  state.categories = await catRes.json();
  state.exercises = await exRes.json();
  state.workouts = await workRes.json();
  state.bands = await bandsRes.json();
  state.routines = await routinesRes.json();
  state.meals = await mealsRes.json();

  document.getElementById("current-username").textContent = state.user.username;
  applyTheme(state.user.theme);
  renderActiveTab();
}

function initNavigation() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  window.addEventListener("hashchange", () => {
    const hashTab = window.location.hash.replace("#", "").trim();
    if (VALID_TABS.includes(hashTab) && hashTab !== state.activeTab) {
      switchTab(hashTab);
    }
  });
}

async function bootstrap() {
  initPWA(notify);
  initNavigation();
  initThemeSwitcher(
    () => state.user,
    (u) => (state.user = u)
  );
  await initAuthModule(async () => {
    showAppView();
    await loadAppData();
  });

  window.addEventListener("auth:logout", showAuthView);

  if (getToken()) {
    try {
      showAppView();
      await loadAppData();
    } catch {
      showAuthView();
    }
  } else {
    showAuthView();
  }
}

bootstrap();
