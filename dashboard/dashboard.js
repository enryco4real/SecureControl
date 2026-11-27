import { auth, db } from "../shared/firebaseConfig.js";
import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const userEmailEl = document.getElementById("user-email");
const logoutButton = document.getElementById("logout-button");
const emptyState = document.getElementById("empty-state");
const dashboardData = document.getElementById("dashboard-data");
const seedButton = document.getElementById("seed-button");
const seedMessage = document.getElementById("seed-message");

const countTotal = document.getElementById("count-total");
const countOnline = document.getElementById("count-online");
const countOffline = document.getElementById("count-offline");
const countAlerts = document.getElementById("count-alerts");

const filtersEl = document.getElementById("filters");
const deviceList = document.getElementById("device-list");
const alertList = document.getElementById("alert-list");
const alertsEmpty = document.getElementById("alerts-empty");

// simulated devices used to populate the dashboard (no real hardware available)
// the id becomes the Firestore document id, so it stays readable in the console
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

const SEVERITY_LABELS = { high: "Alta", medium: "Média", low: "Baixa" };

let currentUser = null;
let devices = [];
let alerts = [];
let activeFilter = "all";

// route guard, only lets the page render if theres an active session
onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "../login/login.html";
    return;
  }

  currentUser = user;
  userEmailEl.textContent = user.email;

  listenDevices(user.uid);
  listenAlerts(user.uid);
});

// realtime listener, the screen updates whenever the devices collection changes
function listenDevices(uid) {
  const devicesQuery = query(
    collection(db, "users", uid, "devices"),
    orderBy("name"),
  );

  onSnapshot(
    devicesQuery,
    (snapshot) => {
      devices = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data({ serverTimestamps: "estimate" }),
      }));
      render();
    },
    (error) => console.error("devices listener:", error),
  );
}

// realtime listener for the 20 most recent alerts
function listenAlerts(uid) {
  const alertsQuery = query(
    collection(db, "users", uid, "alerts"),
    orderBy("createdAt", "desc"),
    limit(20),
  );

  onSnapshot(
    alertsQuery,
    (snapshot) => {
      alerts = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data({ serverTimestamps: "estimate" }),
      }));
      render();
    },
    (error) => console.error("alerts listener:", error),
  );
}

// small helper to build elements without using innerHTML for stored data
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// "agora", "ha 5 min", "ha 3 h" or the date for older values
function formatRelative(timestamp) {
  if (!timestamp) return "—";

  const date = timestamp.toDate();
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
  const visible =
    activeFilter === "all" ? devices : devices.filter((d) => d.type === activeFilter);

  deviceList.replaceChildren();

  if (visible.length === 0) {
    deviceList.append(el("p", "panel-empty", "Nenhum dispositivo deste tipo."));
    return;
  }

  visible.forEach((device) => {
    const card = el("article", `device-card ${device.status}`);

    const top = el("div", "device-top");
    const icon = el("span", "device-icon");
    icon.innerHTML = DEVICE_ICONS[device.type] || DEVICE_ICONS.sensor; // static markup only

    const info = el("div");
    info.append(el("p", "device-name", device.name), el("p", "device-location", device.location));
    top.append(icon, info);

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

// marks an alert as acknowledged (listener refreshes the screen)
function acknowledgeAlert(alertId) {
  updateDoc(doc(db, "users", currentUser.uid, "alerts", alertId), {
    acknowledged: true,
  }).catch((error) => console.error(error));
}

// filter buttons
filtersEl.addEventListener("click", (event) => {
  const button = event.target.closest(".filter-btn");
  if (!button) return;

  activeFilter = button.dataset.filter;
  renderFilters();
  renderDevices();
});

// keeps the relative times ("ha 5 min") fresh without new data
setInterval(() => {
  if (devices.length > 0) {
    renderDevices();
    renderAlerts();
  }
}, 30000);

// creates all sample devices in a single batch (all or nothing)
async function seedDevices() {
  const batch = writeBatch(db);
  const devicesRef = collection(db, "users", currentUser.uid, "devices");

  SAMPLE_DEVICES.forEach(({ id, ...device }) => {
    batch.set(doc(devicesRef, id), {
      ...device,
      // offline devices were last seen a few hours ago
      lastSeen:
        device.status === "offline"
          ? Timestamp.fromMillis(Date.now() - 3 * 60 * 60 * 1000)
          : serverTimestamp(),
      simulated: true,
    });
  });

  await batch.commit();
}

seedButton.addEventListener("click", async () => {
  seedButton.disabled = true;
  seedButton.textContent = "Gerando...";
  seedMessage.textContent = "";

  try {
    await seedDevices();
  } catch (error) {
    console.error(error);
    seedMessage.textContent = "Não foi possível gerar os dispositivos. Verifique as regras do Firestore.";
    seedButton.disabled = false;
    seedButton.textContent = "Gerar dispositivos de exemplo";
  }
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