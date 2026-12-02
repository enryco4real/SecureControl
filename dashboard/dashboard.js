import { auth } from "../shared/firebaseConfig.js";
import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";

const userEmailEl = document.getElementById("user-email");
const logoutButton = document.getElementById("logout-button");
const emptyState = document.getElementById("empty-state");
const dashboardData = document.getElementById("dashboard-data");
const seedButton = document.getElementById("seed-button");

const countTotal = document.getElementById("count-total");
const countOnline = document.getElementById("count-online");
const countOffline = document.getElementById("count-offline");
const countAlerts = document.getElementById("count-alerts");

const filtersEl = document.getElementById("filters");
const deviceList = document.getElementById("device-list");
const alertList = document.getElementById("alert-list");
const alertsEmpty = document.getElementById("alerts-empty");

// add device window
const addButtons = [
  document.getElementById("add-device-button"),
  document.getElementById("empty-add-button"),
];
const addModal = document.getElementById("add-modal");
const addForm = document.getElementById("add-form");
const addCancel = document.getElementById("add-cancel");
const addMessage = document.getElementById("add-message");
const presetSelect = document.getElementById("device-preset");
const typeSelect = document.getElementById("device-type");
const nameInput = document.getElementById("device-name");
const locationInput = document.getElementById("device-location");
const statusSelect = document.getElementById("device-status");

// delete confirmation window
const confirmModal = document.getElementById("confirm-modal");
const confirmText = document.getElementById("confirm-text");
const confirmCancel = document.getElementById("confirm-cancel");
const confirmDelete = document.getElementById("confirm-delete");

// stream url field (cameras only)
const streamField = document.getElementById("stream-field");
const streamInput = document.getElementById("device-stream");

// camera view window
const cameraModal = document.getElementById("camera-modal");
const cameraTitle = document.getElementById("camera-title");
const cameraLocation = document.getElementById("camera-location");
const cameraStatus = document.getElementById("camera-status");
const cameraScreen = document.getElementById("camera-screen");
const cameraLive = document.getElementById("camera-live");
const cameraPlaceholder = document.getElementById("camera-placeholder");
const cameraPlaceholderTitle = document.getElementById("camera-placeholder-title");
const cameraPlaceholderText = document.getElementById("camera-placeholder-text");
const cameraClose = document.getElementById("camera-close");

// simulated devices used to populate the dashboard (no real hardware available)
// to test a real image later, add a `streamUrl` (and optionally `streamType`) to a camera here
const SAMPLE_DEVICES = [
  { id: "camera-entrada", name: "Câmera da entrada", type: "camera", location: "Entrada principal", status: "online" },
  { id: "camera-garagem", name: "Câmera da garagem", type: "camera", location: "Garagem", status: "online" },
  { id: "camera-corredor", name: "Câmera do corredor", type: "camera", location: "Corredor", status: "offline" },
  { id: "sensor-movimento", name: "Sensor de movimento", type: "sensor", location: "Sala", status: "online" },
  { id: "sensor-porta", name: "Sensor de porta", type: "sensor", location: "Entrada principal", status: "online" },
  { id: "sensor-janela", name: "Sensor de janela", type: "sensor", location: "Quintal", status: "online" },
  { id: "alarme-principal", name: "Alarme principal", type: "alarm", location: "Entrada principal", status: "online" },
  { id: "sirene-externa", name: "Sirene externa", type: "alarm", location: "Garagem", status: "online" },
];

// icons (lucide) keyed by device type
const DEVICE_ICONS = {
  camera: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  sensor: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  alarm: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
};

const TRASH_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;

const SEVERITY_LABELS = { high: "Alta", medium: "Média", low: "Baixa" };

const HOUR = 60 * 60 * 1000;

// offline devices were last seen a few hours ago, online ones are seen right now
function buildLastSeen(status) {
  return new Date(status === "offline" ? Date.now() - 3 * HOUR : Date.now());
}

function createSampleDevices() {
  return SAMPLE_DEVICES.map((device) => ({
    ...device,
    lastSeen: buildLastSeen(device.status),
    simulated: true,
  }));
}

// everything below lives only in memory: nothing is saved or read from a database,
// so reloading the page goes back to the sample devices
let devices = createSampleDevices();
let alerts = []; // alerts are not simulated yet, so this panel stays empty
let activeFilter = "all";
let deviceToDelete = null;

// route guard: only lets the page render if there's an active session
onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "../login/login.html";
    return;
  }

  userEmailEl.textContent = user.email;
  render();
});

// small helper to build elements without using innerHTML for stored data
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// "agora", "há 5 min", "há 3 h" or the date for older values
function formatRelative(date) {
  if (!date) return "—";

  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));

  if (seconds < 60) return "agora";
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `há ${Math.floor(seconds / 3600)} h`;

  return date.toLocaleDateString("pt-BR");
}

function render() {
  const hasDevices = devices.length > 0;

  emptyState.hidden = hasDevices;
  dashboardData.hidden = !hasDevices;

  if (!hasDevices) return;

  renderSummary();
  renderFilters();
  renderDevices();
  renderAlerts();
}

function renderSummary() {
  countTotal.textContent = devices.length;
  countOnline.textContent = devices.filter((d) => d.status === "online").length;
  countOffline.textContent = devices.filter((d) => d.status === "offline").length;
  countAlerts.textContent = alerts.filter((a) => !a.acknowledged).length;
}

// keeps the counters inside the filter buttons up to date
function renderFilters() {
  filtersEl.querySelectorAll(".filter-btn").forEach((button) => {
    const filter = button.dataset.filter;
    const label = button.dataset.label || button.textContent.replace(/\s*\(\d+\)$/, "");
    const total =
      filter === "all" ? devices.length : devices.filter((d) => d.type === filter).length;

    button.dataset.label = label;
    button.textContent = `${label} (${total})`;
    button.classList.toggle("active", filter === activeFilter);
  });
}

function renderDevices() {
  const sorted = [...devices].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const visible =
    activeFilter === "all" ? sorted : sorted.filter((d) => d.type === activeFilter);

  deviceList.replaceChildren();

  if (visible.length === 0) {
    deviceList.append(el("p", "panel-empty", "Nenhum dispositivo deste tipo."));
    return;
  }

  visible.forEach((device) => {
    const card = el("article", `device-card ${device.status}${device.type === "camera" ? " clickable" : ""}`);

    // cameras open the view window when clicked (or when pressing Enter / Space)
    if (device.type === "camera") {
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Abrir câmera ${device.name}`);
      card.addEventListener("click", () => openCamera(device));
      card.addEventListener("keydown", (event) => {
        if (event.target !== card || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        openCamera(device);
      });
    }

    const top = el("div", "device-top");
    const icon = el("span", "device-icon");
    icon.innerHTML = DEVICE_ICONS[device.type] || DEVICE_ICONS.sensor; // static markup only

    const info = el("div", "device-info");
    info.append(el("p", "device-name", device.name), el("p", "device-location", device.location));

    const remove = el("button", "device-delete");
    remove.type = "button";
    remove.title = "Excluir";
    remove.setAttribute("aria-label", `Excluir ${device.name}`);
    remove.innerHTML = TRASH_ICON; // static markup only
    remove.addEventListener("click", (event) => {
      event.stopPropagation(); // does not open the camera window behind the button
      askDelete(device);
    });

    top.append(icon, info, remove);

    const bottom = el("div", "device-bottom");
    const status = el("span", `status ${device.status}`);
    status.append(el("i", `dot ${device.status}`), document.createTextNode(device.status === "online" ? "Online" : "Offline"));
    bottom.append(status, el("span", "device-seen", `Visto ${formatRelative(device.lastSeen)}`));

    card.append(top, bottom);
    deviceList.append(card);
  });
}

function renderAlerts() {
  alertList.replaceChildren();
  alertsEmpty.hidden = alerts.length > 0;

  alerts.forEach((alert) => {
    const item = el("li", `alert-item${alert.acknowledged ? " acknowledged" : ""}`);

    const top = el("div", "alert-top");
    top.append(
      el("span", `severity ${alert.severity}`, SEVERITY_LABELS[alert.severity] || "—"),
      el("span", "alert-time", formatRelative(alert.createdAt)),
    );

    item.append(top, el("p", "alert-message", alert.message), el("p", "alert-device", alert.deviceName));

    if (!alert.acknowledged) {
      const ack = el("button", "ack-button", "Reconhecer");
      ack.type = "button";
      ack.addEventListener("click", () => acknowledgeAlert(alert.id));
      item.append(ack);
    }

    alertList.append(item);
  });
}

// marks an alert as acknowledged
function acknowledgeAlert(alertId) {
  const alert = alerts.find((a) => a.id === alertId);
  if (alert) alert.acknowledged = true;

  render();
}

// filter buttons
filtersEl.addEventListener("click", (event) => {
  const button = event.target.closest(".filter-btn");
  if (!button) return;

  activeFilter = button.dataset.filter;
  renderFilters();
  renderDevices();
});

// keeps the relative times ("há 5 min") fresh
setInterval(() => {
  if (devices.length > 0) {
    renderDevices();
    renderAlerts();
  }
}, 30000);

// readable id: "camera-do-quintal-k3x9"
function slugify(text) {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || "dispositivo"
  );
}

function newDeviceId(name) {
  return `${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`;
}

// ---------- add one device ----------

// fills the preset list with sample devices that are not in the dashboard yet
function fillPresets() {
  presetSelect.replaceChildren(new Option("Personalizado (preencher manualmente)", ""));

  SAMPLE_DEVICES.filter((sample) => !devices.some((d) => d.id === sample.id)).forEach((sample) => {
    presetSelect.append(new Option(`${sample.name} — ${sample.location}`, sample.id));
  });
}

// the stream url only makes sense for cameras (disabled fields are skipped by form validation)
function syncStreamField() {
  const isCamera = typeSelect.value === "camera";

  streamField.hidden = !isCamera;
  streamInput.disabled = !isCamera;
  if (!isCamera) streamInput.value = "";
}

function openAddModal() {
  addForm.reset();
  syncStreamField();
  addMessage.textContent = "";

  fillPresets();
  addModal.showModal();
  nameInput.focus();
}

addButtons.forEach((button) => button.addEventListener("click", openAddModal));
addCancel.addEventListener("click", () => addModal.close());
typeSelect.addEventListener("change", syncStreamField);

// choosing a sample fills the form (the user can still edit it)
presetSelect.addEventListener("change", () => {
  const sample = SAMPLE_DEVICES.find((s) => s.id === presetSelect.value);
  if (!sample) return;

  typeSelect.value = sample.type;
  nameInput.value = sample.name;
  locationInput.value = sample.location;
  statusSelect.value = sample.status;
  syncStreamField();
});

addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addMessage.textContent = "";

  const name = nameInput.value.trim();
  const location = locationInput.value.trim();

  if (!name || !location) {
    addMessage.textContent = "Preencha o nome e o local do dispositivo.";
    return;
  }

  const status = statusSelect.value;
  const streamUrl = streamInput.value.trim();

  // only http(s) addresses are accepted for the camera stream
  if (streamUrl && !isValidStreamUrl(streamUrl)) {
    addMessage.textContent = "A URL da transmissão deve começar com http:// ou https://.";
    return;
  }

  devices.push({
    id: presetSelect.value || newDeviceId(name),
    name,
    type: typeSelect.value,
    location,
    status,
    lastSeen: buildLastSeen(status),
    simulated: true,
    ...(streamUrl ? { streamUrl } : {}),
  });

  addModal.close();
  render();
});

// closes the window when clicking on the dark area around it
[addModal, confirmModal, cameraModal].forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });
});

// ---------- delete one device ----------

function askDelete(device) {
  deviceToDelete = device;
  confirmText.textContent = `Excluir "${device.name}" (${device.location})? Essa ação não pode ser desfeita.`;

  confirmModal.showModal();
}

confirmCancel.addEventListener("click", () => confirmModal.close());

confirmDelete.addEventListener("click", () => {
  if (!deviceToDelete) return;

  devices = devices.filter((d) => d.id !== deviceToDelete.id);
  deviceToDelete = null;

  confirmModal.close();
  render();
});

// ---------- camera view ----------

function isValidStreamUrl(url) {
  return /^https?:\/\//i.test(url);
}

// picks how to display the stream when the device has no explicit streamType
function guessStreamType(url) {
  const path = url.split("?")[0].toLowerCase();

  // note: .m3u8 (HLS) plays natively only on Safari; other browsers need the hls.js library
  if (/\.(mp4|webm|ogg|m3u8)$/.test(path)) return "video";

  // MJPEG streams and snapshot urls work as a plain image
  return "image";
}

// ===== PLUG-IN POINT FOR THE REAL CAMERAS =====
// When a device has a `streamUrl` (and optionally `streamType`: "image" | "video" | "iframe"),
// the image is mounted inside the camera screen.
// To use another technology (WebRTC, hls.js, a player library...), change only this function.
// Returns true when something was mounted, false when there is no stream to show.
function mountCameraStream(container, device) {
  if (!device.streamUrl || !isValidStreamUrl(device.streamUrl)) return false;

  const type = device.streamType || guessStreamType(device.streamUrl);
  let node;

  if (type === "video") {
    node = document.createElement("video");
    node.src = device.streamUrl;
    node.autoplay = true;
    node.muted = true;
    node.controls = true;
    node.playsInline = true;
  } else if (type === "iframe") {
    node = document.createElement("iframe");
    node.src = device.streamUrl;
    node.allow = "autoplay; fullscreen";
    node.referrerPolicy = "no-referrer";
  } else {
    node = document.createElement("img");
    node.src = device.streamUrl;
    node.alt = `Imagem de ${device.name}`;
  }

  node.className = "camera-stream";
  node.addEventListener("error", () => {
    node.remove();
    showCameraPlaceholder(
      "Não foi possível carregar a imagem",
      "Confira a URL da transmissão desta câmera.",
    );
  });

  container.append(node);
  return true;
}

function showCameraPlaceholder(title, text) {
  cameraPlaceholderTitle.textContent = title;
  cameraPlaceholderText.textContent = text;
  cameraPlaceholder.hidden = false;
  cameraLive.hidden = true;
}

// removes the stream element so the browser stops loading it
function clearCameraScreen() {
  cameraScreen.querySelectorAll(".camera-stream").forEach((node) => node.remove());
}

function openCamera(device) {
  cameraTitle.textContent = device.name;
  cameraLocation.textContent = device.location;

  cameraStatus.className = `status ${device.status}`;
  cameraStatus.replaceChildren(
    el("i", `dot ${device.status}`),
    document.createTextNode(device.status === "online" ? "Online" : "Offline"),
  );

  clearCameraScreen();

  // an offline camera has no image to show, even if it has a stream url
  const mounted = device.status === "online" && mountCameraStream(cameraScreen, device);

  if (mounted) {
    cameraPlaceholder.hidden = true;
    cameraLive.hidden = false;
  } else if (device.status === "offline") {
    showCameraPlaceholder("Câmera offline", "Esta câmera está sem conexão no momento.");
  } else {
    showCameraPlaceholder(
      "Sem imagem",
      "Esta câmera não está conectada. A imagem aparecerá quando a transmissão for configurada.",
    );
  }

  cameraModal.showModal();
}

cameraClose.addEventListener("click", () => cameraModal.close());
cameraModal.addEventListener("close", clearCameraScreen);

// ---------- sample set (empty state shortcut) ----------

// brings the sample devices back (only shown when there are no devices)
seedButton.addEventListener("click", () => {
  devices = createSampleDevices();
  render();
});

// logout
logoutButton.addEventListener("click", () => {
  signOut(auth).then(() => {
    window.location.href = "../login/login.html";
  });
});

// settings dropdown
const settingsButton = document.getElementById("settings-button");
const settingsMenu = document.getElementById("settings-menu");

settingsButton.addEventListener("click", (event) => {
  event.stopPropagation();
  const isOpen = !settingsMenu.hidden;

  settingsMenu.hidden = isOpen;
  settingsButton.setAttribute("aria-expanded", String(!isOpen));
});

// closes the menu when clicking outside of it
document.addEventListener("click", (event) => {
  if (!settingsMenu.hidden && !event.target.closest(".settings-wrapper")) {
    settingsMenu.hidden = true;
    settingsButton.setAttribute("aria-expanded", "false");
  }
});

// -> to the dev who wanna test that shit, (simulation only, call them from the browser console) 

// simulateAlert("camera-entrada", "high", "Movimento detectado")
// severity: "low" | "medium" | "high"; with no arguments it picks a random device

window.simulateAlert = (deviceId, severity = "medium", message = "Alerta simulado") => {
  const device = deviceId
    ? devices.find((d) => d.id === deviceId)
    : devices[Math.floor(Math.random() * devices.length)];

  if (!device) {
    console.warn("Device not found. Available ids:", devices.map((d) => d.id));
    return;
  }

  if (!SEVERITY_LABELS[severity]) {
    console.warn('Severity must be "low", "medium" or "high".');
    return;
  }

  alerts.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deviceId: device.id,
    deviceName: device.name,
    severity,
    message,
    createdAt: new Date(),
    acknowledged: false,
  });

  alerts = alerts.slice(0, 20); // keeps only the 20 most recent
  render();
};

// lists the device ids available for simulatealert

window.listDevices = () =>
  console.table(devices.map(({ id, name, type, status }) => ({ id, name, type, status })));

// to test, can u use the lines below in the browser console (or uncomment them here to run on page load):

/* simulateAlert("camera-entrada", "high", "Movimento detectado")
simulateAlert("sensor-porta", "medium", "Porta aberta")
simulateAlert("sirene-externa", "low", "Bateria baixa")
simulateAlert()   // random alert
listDevices()     // show available devices */