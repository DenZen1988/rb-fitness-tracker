let deferredPrompt = null;
let wakeLockSentinel = null;

export function initPWA(notify) {
  // 1. Register Service Worker for Chrome PWA Install & Shortcuts
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("SW registration skipped:", err);
    });
  }

  // 2. Capture Chrome Install Prompt
  const installBtn = document.getElementById("pwa-install-btn");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove("hidden");
  });

  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted" && notify) {
        notify("App installed!");
      }
      deferredPrompt = null;
      installBtn.classList.add("hidden");
    });
  }

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if (installBtn) installBtn.classList.add("hidden");
  });
}

export async function setScreenWakeLock(shouldKeepAwake) {
  if (!("wakeLock" in navigator)) return;

  try {
    if (shouldKeepAwake && !wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request("screen");
      wakeLockSentinel.addEventListener("release", () => {
        wakeLockSentinel = null;
      });
    } else if (!shouldKeepAwake && wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch (err) {
    console.warn("Wake Lock request skipped:", err);
  }
}
