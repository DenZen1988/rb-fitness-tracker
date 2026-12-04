import { apiFetch } from "./api.js";
import { icon } from "./icons.js";

export function applyTheme(theme) {
  const validTheme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", validTheme);
  const btn = document.getElementById("theme-toggle-btn");
  if (btn) {
    btn.innerHTML = validTheme === "dark" ? icon("sun") : icon("moon");
    btn.title = validTheme === "dark" ? "Switch to White & Orange Theme" : "Switch to Black & Orange Theme";
  }
}

export function initThemeSwitcher(getUser, setUser) {
  const btn = document.getElementById("theme-toggle-btn");
  btn.addEventListener("click", async () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);

    try {
      const res = await apiFetch("/api/auth/theme", {
        method: "PATCH",
        body: { theme: next },
      });
      const updatedUser = await res.json();
      setUser(updatedUser);
    } catch (e) {
      console.error("Failed to save theme preference:", e);
    }
  });
}
