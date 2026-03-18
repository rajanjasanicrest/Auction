// ============================================================
// AUCTION CONFIG — Edit these values before each tournament
// ============================================================
const TEAM_BALANCE = 20000000; // 2 Crore per team
const BASE_AMOUNT = 500000; // 5 Lakhs base for every player
const TOTAL_TEAM_PLAYERS = 8; // Max players per team (including captain)

// ============================================================
// CONSTANTS
// ============================================================
const LS_KEY = "auction_teams_state";
const LS_TEAMS_CONFIG = "auction_teams_config";
const LS_PLAYERS_DATA = "auction_players_data";

// ============================================================
// UTILITIES
// ============================================================
function formatAmount(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return "-";
  if (amount >= 10000000) return `${(amount / 10000000).toFixed(2)} Cr`;
  return `${Math.floor(amount / 100000)} L`;
}

// Price input: user types in Crore decimal form (e.g. 0.50 = 50L, 1.05 = 1.05Cr)
function parsePriceInput(value) {
  const crores = parseFloat(value);
  if (isNaN(crores) || crores <= 0) return null;
  return Math.round(crores * 10000000); // convert to paise-equivalent integer
}

// ============================================================
// PLAYERS DATA (from user-uploaded Excel)
// ============================================================
let allPlayers = {}; // keyed by employeeId string
let playersLoaded = false;
let teamsLoaded = false;
let teamsConfigData = [];

function buildPlayersMap(rawData) {
  if (!rawData || rawData.length === 0) {
    throw new Error("Excel file is empty.");
  }

  const requiredColumns = ["Employee ID", "Name"];
  const keys = Object.keys(rawData[0] || {});
  const missing = requiredColumns.filter((k) => !keys.includes(k));
  if (missing.length > 0) {
    throw new Error(
      `Missing required columns: ${missing.join(", ")}. Please upload the same format file.`,
    );
  }

  const playersMap = {};
  rawData.forEach((player) => {
    const rawId = player["Employee ID"];
    if (rawId === undefined || rawId === null || String(rawId).trim() === "") {
      return;
    }
    const id = String(rawId).trim();
    playersMap[id] = {
      employeeId: id,
      name: player["Name"] || "",
      image: player["Image"] || "",
      role: player["Role"] || "",
      battingRank: player["Batting Rank"] ?? null,
      bowlingRank: player["Bowling Rank"] ?? null,
      inningsBatting: player["Innings Batting"] ?? null,
      inningsBowling: player["Innings Bowling"] ?? null,
      strikeRate: player["Strike Rate"] ?? null,
      runs: player["Runs"] ?? null,
      wickets: player["Wickets"] ?? null,
      economy: player["Economy"] ?? null,
    };
  });

  return playersMap;
}

function buildTeamsConfig(rawData) {
  if (!rawData || rawData.length === 0) {
    throw new Error("Excel file is empty.");
  }

  const requiredColumns = [
    "id",
    "name",
    "captainName",
    "captainEmployeeId",
  ];
  const keys = Object.keys(rawData[0] || {});
  const missing = requiredColumns.filter((k) => !keys.includes(k));
  if (missing.length > 0) {
    throw new Error(
      `Missing required columns: ${missing.join(", ")}. Please upload the same format file.`,
    );
  }

  return rawData.map((row) => ({
    id: Number(row.id),
    name: row.name || "",
    captainName: row.captainName || "",
    captainEmployeeId: String(row.captainEmployeeId || ""),
  }));
}

async function loadPlayersFromFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);
  const workbook = XLSX.read(data, { type: "array" });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    throw new Error("No sheets found in the Excel file.");
  }
  const worksheet = workbook.Sheets[firstSheet];
  const rawData = XLSX.utils.sheet_to_json(worksheet);
  return buildPlayersMap(rawData);
}

async function loadTeamsFromFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);
  const workbook = XLSX.read(data, { type: "array" });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    throw new Error("No sheets found in the Excel file.");
  }
  const worksheet = workbook.Sheets[firstSheet];
  const rawData = XLSX.utils.sheet_to_json(worksheet);
  return buildTeamsConfig(rawData);
}

function setPlayersUiEnabled(enabled) {
  const input = document.getElementById("employee-id-input");
  const loadBtn = document.getElementById("load-player-btn");
  input.disabled = !enabled;
  loadBtn.disabled = !enabled;
  input.placeholder = enabled ? "Enter Employee ID" : "Upload Excel to start";
}

function setPlayersUploadEnabled(enabled) {
  const input = document.getElementById("players-file-input");
  const btn = document.getElementById("load-players-btn");
  input.disabled = !enabled;
  btn.disabled = !enabled;
}

function setTeamsUploadEnabled(enabled) {
  const input = document.getElementById("teams-file-input");
  const btn = document.getElementById("load-teams-btn");
  input.disabled = !enabled;
  btn.disabled = !enabled;
}

function setExcelModalVisible(visible) {
  const modal = document.getElementById("excel-modal");
  if (!modal) return;
  if (visible) {
    modal.classList.remove("hidden");
  } else {
    modal.classList.add("hidden");
  }
}

// ============================================================
// TEAMS STATE — localStorage
// ============================================================
async function loadTeamsConfig() {
  return teamsConfigData;
}

function loadTeamsState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadStoredJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storeJson(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function saveTeamsState(state) {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}

/**
 * Initialize teams state from localStorage or seed from config.
 * Each team object:
 * {
 *   id, name, captainName, captainEmployeeId,
 *   players: [{ employeeId, name, price }],  // bought players (not captain)
 * }
 */
async function initTeamsState() {
  if (!teamsLoaded) {
    return [];
  }
  const existing = loadTeamsState();
  if (existing && Array.isArray(existing) && existing.length > 0) {
    return existing;
  }
  // Seed from config
  const config = await loadTeamsConfig();
  const state = config.map((t) => ({
    id: t.id,
    name: t.name,
    captainName: t.captainName,
    captainEmployeeId: String(t.captainEmployeeId || ""),
    players: [],
  }));
  saveTeamsState(state);
  return state;
}

// ============================================================
// TEAM HELPERS
// ============================================================
let teamsState = [];

function getTeamSize(team) {
  return 1 + team.players.length; // 1 for captain
}

function getTeamUsedBalance(team) {
  return team.players.reduce((acc, p) => acc + (p.price || 0), 0);
}

function getTeamPendingBalance(team) {
  return TEAM_BALANCE - getTeamUsedBalance(team);
}

function getTeamRemainingSlots(team) {
  return TOTAL_TEAM_PLAYERS - getTeamSize(team);
}

function getTeamMaxBid(team) {
  const pending = getTeamPendingBalance(team);
  const remainingSlots = getTeamRemainingSlots(team);
  if (remainingSlots <= 0 || pending <= 0) return 0;
  // Reserve BASE_AMOUNT for each remaining slot (except current one being bid on)
  const reserve = (remainingSlots - 1) * BASE_AMOUNT;
  return Math.max(0, pending - reserve);
}

/**
 * Returns teams that still have at least 1 slot remaining.
 */
function getAvailableTeams() {
  return teamsState.filter((t) => getTeamRemainingSlots(t) > 0);
}

// ============================================================
// CURRENT PLAYER STATE
// ============================================================
let currentPlayer = null;

// ============================================================
// DISPLAY PLAYER
// ============================================================
function displayPlayer(player) {
  document.getElementById("player-name").textContent = player.name;
  document.getElementById("player-role").textContent = player.role;
  document.getElementById("base-price").textContent = formatAmount(BASE_AMOUNT);
  document.getElementById("batting-rank").textContent =
    player.battingRank ?? "--";
  document.getElementById("bowling-rank").textContent =
    player.bowlingRank ?? "--";
  document.getElementById("innings-batting").textContent =
    player.inningsBatting ?? "--";
  document.getElementById("innings-bowling").textContent =
    player.inningsBowling ?? "--";
  document.getElementById("strike-rate").textContent =
    player.strikeRate ?? "--";
  document.getElementById("runs").textContent = player.runs ?? "--";
  document.getElementById("wickets").textContent = player.wickets ?? "--";
  document.getElementById("economy").textContent = player.economy ?? "--";

  const img = document.getElementById("player-image");
  if (player.image) {
    img.setAttribute("src", `./data/${player.image}`);
    img.style.display = "block";
  } else {
    img.style.display = "none";
  }

  // Show assign/skip panel
  showAssignPanel();
}

function clearPlayerCard() {
  document.getElementById("player-name").textContent = "-";
  document.getElementById("player-role").textContent = "";
  document.getElementById("base-price").textContent = formatAmount(BASE_AMOUNT);
  document.getElementById("batting-rank").textContent = "--";
  document.getElementById("bowling-rank").textContent = "--";
  document.getElementById("innings-batting").textContent = "--";
  document.getElementById("innings-bowling").textContent = "--";
  document.getElementById("strike-rate").textContent = "--";
  document.getElementById("runs").textContent = "--";
  document.getElementById("wickets").textContent = "--";
  document.getElementById("economy").textContent = "--";
  document.getElementById("player-image").setAttribute("src", "");
  document.getElementById("employee-id-input").value = "";
  currentPlayer = null;
  hideAssignPanel();
}

// ============================================================
// LOAD PLAYER BY ID (UI triggered)
// ============================================================
function handleLoadPlayer() {
  const input = document.getElementById("employee-id-input");
  const empId = input.value.trim();
  const errorEl = document.getElementById("player-load-error");

  if (!playersLoaded) {
    showError(errorEl, "Please upload the Excel file first.");
    return;
  }

  if (!empId) {
    showError(errorEl, "Please enter an Employee ID.");
    return;
  }

  const player = allPlayers[empId];
  if (!player) {
    showError(errorEl, `No player found with ID: ${empId}`);
    return;
  }

  errorEl.textContent = "";
  currentPlayer = player;
  displayPlayer(player);
}

// ============================================================
// ASSIGN / SKIP PANEL
// ============================================================
function showAssignPanel() {
  const panel = document.getElementById("assign-panel");
  panel.style.display = "block";
  populateTeamDropdown();
  document.getElementById("bid-price-input").value = "";
  document.getElementById("assign-error").textContent = "";
}

function hideAssignPanel() {
  document.getElementById("assign-panel").style.display = "none";
}

function populateTeamDropdown() {
  const select = document.getElementById("team-select");
  select.innerHTML = '<option value="">-- Select Team --</option>';
  const available = getAvailableTeams();
  available.forEach((team) => {
    const opt = document.createElement("option");
    opt.value = team.id;
    opt.textContent = `${team.name} (${getTeamRemainingSlots(team)} slots | ${formatAmount(getTeamPendingBalance(team))} left | Max: ${formatAmount(getTeamMaxBid(team))})`;
    select.appendChild(opt);
  });

  if (available.length === 0) {
    const opt = document.createElement("option");
    opt.disabled = true;
    opt.textContent = "All teams are full";
    select.appendChild(opt);
  }
}

function handleAssign() {
  const errorEl = document.getElementById("assign-error");
  const teamId = parseInt(document.getElementById("team-select").value);
  const priceRaw = document.getElementById("bid-price-input").value.trim();

  if (!currentPlayer) {
    showError(errorEl, "No player loaded.");
    return;
  }
  if (!teamId) {
    showError(errorEl, "Please select a team.");
    return;
  }
  const price = parsePriceInput(priceRaw);
  if (price === null) {
    showError(
      errorEl,
      "Enter a valid price (e.g. 0.50 for 50L, 1.05 for 1.05 Cr).",
    );
    return;
  }

  const team = teamsState.find((t) => t.id === teamId);
  if (!team) {
    showError(errorEl, "Team not found.");
    return;
  }
  if (getTeamRemainingSlots(team) <= 0) {
    showError(errorEl, `${team.name} has no remaining slots.`);
    return;
  }
  if (price > getTeamPendingBalance(team)) {
    showError(errorEl, `${team.name} doesn't have enough budget.`);
    return;
  }

  const confirmed = confirm(
    `Assign ${currentPlayer.name} to ${team.name} for ${formatAmount(price)}?\n\nThis action cannot be undone.`,
  );
  if (!confirmed) return;

  // Assign
  team.players.push({
    employeeId: currentPlayer.employeeId,
    name: currentPlayer.name,
    price: price,
  });

  saveTeamsState(teamsState);
  renderTeamsData();
  clearPlayerCard();
  errorEl.textContent = "";
}

function handleSkip() {
  if (!currentPlayer) return;
  const confirmed = confirm(
    `Skip ${currentPlayer.name}? They can be re-entered later.`,
  );
  if (!confirmed) return;
  clearPlayerCard();
}

// ============================================================
// RENDER TEAMS
// ============================================================
function renderTeamsData() {
  const leftContainer = document.getElementById("teams-left");
  const rightContainer = document.getElementById("teams-right");
  leftContainer.innerHTML = "";
  rightContainer.innerHTML = "";

  const half = Math.ceil(teamsState.length / 2);
  const leftTeams = teamsState.slice(0, half);
  const rightTeams = teamsState.slice(half);

  function createTeamDetailsHTML(team) {
    if (!team)
      return `<div class="team-details" style="visibility:hidden"></div>`;
    const pendingBalance = getTeamPendingBalance(team);
    const currentSize = getTeamSize(team);
    const maxBid = getTeamMaxBid(team);

    return `
      <div class="team-details" id="team-${team.id}">
        <strong>${team.name}</strong>
        <div class="team-info">
          <div>
            <div>Size :</div>
            <div class='team-stats-font'><b>${currentSize}</b></div>
          </div>
          <div>
            <div>Budget:</div>
            <div class='team-stats-font'><b>${formatAmount(pendingBalance)}</b></div>
          </div>
          <div>
            <div>Max Bid:</div>
            <div class='team-stats-font'><b>${getTeamRemainingSlots(team) > 0 ? formatAmount(maxBid) : "-"}</b></div>
          </div>
        </div>
      </div>
    `;
  }

  // Render left column teams in pairs
  for (let i = 0; i < leftTeams.length; i += 2) {
    const li = document.createElement("li");
    li.className = "team-li";
    li.innerHTML =
      createTeamDetailsHTML(leftTeams[i]) +
      createTeamDetailsHTML(leftTeams[i + 1]);
    leftContainer.appendChild(li);
  }

  // Render right column teams in pairs
  for (let i = 0; i < rightTeams.length; i += 2) {
    const li = document.createElement("li");
    li.className = "team-li";
    li.innerHTML =
      createTeamDetailsHTML(rightTeams[i]) +
      createTeamDetailsHTML(rightTeams[i + 1]);
    rightContainer.appendChild(li);
  }
}

// ============================================================
// EXPORT DATA
// ============================================================
function exportData() {
  const data = {
    exportedAt: new Date().toISOString(),
    config: {
      teamBalance: TEAM_BALANCE,
      baseAmount: BASE_AMOUNT,
      totalTeamPlayers: TOTAL_TEAM_PLAYERS,
    },
    teams: teamsState.map((team) => ({
      id: team.id,
      name: team.name,
      captain: team.captainName,
      captainEmployeeId: team.captainEmployeeId,
      players: team.players,
      totalSize: getTeamSize(team),
      usedBalance: getTeamUsedBalance(team),
      remainingBalance: getTeamPendingBalance(team),
      remainingSlots: getTeamRemainingSlots(team),
    })),
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `auction_data_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================================
// RESET (for testing / new auction)
// ============================================================
function resetAuction() {
  const confirmed = confirm(
    "⚠️ RESET ALL TEAM DATA?\n\nThis will clear all assigned players and reset all team budgets. This cannot be undone.",
  );
  if (!confirmed) return;
  localStorage.removeItem(LS_KEY);
  localStorage.removeItem(LS_TEAMS_CONFIG);
  localStorage.removeItem(LS_PLAYERS_DATA);
  location.reload();
}

// ============================================================
// HELPERS
// ============================================================
function showError(el, msg) {
  el.textContent = msg;
  setTimeout(() => {
    if (el.textContent === msg) el.textContent = "";
  }, 4000);
}

function setUploadStatus(elId, msg, isError = false) {
  const el = document.getElementById(elId);
  el.textContent = msg;
  if (isError) {
    el.classList.remove("info-text");
    el.classList.add("error-text");
  } else {
    el.classList.remove("error-text");
    el.classList.add("info-text");
  }
}

function maybeCloseExcelModal() {
  if (teamsLoaded && playersLoaded) {
    setExcelModalVisible(false);
  }
}

async function handleTeamsLoad() {
  const fileInput = document.getElementById("teams-file-input");
  const file = fileInput.files && fileInput.files[0];

  if (!file) {
    setUploadStatus("teams-upload-status", "Please choose an Excel file to upload.", true);
    return;
  }

  setTeamsUploadEnabled(false);
  setUploadStatus("teams-upload-status", "Loading team captains...");

  try {
    teamsConfigData = await loadTeamsFromFile(file);
    teamsLoaded = true;
    storeJson(LS_TEAMS_CONFIG, teamsConfigData);
    setUploadStatus(
      "teams-upload-status",
      `Loaded ${teamsConfigData.length} teams from ${file.name}`,
    );
    setPlayersUploadEnabled(true);

    teamsState = await initTeamsState();
    renderTeamsData();

    maybeCloseExcelModal();
  } catch (error) {
    console.error("Error loading teams Excel file:", error);
    teamsConfigData = [];
    teamsLoaded = false;
    localStorage.removeItem(LS_TEAMS_CONFIG);
    setTeamsUploadEnabled(true);
    setUploadStatus(
      "teams-upload-status",
      error.message || "Failed to load team captains file.",
      true,
    );
  }
}

async function handlePlayersLoad() {
  const fileInput = document.getElementById("players-file-input");
  const file = fileInput.files && fileInput.files[0];

  if (!file) {
    setUploadStatus(
      "players-upload-status",
      "Please choose an Excel file to upload.",
      true,
    );
    return;
  }

  if (!teamsLoaded) {
    setUploadStatus(
      "players-upload-status",
      "Please upload team captains first.",
      true,
    );
    return;
  }

  setPlayersUiEnabled(false);
  setPlayersUploadEnabled(false);
  setUploadStatus("players-upload-status", "Loading players...");

  try {
    const playersMap = await loadPlayersFromFile(file);
    allPlayers = playersMap;
    playersLoaded = true;
    storeJson(LS_PLAYERS_DATA, allPlayers);
    clearPlayerCard();
    setPlayersUiEnabled(true);
    const count = Object.keys(allPlayers).length;
    setUploadStatus(
      "players-upload-status",
      `Loaded ${count} players from ${file.name}`,
    );
    maybeCloseExcelModal();
  } catch (error) {
    console.error("Error loading players Excel file:", error);
    allPlayers = {};
    playersLoaded = false;
    localStorage.removeItem(LS_PLAYERS_DATA);
    setPlayersUiEnabled(false);
    setPlayersUploadEnabled(true);
    setUploadStatus(
      "players-upload-status",
      error.message || "Failed to load players file.",
      true,
    );
  }
}

// ============================================================
// INIT
// ============================================================
document.addEventListener("DOMContentLoaded", async () => {
  // Require Excel upload first
  setPlayersUiEnabled(false);
  setPlayersUploadEnabled(false);
  setTeamsUploadEnabled(true);
  setUploadStatus("teams-upload-status", "Upload team captains Excel.");
  setUploadStatus("players-upload-status", "Upload players Excel after teams.");
  setExcelModalVisible(true);

  // Restore from localStorage if available
  const storedTeams = loadStoredJson(LS_TEAMS_CONFIG);
  if (storedTeams && Array.isArray(storedTeams) && storedTeams.length > 0) {
    teamsConfigData = storedTeams;
    teamsLoaded = true;
    setUploadStatus(
      "teams-upload-status",
      `Loaded ${teamsConfigData.length} teams from saved data.`,
    );
    setPlayersUploadEnabled(true);
    setTeamsUploadEnabled(true);
    teamsState = await initTeamsState();
    renderTeamsData();
  }

  const storedPlayers = loadStoredJson(LS_PLAYERS_DATA);
  if (storedPlayers && Object.keys(storedPlayers).length > 0) {
    allPlayers = storedPlayers;
    playersLoaded = true;
    setUploadStatus(
      "players-upload-status",
      `Loaded ${Object.keys(allPlayers).length} players from saved data.`,
    );
    setPlayersUiEnabled(true);
    setPlayersUploadEnabled(true);
  }

  if (teamsLoaded && playersLoaded) {
    setExcelModalVisible(false);
  }

  // Wire up player load button
  document
    .getElementById("load-player-btn")
    .addEventListener("click", handleLoadPlayer);
  document
    .getElementById("employee-id-input")
    .addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleLoadPlayer();
    });

  // Wire up assign / skip
  document.getElementById("assign-btn").addEventListener("click", handleAssign);
  document.getElementById("skip-btn").addEventListener("click", handleSkip);

  // Wire up export
  document.getElementById("export-btn").addEventListener("click", exportData);

  // Wire up reset
  document.getElementById("reset-btn").addEventListener("click", resetAuction);

  // Wire up Excel uploads
  document
    .getElementById("load-teams-btn")
    .addEventListener("click", handleTeamsLoad);
  document
    .getElementById("load-players-btn")
    .addEventListener("click", handlePlayersLoad);
  document
    .getElementById("teams-file-input")
    .addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        setUploadStatus("teams-upload-status", `Selected: ${file.name}`);
      }
    });
  document
    .getElementById("players-file-input")
    .addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        setUploadStatus("players-upload-status", `Selected: ${file.name}`);
      }
    });
});
