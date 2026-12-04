import { apiFetch, clearToken, getToken } from "../api.js";
import { icon } from "../icons.js";

export async function renderSettings(container, state, reloadAll, notify) {
  let autoData = {
    config: { enabled: true, retention_days: 14 },
    snapshots: [],
  };

  try {
    const res = await apiFetch("/api/backup/auto-settings");
    autoData = await res.json();
  } catch (err) {
    console.warn("Could not load auto-backup settings:", err);
  }

  function renderSnapshotList(snapshots) {
    if (!snapshots || snapshots.length === 0) {
      return `<p style="color:var(--text-secondary); font-size:0.88rem;">No database snapshots created yet.</p>`;
    }
    return snapshots
      .map(
        (s) => `
        <div class="list-item" style="padding:0.65rem 0.85rem;">
          <div>
            <div class="list-item-title" style="font-size:0.9rem;">${s.filename}</div>
            <div class="list-item-meta">${s.created_at} · ${s.size_kb} KB</div>
          </div>
          <div style="display:flex; gap:0.4rem;">
            <button type="button" class="btn btn-secondary btn-sm dl-snap-btn" data-file="${s.filename}" title="Download .db">
              ${icon("download")}
            </button>
            <button type="button" class="btn btn-danger btn-sm del-snap-btn" data-file="${s.filename}" title="Delete Snapshot">
              ${icon("trash")}
            </button>
          </div>
        </div>
      `
      )
      .join("");
  }

  container.innerHTML = `
    <!-- AUTOMATED DATABASE SNAPSHOTS -->
    <div class="card">
      <h2 class="heading-with-icon">${icon("save")} Automated Database Snapshots</h2>
      <p style="color: var(--text-secondary); margin-bottom: 1rem; font-size:0.9rem;">
        Automatically creates an atomic daily snapshot of the entire SQLite database (<code>fitness.db</code>) and deletes snapshots older than your retention window.
      </p>

      <form id="auto-backup-form">
        <div class="grid-2" style="align-items:end;">
          <div class="form-group">
            <label class="rest-toggle-label" style="padding:0.6rem 0;">
              <input type="checkbox" id="auto-backup-enabled" ${autoData.config.enabled ? "checked" : ""} />
              <span>Enable Daily Snapshots</span>
            </label>
          </div>

          <div class="form-group">
            <label for="auto-backup-days">Keep Snapshots For (Days)</label>
            <input type="number" id="auto-backup-days" value="${autoData.config.retention_days}" min="1" max="365" required />
          </div>
        </div>

        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          <button type="submit" class="btn btn-primary">
            ${icon("save")} Save Schedule
          </button>
          <button type="button" id="run-snapshot-now-btn" class="btn btn-secondary">
            ${icon("plus")} Snapshot Now
          </button>
        </div>
      </form>

      <div style="margin-top:1.25rem; padding-top:1rem; border-top:1px solid var(--border-color);">
        <div style="font-size:0.8rem; font-weight:700; text-transform:uppercase; color:var(--text-secondary); margin-bottom:0.5rem;">
          Stored Snapshots (<span id="snap-count">${autoData.snapshots.length}</span>)
        </div>
        <div class="item-list" id="snapshots-list">
          ${renderSnapshotList(autoData.snapshots)}
        </div>
      </div>
    </div>

    <!-- MANUAL JSON PORTABILITY -->
    <div class="card">
      <h2 class="heading-with-icon">${icon("download")} JSON Export & Restore</h2>
      <p style="color: var(--text-secondary); margin-bottom: 1rem; font-size:0.9rem;">
        Export your personal bands, exercises, routines, and logs as a portable JSON file, or restore from an earlier JSON backup.
      </p>

      <div class="form-group">
        <button id="download-backup-btn" class="btn btn-primary btn-block">
          ${icon("download")} Download JSON Backup
        </button>
      </div>

      <hr style="border: none; border-top: 1px solid var(--border-color); margin: 1.25rem 0;" />

      <form id="restore-backup-form">
        <div class="form-group">
          <label for="backup-file">Restore from JSON File</label>
          <input type="file" id="backup-file" accept=".json,application/json" required />
        </div>
        <button type="submit" class="btn btn-secondary btn-block">
          ${icon("upload")} Upload & Restore JSON
        </button>
      </form>
    </div>

    <!-- ACCOUNT -->
    <div class="card">
      <h2 class="heading-with-icon">${icon("user")} Account</h2>
      <p style="color: var(--text-secondary); margin-bottom: 1rem;">
        Signed in as <strong>${state.user?.username || ""}</strong>. All your data is strictly private to your account.
      </p>
      <button id="logout-btn" class="btn btn-danger btn-block">Sign Out</button>
    </div>
  `;

  function bindSnapshotRowActions() {
    container.querySelectorAll(".dl-snap-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const filename = btn.dataset.file;
        try {
          const res = await fetch(`/api/backup/snapshots/${encodeURIComponent(filename)}`, {
            headers: { Authorization: `Bearer ${getToken()}` },
          });
          if (!res.ok) throw new Error("Failed to download snapshot");
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        } catch (err) {
          notify(err.message);
        }
      });
    });

    container.querySelectorAll(".del-snap-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const filename = btn.dataset.file;
        try {
          const res = await apiFetch(`/api/backup/snapshots/${encodeURIComponent(filename)}`, {
            method: "DELETE",
          });
          const data = await res.json();
          container.querySelector("#snapshots-list").innerHTML = renderSnapshotList(data.snapshots);
          container.querySelector("#snap-count").textContent = data.snapshots.length;
          bindSnapshotRowActions();
          notify("Snapshot deleted");
        } catch (err) {
          notify(err.message);
        }
      });
    });
  }

  bindSnapshotRowActions();

  container.querySelector("#auto-backup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/backup/auto-settings", {
        method: "PUT",
        body: {
          enabled: container.querySelector("#auto-backup-enabled").checked,
          retention_days: Number(container.querySelector("#auto-backup-days").value),
        },
      });
      const data = await res.json();
      container.querySelector("#snapshots-list").innerHTML = renderSnapshotList(data.snapshots);
      container.querySelector("#snap-count").textContent = data.snapshots.length;
      bindSnapshotRowActions();
      notify("Auto-backup settings saved!");
    } catch (err) {
      notify(err.message);
    }
  });

  container.querySelector("#run-snapshot-now-btn").addEventListener("click", async () => {
    try {
      const res = await apiFetch("/api/backup/snapshots/now", { method: "POST" });
      const data = await res.json();
      container.querySelector("#snapshots-list").innerHTML = renderSnapshotList(data.snapshots);
      container.querySelector("#snap-count").textContent = data.snapshots.length;
      bindSnapshotRowActions();
      notify(`Created snapshot: ${data.snapshot.filename}`);
    } catch (err) {
      notify(err.message);
    }
  });

  container.querySelector("#download-backup-btn").addEventListener("click", async () => {
    try {
      const res = await apiFetch("/api/backup/export");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ft_backup_${state.user.username}_${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("JSON backup downloaded!");
    } catch (err) {
      notify(err.message);
    }
  });

  container.querySelector("#restore-backup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fileInput = container.querySelector("#backup-file");
    if (!fileInput.files.length) return;

    if (!confirm("Restoring a backup will replace your current categories, exercises, and logs. Continue?")) {
      return;
    }

    const formData = new FormData();
    formData.append("file", fileInput.files[0]);

    try {
      const res = await apiFetch("/api/backup/import", {
        method: "POST",
        body: formData,
      });
      const result = await res.json();
      notify(`Restored ${result.exercises} exercises & ${result.workout_logs} logs!`);
      await reloadAll();
    } catch (err) {
      notify(err.message);
    }
  });

  container.querySelector("#logout-btn").addEventListener("click", () => {
    clearToken();
    window.dispatchEvent(new Event("auth:logout"));
  });
}
