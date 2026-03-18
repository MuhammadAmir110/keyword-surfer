const state = {
  mode: null,
  result: null,
  keywords: [],
  filteredKeywords: []
};

const refs = {
  form: document.getElementById("keyword-form"),
  urlInput: document.getElementById("url-input"),
  locationInput: document.getElementById("location-input"),
  languageInput: document.getElementById("language-input"),
  limitInput: document.getElementById("limit-input"),
  submitButton: document.getElementById("submit-button"),
  statusBanner: document.getElementById("status-banner"),
  resultsCaption: document.getElementById("results-caption"),
  summaryGrid: document.getElementById("summary-grid"),
  noteList: document.getElementById("note-list"),
  signalsPanel: document.getElementById("signals-panel"),
  signalTitle: document.getElementById("signal-title"),
  signalDescription: document.getElementById("signal-description"),
  signalHeadings: document.getElementById("signal-headings"),
  signalMetaKeywords: document.getElementById("signal-meta-keywords"),
  resultsBody: document.getElementById("results-body"),
  tableFilter: document.getElementById("table-filter"),
  exportButton: document.getElementById("export-button"),
  metricHeader: document.getElementById("metric-header"),
  intentHeader: document.getElementById("intent-header"),
  difficultyHeader: document.getElementById("difficulty-header"),
  pageHeader: document.getElementById("page-header"),
  heroSource: document.getElementById("hero-source"),
  heroCount: document.getElementById("hero-count"),
  heroPrimary: document.getElementById("hero-primary"),
  heroScope: document.getElementById("hero-scope")
};

refs.form.addEventListener("submit", handleSubmit);
refs.tableFilter.addEventListener("input", handleFilterInput);
refs.exportButton.addEventListener("click", exportCsv);

renderInitialState("No lookup has been run yet.");

async function handleSubmit(event) {
  event.preventDefault();

  const payload = {
    url: refs.urlInput.value.trim(),
    location: refs.locationInput.value.trim(),
    language: refs.languageInput.value.trim(),
    limit: Number.parseInt(refs.limitInput.value, 10) || 100
  };

  setLoading(true);
  showStatus("Looking up keywords. This can take a few seconds.", "warn");

  try {
    if (window.location.protocol === "file:") {
      throw new Error(
        "This tool cannot run from a direct file open. Please run it on Vercel or another server so /api/keywords is available."
      );
    }

    const response = await fetch("/api/keywords", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await readApiResponse(response);

    if (!response.ok || !data.ok) {
      throw new Error(data.message || "Keyword lookup failed.");
    }

    state.mode = data.mode;
    state.result = data;
    state.keywords = Array.isArray(data.keywords) ? data.keywords : [];
    state.filteredKeywords = [...state.keywords];

    refs.tableFilter.value = "";
    refs.tableFilter.disabled = state.keywords.length === 0;
    refs.exportButton.disabled = state.keywords.length === 0;

    renderLookup(data);
    showStatus(buildModeBanner(data), data.mode === "ranking" ? "success" : "warn");
  } catch (error) {
    const friendlyMessage = normalizeClientError(error);
    state.mode = null;
    state.result = null;
    state.keywords = [];
    state.filteredKeywords = [];
    refs.tableFilter.disabled = true;
    refs.exportButton.disabled = true;
    renderInitialState(friendlyMessage);
    showStatus(friendlyMessage, "error");
  } finally {
    setLoading(false);
  }
}

function handleFilterInput() {
  if (!state.keywords.length) {
    return;
  }

  const needle = refs.tableFilter.value.trim().toLowerCase();

  if (!needle) {
    state.filteredKeywords = [...state.keywords];
  } else {
    state.filteredKeywords = state.keywords.filter((item) => {
      const haystack = [
        item.keyword,
        item.url,
        item.relativeUrl,
        item.title,
        item.intent,
        item.matchedIn
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(needle);
    });
  }

  renderTable();
}

function renderLookup(data) {
  const { mode, summary, notes, target, signals } = data;

  refs.resultsCaption.textContent =
    mode === "ranking"
      ? `Live ranking keywords for ${target.displayTarget} in ${summary.location}, ${summary.language}.`
      : `Fallback keyword ideas generated from the public page content at ${target.displayTarget}.`;

  renderSummaryCards(data);
  renderNotes(notes || []);
  renderHeroStats(data);
  renderSignals(signals || null);
  renderTableHeaders(mode);
  renderTable();
}

function renderSummaryCards(data) {
  const cards = data.mode === "ranking" ? buildRankingCards(data) : buildFallbackCards(data);

  if (!cards.length) {
    refs.summaryGrid.innerHTML = "";
    return;
  }

  refs.summaryGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="summary-card">
          <p class="summary-label">${escapeHtml(card.label)}</p>
          <p class="summary-value">${escapeHtml(card.value)}</p>
          <p class="summary-note">${escapeHtml(card.note || "")}</p>
        </article>
      `
    )
    .join("");
}

function renderNotes(notes) {
  if (!notes.length) {
    refs.noteList.innerHTML = "";
    return;
  }

  refs.noteList.innerHTML = notes
    .map((note) => `<div class="note-item">${escapeHtml(note)}</div>`)
    .join("");
}

function renderSignals(signals) {
  if (!signals) {
    refs.signalsPanel.classList.add("is-hidden");
    refs.signalTitle.textContent = "-";
    refs.signalDescription.textContent = "-";
    refs.signalHeadings.textContent = "-";
    refs.signalMetaKeywords.textContent = "-";
    return;
  }

  refs.signalsPanel.classList.remove("is-hidden");
  refs.signalTitle.textContent = signals.title || "-";
  refs.signalDescription.textContent = signals.metaDescription || "-";
  refs.signalHeadings.textContent =
    Array.isArray(signals.headings) && signals.headings.length
      ? signals.headings.slice(0, 6).join(" | ")
      : "-";
  refs.signalMetaKeywords.textContent = signals.metaKeywords || "-";
}

function renderTableHeaders(mode) {
  if (mode === "ranking") {
    refs.metricHeader.textContent = "Position";
    refs.intentHeader.textContent = "Intent";
    refs.difficultyHeader.textContent = "Difficulty";
    refs.pageHeader.textContent = "Ranking page";
    return;
  }

  refs.metricHeader.textContent = "Signal score";
  refs.intentHeader.textContent = "Signal source";
  refs.difficultyHeader.textContent = "Confidence";
  refs.pageHeader.textContent = "Matched in";
}

function renderTable() {
  if (!state.filteredKeywords.length) {
    renderTableEmptyMessage(
      state.keywords.length
        ? "No rows match the current filter."
        : "No keyword rows are available for this lookup."
    );
    return;
  }

  refs.resultsBody.innerHTML = state.filteredKeywords.map(renderTableRow).join("");
}

function renderTableRow(item) {
  if (state.mode === "ranking") {
    return `
      <tr>
        <td>
          <span class="keyword-main">${escapeHtml(item.keyword || "-")}</span>
          <span class="keyword-sub">${escapeHtml(item.title || item.relativeUrl || "No title available")}</span>
        </td>
        <td>${renderMetricPill(item.position, item.rankChange)}</td>
        <td>${escapeHtml(formatNumber(item.searchVolume) || "n/a")}</td>
        <td>${escapeHtml(item.intent || "n/a")}</td>
        <td>${escapeHtml(formatNumber(item.difficulty) || "n/a")}</td>
        <td>
          <span class="keyword-main">${escapeHtml(item.relativeUrl || item.url || "n/a")}</span>
          <span class="keyword-sub">${escapeHtml(buildRankingSubcopy(item))}</span>
        </td>
      </tr>
    `;
  }

  return `
    <tr>
      <td>
        <span class="keyword-main">${escapeHtml(item.keyword || "-")}</span>
        <span class="keyword-sub">${escapeHtml(item.title || "Extracted from public page content")}</span>
      </td>
      <td>${renderFallbackScore(item.score)}</td>
      <td>${escapeHtml("n/a")}</td>
      <td>${escapeHtml(item.source || "On-page signal")}</td>
      <td>${escapeHtml(item.confidence || "medium")}</td>
      <td>
        <span class="keyword-main">${escapeHtml(item.matchedIn || "title / headings / body")}</span>
        <span class="keyword-sub">${escapeHtml(item.url || "-")}</span>
      </td>
    </tr>
  `;
}

function renderMetricPill(position, rankChange) {
  const tone = rankChange?.isUp ? "is-good" : rankChange?.isDown ? "is-warn" : "";
  const label = position ? `#${formatNumber(position)}` : "n/a";
  const change = rankChange?.isNew
    ? "New"
    : rankChange?.isUp
      ? "Up"
      : rankChange?.isDown
        ? "Down"
        : "Stable";

  return `<span class="result-pill ${tone}">${escapeHtml(label)} - ${escapeHtml(change)}</span>`;
}

function renderFallbackScore(score) {
  return `<span class="result-pill">${escapeHtml(String(formatNumber(score) || "0"))}</span>`;
}

function buildRankingCards(data) {
  const summary = data.summary || {};
  return [
    {
      label: "Data Source",
      value: data.dataSource || "DataForSEO Labs",
      note: "Secure server-side lookup"
    },
    {
      label: "Keywords Returned",
      value: formatNumber(summary.returnedCount) || "0",
      note: `of ${formatNumber(summary.totalAvailable) || "0"} known results`
    },
    {
      label: "Average Position",
      value: summary.averagePosition ? `#${summary.averagePosition}` : "n/a",
      note: "Across returned keyword rows"
    },
    {
      label: "Top 10 Keywords",
      value: formatNumber(summary.top10Count) || "0",
      note: "Organic top ten coverage"
    },
    {
      label: "Est. Traffic",
      value: formatDecimal(summary.estimatedTraffic) || "n/a",
      note: "Provider estimated traffic volume"
    },
    {
      label: "Est. Paid Cost",
      value: formatMoney(summary.estimatedPaidCost) || "n/a",
      note: "Equivalent PPC cost estimate"
    }
  ];
}

function buildFallbackCards(data) {
  const summary = data.summary || {};
  return [
    {
      label: "Mode",
      value: "On-page fallback",
      note: "Not live SERP data"
    },
    {
      label: "Keyword Ideas",
      value: formatNumber(summary.returnedCount) || "0",
      note: "Weighted phrases from page content"
    },
    {
      label: "Top Score",
      value: formatNumber(summary.topScore) || "0",
      note: "Highest weighted phrase"
    },
    {
      label: "Words Scanned",
      value: formatNumber(summary.wordCount) || "0",
      note: "Useful body tokens processed"
    },
    {
      label: "Heading Signals",
      value: formatNumber(summary.headingSignals) || "0",
      note: "H1-H3 elements collected"
    },
    {
      label: "Page Title",
      value: summary.hasTitle ? "Present" : "Missing",
      note: "Strongest on-page signal"
    }
  ];
}

function renderHeroStats(data) {
  const summary = data.summary || {};

  refs.heroSource.textContent =
    data.mode === "ranking" ? "Live ranking mode" : "Fallback signal mode";
  refs.heroCount.textContent = formatNumber(summary.returnedCount) || "0";
  refs.heroScope.textContent = `${summary.location || "-"} / ${summary.language || "-"}`;

  if (data.mode === "ranking") {
    refs.heroPrimary.textContent = summary.averagePosition ? `#${summary.averagePosition}` : "n/a";
    return;
  }

  refs.heroPrimary.textContent = summary.topScore ? String(summary.topScore) : "n/a";
}

function renderTableEmptyMessage(message) {
  refs.resultsBody.innerHTML = `
    <tr>
      <td colspan="6" class="empty-row">${escapeHtml(message)}</td>
    </tr>
  `;
}

function renderInitialState(message) {
  refs.resultsCaption.textContent = "Run a lookup to fill the results table and summary cards.";
  refs.summaryGrid.innerHTML = "";
  refs.noteList.innerHTML = "";
  refs.signalsPanel.classList.add("is-hidden");
  refs.heroSource.textContent = "Waiting";
  refs.heroCount.textContent = "0";
  refs.heroPrimary.textContent = "n/a";
  refs.heroScope.textContent = "-";
  renderTableEmptyMessage(message);
}

function setLoading(isLoading) {
  refs.submitButton.disabled = isLoading;
  refs.submitButton.textContent = isLoading ? "Looking up..." : "Find Keywords";
}

function showStatus(message, tone) {
  refs.statusBanner.textContent = message;
  refs.statusBanner.dataset.tone = tone;
  refs.statusBanner.classList.remove("is-hidden");
}

function buildModeBanner(data) {
  if (data.mode === "ranking") {
    return "Live ranking lookup completed. The table now shows provider-backed ranking keywords.";
  }

  return "Fallback mode completed. These are page-content keyword ideas, not verified search rankings.";
}

function buildRankingSubcopy(item) {
  const bits = [];

  if (item.url) {
    bits.push(item.url);
  }

  if (item.trendMonthly !== null && item.trendMonthly !== undefined) {
    bits.push(`monthly trend ${item.trendMonthly > 0 ? "+" : ""}${item.trendMonthly}`);
  }

  if (item.etv !== null && item.etv !== undefined) {
    bits.push(`ETV ${formatDecimal(item.etv)}`);
  }

  return bits.join(" | ") || "No extra page metrics available";
}

async function readApiResponse(response) {
  const rawText = await response.text();

  if (!rawText) {
    return {};
  }

  try {
    return JSON.parse(rawText);
  } catch (error) {
    if (!response.ok) {
      return {
        ok: false,
        message: `The API endpoint returned ${response.status} ${response.statusText || "without JSON"}.`
      };
    }

    throw new Error("The API returned an unexpected response format.");
  }
}

function normalizeClientError(error) {
  const message = error?.message || "Keyword lookup failed.";

  if (
    message === "Failed to fetch" ||
    message === "Load failed" ||
    message.includes("NetworkError")
  ) {
    return "The browser could not reach /api/keywords. If you opened index.html directly, deploy or run this project on a server first.";
  }

  return message;
}

function exportCsv() {
  if (!state.filteredKeywords.length) {
    return;
  }

  const headers =
    state.mode === "ranking"
      ? ["keyword", "position", "search_volume", "intent", "difficulty", "url", "title"]
      : ["keyword", "signal_score", "source", "confidence", "matched_in", "url", "title"];

  const rows = state.filteredKeywords.map((item) =>
    state.mode === "ranking"
      ? [
          item.keyword,
          item.position,
          item.searchVolume,
          item.intent,
          item.difficulty,
          item.url,
          item.title
        ]
      : [item.keyword, item.score, item.source, item.confidence, item.matchedIn, item.url, item.title]
  );

  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((value) => {
          const text = value === null || value === undefined ? "" : String(value);
          return `"${text.replace(/"/g, '""')}"`;
        })
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const safeTarget = (state.result?.target?.displayTarget || "keywords")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  link.href = URL.createObjectURL(blob);
  link.download = `${safeTarget || "keywords"}-${state.mode || "lookup"}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "";
  }

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: Number(value) % 1 === 0 ? 0 : 1
  }).format(Number(value));
}

function formatDecimal(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "";
  }

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  }).format(Number(value));
}

function formatMoney(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(Number(value));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
