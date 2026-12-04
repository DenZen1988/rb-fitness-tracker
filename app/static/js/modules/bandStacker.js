export function renderBandStacker(container, bands, initialText = "") {
  if (!bands || bands.length === 0) {
    container.innerHTML = `
      <input type="text" class="stacker-text-input" value="${initialText}" placeholder="e.g., Orange + Black Band (or add bands in Library tab)" />
    `;
    return {
      getValue: () => container.querySelector(".stacker-text-input").value.trim(),
      setFromDefault: (val) => {
        container.querySelector(".stacker-text-input").value = val || "";
      },
    };
  }

  let selectedIds = new Set();

  function syncSelectionFromText(text) {
    selectedIds.clear();
    if (!text) return;
    const lower = text.toLowerCase();
    bands.forEach((b) => {
      if (lower.includes(b.name.toLowerCase())) {
        selectedIds.add(b.id);
      }
    });
  }

  function formatNumber(num) {
    return Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, "");
  }

  function formatSummary() {
    const chosen = bands.filter((b) => selectedIds.has(b.id));
    if (chosen.length === 0) return "";
    const names = chosen.map((b) => b.name).join(" + ");
    const totalRes = chosen.reduce((sum, b) => sum + Number(b.resistance || 0), 0);
    const unit = chosen[0].unit || "kg";
    if (totalRes > 0) {
      return `${names} (${formatNumber(totalRes)} ${unit})`;
    }
    return names;
  }

  function render() {
    const summaryText = formatSummary();
    container.innerHTML = `
      <div class="band-stack-grid">
        ${bands
          .map(
            (b) => `
          <button type="button" class="band-pill ${selectedIds.has(b.id) ? "selected" : ""}" data-band-id="${b.id}">
            <span class="band-dot" style="background-color: ${b.color};"></span>
            <span>${b.name}</span>
            ${Number(b.resistance) > 0 ? `<span style="color:var(--text-secondary);font-size:0.75rem;">${formatNumber(Number(b.resistance))} ${b.unit}</span>` : ""}
          </button>
        `
          )
          .join("")}
      </div>
      <div class="band-stack-summary ${summaryText ? "" : "hidden"}">
        Stacked: ${summaryText}
      </div>
      <input type="text" class="stacker-text-input" value="${summaryText || initialText}" placeholder="Tap bands above to stack, or type custom..." />
    `;

    container.querySelectorAll(".band-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const id = Number(pill.dataset.bandId);
        if (selectedIds.has(id)) {
          selectedIds.delete(id);
        } else {
          selectedIds.add(id);
        }
        render();
      });
    });
  }

  syncSelectionFromText(initialText);
  render();

  return {
    getValue: () => container.querySelector(".stacker-text-input").value.trim(),
    setFromDefault: (val) => {
      syncSelectionFromText(val);
      render();
      if (!formatSummary()) {
        container.querySelector(".stacker-text-input").value = val || "";
      }
    },
  };
}
