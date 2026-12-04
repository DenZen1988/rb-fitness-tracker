import { apiFetch, setToken } from "../api.js";

export async function initAuthModule(onAuthenticated) {
  const authForm = document.getElementById("auth-form");
  const toggleBtn = document.getElementById("auth-toggle-mode");
  const subtitle = document.getElementById("auth-subtitle");
  const submitBtn = document.getElementById("auth-submit-btn");
  const switchText = document.getElementById("auth-switch-text");
  const errorBox = document.getElementById("auth-error");

  let isRegisterMode = false;
  let allowRegistration = true;

  try {
    const cfgRes = await apiFetch("/api/auth/config");
    const cfg = await cfgRes.json();
    allowRegistration = Boolean(cfg.allow_registration);
  } catch (err) {
    console.warn("Could not fetch auth config, defaulting allow_registration=true:", err);
  }

  if (!allowRegistration) {
    if (switchText) switchText.classList.add("hidden");
    if (toggleBtn) toggleBtn.classList.add("hidden");
  }

  function updateModeUI() {
    errorBox.classList.add("hidden");
    if (isRegisterMode && allowRegistration) {
      subtitle.textContent = "Create your private workout account";
      submitBtn.textContent = "Create Account";
      switchText.textContent = "Already have an account?";
      toggleBtn.textContent = "Sign In";
    } else {
      isRegisterMode = false;
      subtitle.textContent = "Sign in to your private workout space";
      submitBtn.textContent = "Sign In";
      switchText.textContent = "No account yet?";
      toggleBtn.textContent = "Create Account";
    }
  }

  if (toggleBtn && allowRegistration) {
    toggleBtn.addEventListener("click", () => {
      isRegisterMode = !isRegisterMode;
      updateModeUI();
    });
  }

  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.classList.add("hidden");

    const username = document.getElementById("auth-username").value.trim();
    const password = document.getElementById("auth-password").value;
    const endpoint =
      isRegisterMode && allowRegistration ? "/api/auth/register" : "/api/auth/login";

    try {
      const res = await apiFetch(endpoint, {
        method: "POST",
        body: { username, password },
      });
      const data = await res.json();
      setToken(data.access_token);
      authForm.reset();
      await onAuthenticated();
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.classList.remove("hidden");
    }
  });
}
