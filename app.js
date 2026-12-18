const SOURCE_URL =
  "https://github.com/u6746581-cmd/collab-informatics-week-4/patients.json";

const clinicNameEl = document.querySelector("#clinic-name");
const summaryTotalEl = document.querySelector("#summary-total");
const summaryCriticalEl = document.querySelector("#summary-critical");
const summaryStableEl = document.querySelector("#summary-stable");
const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
const patientCountEl = document.querySelector("#patient-count");
const errorBannerEl = document.querySelector("#error-banner");
const errorMessageEl = document.querySelector("#error-message");
const retryBtn = document.querySelector("#retry-btn");
const refreshBtn = document.querySelector("#refresh-btn");
const loadingStateEl = document.querySelector("#loading-state");
const patientListEl = document.querySelector("#patient-list");
const emptyStateEl = document.querySelector("#empty-state");
const emptyMessageEl = document.querySelector("#empty-message");
const resetFilterBtn = document.querySelector("#reset-filter-btn");
const cardTemplate = document.querySelector("#patient-card-template");

let allPatients = [];
let activeFilter = "all";
let hasLoaded = false;
let latestRequestId = 0;

/**
 * Converts a standard or shorthand github.com file URL into its CORS-enabled
 * raw.githubusercontent.com endpoint so fetch() can read the JSON directly.
 */
function toFetchableUrl(url) {
  const parsed = new URL(url);
  if (parsed.hostname === "github.com" || parsed.hostname === "www.github.com") {
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 3) {
      const [owner, repo, ...rest] = segments;
      if ((rest[0] === "blob" || rest[0] === "raw") && rest.length >= 3) {
        const branch = rest[1];
        const filePath = rest.slice(2).join("/");
        return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      }
      return `https://raw.githubusercontent.com/${owner}/${repo}/main/${rest.join("/")}`;
    }
  }
  return url;
}

function formatStatus(status) {
  const normalized = String(status ?? "").trim();
  if (!normalized) {
    return "Unknown";
  }
  return normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase();
}

function setLoading(isLoading) {
  loadingStateEl.hidden = !isLoading;
  refreshBtn.disabled = isLoading;
  if (isLoading) {
    errorBannerEl.hidden = true;
    emptyStateEl.hidden = true;
    patientListEl.replaceChildren();
    patientCountEl.textContent = "Loading...";
  }
}

function showError(message) {
  errorMessageEl.textContent = message;
  errorBannerEl.hidden = false;
  loadingStateEl.hidden = true;
  emptyStateEl.hidden = true;
  patientListEl.replaceChildren();
  patientCountEl.textContent = "";
  summaryTotalEl.textContent = "—";
  summaryCriticalEl.textContent = "—";
  summaryStableEl.textContent = "—";
}

function updateSummary() {
  const total = allPatients.length;
  const critical = allPatients.filter(
    (patient) => String(patient.status ?? "").toLowerCase() === "critical"
  ).length;
  const stable = allPatients.filter(
    (patient) => String(patient.status ?? "").toLowerCase() === "stable"
  ).length;

  summaryTotalEl.textContent = String(total);
  summaryCriticalEl.textContent = String(critical);
  summaryStableEl.textContent = String(stable);
}

function createPatientCard(patient) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const statusLower = String(patient.status ?? "").trim().toLowerCase();

  const nameEl = card.querySelector(".patient-name");
  nameEl.textContent = patient.name ?? "Unnamed patient";

  const metaParts = [patient.id, patient.contact?.phone].filter(Boolean);
  const metaEl = card.querySelector(".patient-meta");
  metaEl.textContent = metaParts.join(" · ");

  const statusEl = card.querySelector(".patient-status");
  const statusTextEl = card.querySelector(".status-text");
  const criticalIcon = card.querySelector(".status-icon-critical");
  const stableIcon = card.querySelector(".status-icon-stable");

  statusTextEl.textContent = formatStatus(patient.status);
  if (statusLower === "critical") {
    statusEl.classList.add("is-critical");
    criticalIcon.hidden = false;
  } else if (statusLower === "stable") {
    statusEl.classList.add("is-stable");
    stableIcon.hidden = false;
  }

  card.querySelector(".patient-condition").textContent =
    patient.condition ?? "Not recorded";
  card.querySelector(".patient-ward").textContent = patient.ward ?? "Not recorded";
  card.querySelector(".patient-language").textContent =
    patient.contact?.preferredLanguage ?? "Not recorded";

  const allergiesEl = card.querySelector(".patient-allergies");
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item) => String(item).trim().length > 0)
    : [];

  if (allergies.length > 0) {
    allergiesEl.textContent = allergies.join(", ");
  } else {
    allergiesEl.textContent = "None recorded";
    allergiesEl.classList.add("is-muted");
  }

  const observationListEl = card.querySelector(".observation-list");
  const observations = Array.isArray(patient.observations) ? patient.observations : [];

  if (observations.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "observation-item observation-empty";
    emptyItem.textContent = "None recorded";
    observationListEl.append(emptyItem);
  } else {
    observations.forEach((obs) => {
      const item = document.createElement("li");
      item.className = "observation-item";
      const code = obs?.code ?? "";
      const value = obs?.value ?? "";
      const unit = obs?.unit ?? "";
      item.textContent = [code, value, unit].filter((part) => part !== "").join(" ");
      observationListEl.append(item);
    });
  }

  return card;
}

function renderPatients() {
  if (!hasLoaded) {
    return;
  }

  const visiblePatients = allPatients.filter((patient) => {
    if (activeFilter === "all") {
      return true;
    }
    return String(patient.status ?? "").trim().toLowerCase() === activeFilter;
  });

  patientListEl.replaceChildren();
  patientCountEl.textContent = `${visiblePatients.length} of ${allPatients.length} patients shown`;

  if (visiblePatients.length === 0) {
    emptyMessageEl.textContent =
      allPatients.length === 0
        ? "No patient records were found in patients.json."
        : `No ${activeFilter} patients are currently listed.`;
    resetFilterBtn.hidden = activeFilter === "all";
    emptyStateEl.hidden = false;
    return;
  }

  emptyStateEl.hidden = true;
  const fragment = document.createDocumentFragment();
  visiblePatients.forEach((patient) => {
    fragment.append(createPatientCard(patient));
  });
  patientListEl.append(fragment);
}

function setFilter(nextFilter) {
  activeFilter = nextFilter;
  filterButtons.forEach((button) => {
    const isActive = button.dataset.filter === nextFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  renderPatients();
}

async function loadPatients() {
  const requestId = ++latestRequestId;
  hasLoaded = false;
  setLoading(true);

  try {
    const fetchUrl = toFetchableUrl(SOURCE_URL);
    const response = await fetch(fetchUrl, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`Could not load patient data (HTTP ${response.status}).`);
    }

    const data = await response.json();

    if (!data?.clinic || !Array.isArray(data.clinic.patients)) {
      throw new Error("Invalid JSON format: expected an array at data.clinic.patients.");
    }

    if (requestId !== latestRequestId) {
      return;
    }

    clinicNameEl.textContent = data.clinic.name ?? "Riverside";
    allPatients = data.clinic.patients;
    hasLoaded = true;
    errorBannerEl.hidden = true;
    loadingStateEl.hidden = true;
    updateSummary();
    renderPatients();
  } catch (error) {
    if (requestId !== latestRequestId) {
      return;
    }
    const message =
      error instanceof Error && error.message
        ? error.message
        : "An unexpected error occurred while loading patient records.";
    showError(message);
  } finally {
    if (requestId === latestRequestId) {
      refreshBtn.disabled = false;
    }
  }
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setFilter(button.dataset.filter ?? "all");
  });
});

resetFilterBtn.addEventListener("click", () => setFilter("all"));
refreshBtn.addEventListener("click", () => loadPatients());
retryBtn.addEventListener("click", () => loadPatients());

loadPatients();
