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
// PLAYERS DATA (from Excel)
// ============================================================
let allPlayers = {}; // keyed by employeeId string

async function loadPlayersData() {
  try {
    const response = await fetch("data/players_data.xlsx");
    const arrayBuffer = await response.arrayBuffer();
    const data = new Uint8Array(arrayBuffer);
    const workbook = XLSX.read(data, { type: "array" });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json(worksheet);

    const playersMap = {};
    rawData.forEach((player) => {
      const id = String(player["Employee ID"]);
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
  } catch (error) {
    console.error("Error loading players data:", error);
    return {};
  }
}

// ============================================================
// TEAMS STATE — localStorage
// ============================================================
async function loadTeamsConfig() {
  try {
    const res = await fetch("data/teams_config.json");
    return await res.json();
  } catch (e) {
    console.error("Error loading teams config:", e);
    return [];
  }
}

function loadTeamsState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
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
    player.battingRank ?? "N/A";
  document.getElementById("bowling-rank").textContent =
    player.bowlingRank ?? "N/A";
  document.getElementById("innings-batting").textContent =
    player.inningsBatting ?? "N/A";
  document.getElementById("innings-bowling").textContent =
    player.inningsBowling ?? "N/A";
  document.getElementById("strike-rate").textContent =
    player.strikeRate ?? "N/A";
  document.getElementById("runs").textContent = player.runs ?? "N/A";
  document.getElementById("wickets").textContent = player.wickets ?? "N/A";
  document.getElementById("economy").textContent = player.economy ?? "N/A";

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
  document.getElementById("batting-rank").textContent = "N/A";
  document.getElementById("bowling-rank").textContent = "N/A";
  document.getElementById("innings-batting").textContent = "N/A";
  document.getElementById("innings-bowling").textContent = "N/A";
  document.getElementById("strike-rate").textContent = "N/A";
  document.getElementById("runs").textContent = "N/A";
  document.getElementById("wickets").textContent = "N/A";
  document.getElementById("economy").textContent = "N/A";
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

// ============================================================
// INIT
// ============================================================
document.addEventListener("DOMContentLoaded", async () => {
  // Load players
  allPlayers = await loadPlayersData();

  // Load/init teams state
  teamsState = await initTeamsState();

  // Render teams panels
  renderTeamsData();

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
});
