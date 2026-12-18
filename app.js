"use strict";

const STORAGE_KEY = "rally-tournament-v1";
const playerDialog = document.querySelector("#player-dialog");
const rankingsDialog = document.querySelector("#rankings-dialog");
const playerForm = document.querySelector("#player-form");
const playerList = document.querySelector("#player-list");
const matchesContent = document.querySelector("#matches-content");
const roundHistory = document.querySelector("#round-history");
const roundHistoryList = document.querySelector("#round-history-list");
const newRoundButton = document.querySelector("#new-round-button");
const roundHint = document.querySelector("#round-hint");
const exportButton = document.querySelector("#export-button");
const restartButton = document.querySelector("#restart-button");

let tournament = loadTournament();
let editingMatchIndex = null;

function loadTournament() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { version: 3, players: [], rounds: [], partners: [] };
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.players) || !Array.isArray(parsed.rounds) || !Array.isArray(parsed.partners)) {
      throw new Error("Saved tournament data has an invalid shape.");
    }
    if (parsed.version !== 3) {
      for (const player of parsed.players) {
        player.startingLevel ??= player.level;
      }
      recomputePlayerTotals(parsed);
      parsed.version = 3;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      } catch (error) {
        console.error("Could not save the updated tournament format.", error);
      }
    }
    return parsed;
  } catch (error) {
    console.error("Could not load the saved tournament.", error);
    return { version: 3, players: [], rounds: [], partners: [] };
  }
}

function saveTournament() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tournament));
  } catch (error) {
    console.error("Could not save the tournament to this browser.", error);
    setHint("Your browser couldn’t save this change. Check available storage and try again.");
  }
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `player-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function playerById(id) {
  return tournament.players.find((player) => player.id === id);
}

function currentRound() {
  return tournament.rounds.at(-1) || null;
}

function score(player) {
  return player.points;
}

function sortedPlayers() {
  return [...tournament.players].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}

function setHint(message) {
  roundHint.textContent = message;
}

function recomputePlayerTotals(state = tournament) {
  const playersById = new Map(state.players.map((player) => {
    player.startingLevel ??= player.level;
    player.points = 0;
    return [player.id, player];
  }));
  for (const round of state.rounds) {
    for (const match of round.matches) {
      if (!match.result) continue;
      const winningTeam = match.result[0] > match.result[1] ? match.teamA : match.teamB;
      const losingTeam = match.result[0] > match.result[1] ? match.teamB : match.teamA;
      for (const id of winningTeam) {
        const player = playersById.get(id);
        if (player) player.points += 2;
      }
      for (const id of losingTeam) {
        const player = playersById.get(id);
        if (player) player.points += 1;
      }
    }
  }
}

function renderPlayers() {
  const players = sortedPlayers();
  document.querySelector("#player-count").textContent = String(players.length);
  document.querySelector("#hero-player-count").textContent = String(players.length).padStart(2, "0");
  document.querySelector("#hero-round-count").textContent = String(tournament.rounds.length).padStart(2, "0");

  if (players.length === 0) {
    playerList.innerHTML = '';
    return;
  }
  playerList.innerHTML = players.map((player) => {
    const initials = player.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    return `<div class="player-row">
      <div class="player-identity"><span class="avatar" aria-hidden="true">${escapeHtml(initials)}</span><span class="player-name">${escapeHtml(player.name)}</span></div>
      <div class="player-score">
        <select class="player-level-select" data-player-level="${escapeHtml(player.id)}" aria-label="Niveau de ${escapeHtml(player.name)}">
          ${[1, 2, 3].map((level) => `<option value="${level}" ${player.level === level ? "selected" : ""}>${level} ${"●".repeat(level)}${"○".repeat(3 - level)}</option>`).join("")}
        </select>
        <strong>${score(player)}</strong>
      </div>
    </div>`;
  }).join("");
}

function renderRoundHistory() {
  roundHistory.hidden = tournament.rounds.length === 0;
  document.querySelector("#history-round-count").textContent = String(tournament.rounds.length);
  roundHistoryList.innerHTML = [...tournament.rounds].reverse().map((round) => {
    const completed = round.matches.filter((match) => match.result).length;
    const isComplete = completed === round.matches.length;
    const matchResults = round.matches.map((match, index) => {
      const teamNames = (team) => team.map((id) => {
        const player = playerById(id);
        return escapeHtml(player ? player.name : "Joueur inconnu");
      }).join(" · ");
      const scoreA = match.result ? match.result[0] : "—";
      const scoreB = match.result ? match.result[1] : "—";
      return `<div class="history-match">
        <span class="history-match-number">Match ${String(index + 1).padStart(2, "0")}</span>
        <span class="history-team">${teamNames(match.teamA)} <strong>${scoreA}</strong></span>
        <span class="history-separator" aria-hidden="true">–</span>
        <span class="history-team">${teamNames(match.teamB)} <strong>${scoreB}</strong></span>
      </div>`;
    }).join("");
    const byePlayers = round.byes.map(playerById).filter(Boolean);
    return `<details class="history-round">
      <summary>
        <span class="history-round-title">Tour ${String(round.number).padStart(2, "0")}</span>
        <span class="history-round-status">${isComplete ? "Terminé" : `${completed}/${round.matches.length} matchs saisis`}</span>
      </summary>
      <div class="history-round-content">${matchResults}${byePlayers.length
        ? `<p class="history-byes"><strong>Au repos :</strong> ${byePlayers.map((player) => escapeHtml(player.name)).join(", ")}</p>`
        : ""}</div>
    </details>`;
  }).join("");
}

function render() {
  renderPlayers();
  renderRoundHistory();
  const round = currentRound();
  const canStartRound = tournament.players.length >= 2;
  exportButton.disabled = tournament.players.length === 0;
  document.querySelector("#round-badge").textContent = round ? `TOUR ${String(round.number).padStart(2, "0")}` : "PRÊT À JOUER";
  newRoundButton.disabled = !canStartRound || editingMatchIndex !== null || Boolean(round && !round.matches.every((match) => match.result));
  newRoundButton.innerHTML = round
    ? `Démarrer le tour ${round.number + 1} <span class="button-arrow">↗</span>`
    : 'Démarrer le premier tour <span class="button-arrow">↗</span>';

  if (!round) {
    matchesContent.innerHTML = `<div class="empty-court">
      <span class="court-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4v16M19 4v16M5 8h14M5 16h14M12 8v8M2.5 4h19M2.5 20h19" /></svg></span>
      <h3>Le terrain est prêt</h3>
      <p>${canStartRound ? "Vos joueurs sont prêts. Lancez le premier tour !" : "Ajoutez au moins deux joueurs pour commencer."}</p>
    </div>`;
    setHint(canStartRound ? "Les niveaux initiaux sont équilibrés et les rencontres répétées évitées autant que possible." : "Ajoutez au moins deux joueurs pour commencer.");
    return;
  }

  const matchCards = round.matches.map((match, index) => {
    const recorded = match.result !== null;
    const editing = editingMatchIndex === index;
    const winner = recorded ? match.result[0] > match.result[1] ? "A" : "B" : "";
    const format = `${match.teamA.length} VS ${match.teamB.length}`;
    const renderTeam = (team, teamIndex) => {
      const teamName = teamIndex === 0 ? "A" : "B";
      const names = team.map((id) => playerById(id));
      const ariaNames = names.map((player) => escapeHtml(player.name)).join(" et ");
      const combinedLevel = names.reduce((total, player) => total + player.level, 0);
      const maxLevel = names.length * 3;
      return `<div class="team-row ${winner === teamName ? "team-winner" : ""}">
        <div class="team-names">${names.map((player) => `<span class="team-player">${escapeHtml(player.name)}</span>`).join("")}
          <span class="team-level" aria-label="Niveau combiné ${combinedLevel} sur ${maxLevel}">
            <strong>${combinedLevel}</strong><span class="team-level-dots" aria-hidden="true">${"●".repeat(combinedLevel)}${"○".repeat(maxLevel - combinedLevel)}</span>
          </span>
        </div>
        <input class="team-score-input" type="number" min="0" max="999" step="1" inputmode="numeric" aria-label="Match ${index + 1}, score de ${ariaNames}" data-match="${index}" data-team="${teamName}" value="${recorded ? match.result[teamIndex] : ""}" ${recorded && !editing ? "disabled" : ""} required />
      </div>`;
    };
    return `<article class="match-card" aria-label="Match ${index + 1}">
      <div class="match-topline"><span>MATCH ${String(index + 1).padStart(2, "0")} · ${format}</span><span class="court-label">TERRAIN ${index + 1}</span></div>
      ${renderTeam(match.teamA, 0)}
      <div class="match-divider"></div>
      ${renderTeam(match.teamB, 1)}
      <div class="match-actions">
        ${recorded && !editing ? `<p class="result-note">Victoire : +2 pts par joueur · défaite : +1 pt par joueur</p>` : `<span class="result-note">${editing ? "Modifiez un score, puis enregistrez la correction." : "Saisissez les deux scores pour valider le résultat."}</span>`}
        <button class="button ${recorded && !editing ? "button-quiet" : "button-primary"} match-result-button" type="button" data-match-action="${editing ? "save" : recorded ? "edit" : "validate"}" data-match="${index}">${editing ? "Enregistrer la correction" : recorded ? "Corriger" : "Valider le score"}</button>
      </div>
    </article>`;
  }).join("");
  const byePlayers = round.byes.map(playerById).filter(Boolean);
  matchesContent.innerHTML = `<div class="match-list">${matchCards}</div>${byePlayers.length
    ? `<div class="bye-notice"><strong>Au repos ce tour-ci :</strong> ${byePlayers.map((player) => escapeHtml(player.name)).join(", ")}.</div>`
    : ""}`;

  const completed = round.matches.filter((match) => match.result).length;
  if (editingMatchIndex !== null) {
    setHint("Corrigez le score du match, puis enregistrez-le pour mettre à jour les scores des joueurs.");
  } else if (completed === round.matches.length) {
    setHint("Tous les résultats sont saisis. Les scores sont à jour et le prochain tour peut commencer.");
  } else {
    setHint(`${completed} match${completed > 1 ? "s" : ""} sur ${round.matches.length} saisi${completed > 1 ? "s" : ""}. Saisissez les deux scores de chaque match.`);
  }
}

function pairKey(firstId, secondId) {
  return [firstId, secondId].sort().join("::");
}

function partnershipOptions(ids) {
  const [a, b, c, d] = ids;
  return [
    { teamA: [a, b], teamB: [c, d] },
    { teamA: [a, c], teamB: [b, d] },
    { teamA: [a, d], teamB: [b, c] },
  ];
}

function partialMatchOptions(ids) {
  if (ids.length === 2) {
    return [{ teamA: [ids[0]], teamB: [ids[1]] }];
  }
  if (ids.length === 3) {
    const options = [];
    for (let soloIndex = 0; soloIndex < ids.length; soloIndex += 1) {
      const solo = ids[soloIndex];
      const pair = ids.filter((_, index) => index !== soloIndex);
      options.push({ teamA: pair, teamB: [solo] });
    }
    return options;
  }
  return [];
}

function teamLevel(team, playersById) {
  return team.reduce((sum, id) => {
    const player = playersById.get(id);
    return sum + player.level;
  }, 0);
}

function pairRepeatCount(ids, pairCounts) {
  let count = 0;
  for (let first = 0; first < ids.length; first += 1) {
    for (let second = first + 1; second < ids.length; second += 1) {
      count += pairCounts.get(pairKey(ids[first], ids[second])) || 0;
    }
  }
  return count;
}

function candidateCosts(option, teammateCounts, opponentCounts, playersById) {
  const teammates = pairRepeatCount(option.teamA, teammateCounts)
    + pairRepeatCount(option.teamB, teammateCounts);
  const levelDifference = Math.abs(teamLevel(option.teamA, playersById) - teamLevel(option.teamB, playersById));
  const levelViolation = Math.max(0, levelDifference - 1);
  const opponents = option.teamA.reduce((count, firstId) => count + option.teamB.reduce(
    (teamCount, secondId) => teamCount + (opponentCounts.get(pairKey(firstId, secondId)) || 0),
    0,
  ), 0);
  return { teammates, levelViolation, opponents };
}

function compareCosts(first, second) {
  // Keep the comparison order aligned with the tournament priorities.
  return first.teammates - second.teammates
    || first.levelViolation - second.levelViolation
    || first.opponents - second.opponents;
}

function addTeamPairCounts(counts, team) {
  for (let first = 0; first < team.length; first += 1) {
    for (let second = first + 1; second < team.length; second += 1) {
      const key = pairKey(team[first], team[second]);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
}

function shuffled(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function combinations(values, size, start = 0, selected = [], result = []) {
  if (selected.length === size) {
    result.push([...selected]);
    return result;
  }
  for (let index = start; index <= values.length - (size - selected.length); index += 1) {
    selected.push(values[index]);
    combinations(values, size, index + 1, selected, result);
    selected.pop();
  }
  return result;
}

function candidateGroups(remaining, size, teammateCounts, opponentCounts, playerMap) {
  const groups = [];
  const candidateIds = remaining.length <= 12
    ? combinations(remaining, size)
    : Array.from({ length: Math.min(150, remaining.length * 5) }, () => shuffled(remaining).slice(0, size));
  const seen = new Set();
  for (const ids of candidateIds) {
    const key = [...ids].sort().join("::");
    if (seen.has(key)) continue;
    seen.add(key);
    const options = size === 4
      ? partnershipOptions(ids)
      : partialMatchOptions(ids);
    for (const option of options) {
      groups.push({
        ...option,
        costs: candidateCosts(option, teammateCounts, opponentCounts, playerMap),
      });
    }
  }
  return groups;
}

function createSchedule(players, teammateCounts, opponentCounts) {
  const playerMap = new Map(players.map((player) => [player.id, player]));
  const fullMatchCount = Math.floor(players.length / 4);
  const remainder = players.length % 4;
  const matchSizes = [...(remainder > 1 ? [remainder] : []), ...Array(fullMatchCount).fill(4)];
  let best = null;

  for (let attempt = 0; attempt < 220; attempt += 1) {
    const remaining = shuffled(players.map((player) => player.id));
    const matches = [];
    const costs = { teammates: 0, levelViolation: 0, opponents: 0 };
    for (const size of matchSizes) {
      const candidates = candidateGroups(remaining, size, teammateCounts, opponentCounts, playerMap);
      if (candidates.length === 0) break;
      candidates.sort((a, b) => compareCosts(a.costs, b.costs));
      const bestCost = candidates[0].costs;
      const preferred = candidates.filter((candidate) => compareCosts(candidate.costs, bestCost) === 0);
      const chosen = preferred[Math.floor(Math.random() * preferred.length)];
      const selected = new Set([...chosen.teamA, ...chosen.teamB]);
      for (let index = remaining.length - 1; index >= 0; index -= 1) {
        if (selected.has(remaining[index])) remaining.splice(index, 1);
      }
      matches.push({ teamA: chosen.teamA, teamB: chosen.teamB, result: null });
      costs.teammates += chosen.costs.teammates;
      costs.levelViolation += chosen.costs.levelViolation;
      costs.opponents += chosen.costs.opponents;
    }
    if (matches.length === matchSizes.length
      && (!best || compareCosts(costs, best.costs) < 0)) {
      best = { matches, byes: remaining, costs };
      if (costs.teammates === 0 && costs.levelViolation === 0 && costs.opponents === 0) return best;
    }
  }
  return best;
}

function historicalPairCounts() {
  const teammateCounts = new Map();
  const opponentCounts = new Map();
  for (const round of tournament.rounds) {
    for (const match of round.matches) {
      addTeamPairCounts(teammateCounts, match.teamA);
      addTeamPairCounts(teammateCounts, match.teamB);
      for (const firstId of match.teamA) {
        for (const secondId of match.teamB) {
          const key = pairKey(firstId, secondId);
          opponentCounts.set(key, (opponentCounts.get(key) || 0) + 1);
        }
      }
    }
  }
  return { teammateCounts, opponentCounts };
}

function startNewRound() {
  const priorRound = currentRound();
  if (editingMatchIndex !== null) {
    setHint("Enregistrez ou terminez la correction du résultat avant de commencer le prochain tour.");
    return;
  }
  if (priorRound && priorRound.matches.some((match) => !match.result)) {
    setHint("Saisissez le résultat de chaque match avant de commencer le prochain tour.");
    return;
  }
  if (tournament.players.length < 2) {
    setHint("Ajoutez au moins 2 joueurs pour commencer.");
    return;
  }
  if (!priorRound) recomputePlayerTotals();
  const { teammateCounts, opponentCounts } = historicalPairCounts();
  const schedule = createSchedule(tournament.players, teammateCounts, opponentCounts);
  if (!schedule) {
    setHint("Impossible de générer un tour complet. Veuillez réessayer.");
    return;
  }
  for (const match of schedule.matches) {
    const participants = [...match.teamA, ...match.teamB];
    for (let first = 0; first < participants.length; first += 1) {
      for (let second = first + 1; second < participants.length; second += 1) {
        tournament.partners.push(pairKey(participants[first], participants[second]));
      }
    }
  }
  tournament.rounds.push({
    number: tournament.rounds.length + 1,
    matches: schedule.matches,
    byes: schedule.byes,
  });
  saveTournament();
  render();
  const compromises = [];
  if (schedule.costs.teammates > 0) compromises.push(`${schedule.costs.teammates} répétition(s) de partenaire`);
  if (schedule.costs.levelViolation > 0) compromises.push(`${schedule.costs.levelViolation} point(s) d’écart au-delà de 1`);
  if (schedule.costs.opponents > 0) compromises.push(`${schedule.costs.opponents} répétition(s) d’adversaire`);
  if (compromises.length > 0) {
    setHint(`Compromis nécessaires pour ce tour : ${compromises.join(", ")}.`);
  }
}

function saveMatchResult(matchIndex) {
  const round = currentRound();
  const match = round?.matches[matchIndex];
  if (!match) return;
  const teamInputs = [...document.querySelectorAll(`.team-score-input[data-match="${matchIndex}"]`)];
  if (teamInputs.length !== 2 || teamInputs.some((field) => field.value === "")) {
    setHint("Saisissez les deux scores avant de valider le résultat.");
    return;
  }
  const result = teamInputs.map((field) => Number(field.value));
  if (result.some((value) => !Number.isInteger(value) || value < 0 || value > 999)) {
    setHint("Saisissez des scores entiers compris entre 0 et 999.");
    return;
  }
  if (result[0] === result[1]) {
    setHint("Un match de badminton doit avoir un vainqueur. Saisissez deux scores différents.");
    return;
  }
  match.result = result;
  recomputePlayerTotals();
  editingMatchIndex = null;
  saveTournament();
  render();
}

function renderRankings() {
  const rankingPlayers = sortedPlayers();
  const appearances = new Map(tournament.players.map((player) => [player.id, { wins: 0, losses: 0, matches: 0 }]));
  for (const round of tournament.rounds) {
    for (const match of round.matches) {
      if (!match.result) continue;
      const winning = match.result[0] > match.result[1] ? match.teamA : match.teamB;
      const losing = match.result[0] > match.result[1] ? match.teamB : match.teamA;
      for (const id of winning) {
        const stats = appearances.get(id);
        stats.wins += 1;
        stats.matches += 1;
      }
      for (const id of losing) {
        const stats = appearances.get(id);
        stats.losses += 1;
        stats.matches += 1;
      }
    }
  }
  document.querySelector("#rankings-list").innerHTML = rankingPlayers.map((player, index) => {
    const stats = appearances.get(player.id);
    return `<div class="ranking-row">
      <span class="rank-number ${index < 3 ? "top-rank" : ""}">${String(index + 1).padStart(2, "0")}</span>
      <span class="rank-player">${escapeHtml(player.name)}<span class="rank-meta">${stats.wins}V · ${stats.losses}D · ${stats.matches} matchs</span></span>
      <span class="rank-points">${score(player)}<small>POINTS</small></span>
    </div>`;
  }).join("");
}

function downloadRankings() {
  const rows = [["Rang", "Joueur", "Niveau initial", "Points", "Victoires", "Défaites", "Matchs"]];
  const rankingPlayers = sortedPlayers();
  const stats = new Map(tournament.players.map((player) => [player.id, { wins: 0, losses: 0, matches: 0 }]));
  for (const round of tournament.rounds) {
    for (const match of round.matches) {
      if (!match.result) continue;
      const winner = match.result[0] > match.result[1] ? match.teamA : match.teamB;
      const loser = match.result[0] > match.result[1] ? match.teamB : match.teamA;
      for (const id of winner) { stats.get(id).wins += 1; stats.get(id).matches += 1; }
      for (const id of loser) { stats.get(id).losses += 1; stats.get(id).matches += 1; }
    }
  }
  rankingPlayers.forEach((player, index) => {
    const playerStats = stats.get(player.id);
    rows.push([index + 1, player.name, player.startingLevel ?? player.level, score(player), playerStats.wins, playerStats.losses, playerStats.matches]);
  });
  const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "classement-final-salade.csv";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

document.querySelector("#add-player-open").addEventListener("click", () => playerDialog.showModal());
document.querySelector("#add-player-row").addEventListener("click", () => playerDialog.showModal());
document.querySelector("[data-close-player]").addEventListener("click", () => playerDialog.close());
playerList.addEventListener("change", (event) => {
  const selector = event.target.closest("[data-player-level]");
  if (!selector) return;
  const player = playerById(selector.dataset.playerLevel);
  const level = Number(selector.value);
  if (!player || ![1, 2, 3].includes(level)) return;
  player.level = level;
  saveTournament();
  for (const teamRow of matchesContent.querySelectorAll(".team-row")) {
    const teamLevelDisplay = teamRow.querySelector(".team-level");
    const scoreInput = teamRow.querySelector(".team-score-input");
    const teamName = scoreInput?.dataset.team === "A" ? "teamA" : "teamB";
    const matchIndex = Number(scoreInput?.dataset.match);
    const match = currentRound()?.matches[matchIndex];
    if (!teamLevelDisplay || !match || !scoreInput) continue;
    const team = match[teamName];
    const total = team.reduce((sum, id) => sum + playerById(id).level, 0);
    const max = team.length * 3;
    teamLevelDisplay.setAttribute("aria-label", `Niveau combiné ${total} sur ${max}`);
    teamLevelDisplay.innerHTML = `<strong>${total}</strong><span class="team-level-dots" aria-hidden="true">${"●".repeat(total)}${"○".repeat(max - total)}</span>`;
  }
});
playerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(playerForm);
  const name = String(formData.get("name") || "").trim();
  const level = Number(formData.get("level"));
  if (!name || ![1, 2, 3].includes(level)) return;
  if (tournament.players.some((player) => player.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    playerForm.elements.name.setCustomValidity("Un joueur portant ce nom figure déjà dans l’équipe.");
    playerForm.elements.name.reportValidity();
    return;
  }
  playerForm.elements.name.setCustomValidity("");
  tournament.players.push({ id: makeId(), name, level, startingLevel: level, points: 0 });
  saveTournament();
  playerForm.reset();
  playerDialog.close();
  render();
});
playerForm.elements.name.addEventListener("input", () => playerForm.elements.name.setCustomValidity(""));
newRoundButton.addEventListener("click", startNewRound);
restartButton.addEventListener("click", () => {
  if (!window.confirm("Commencer un nouveau tournoi vierge ? Tous les joueurs, scores et tours enregistrés dans ce navigateur seront définitivement effacés.")) return;
  tournament = { version: 3, players: [], rounds: [], partners: [] };
  editingMatchIndex = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Impossible d’effacer le tournoi enregistré dans ce navigateur.", error);
    setHint("Le tournoi a été réinitialisé sur cette page, mais les données enregistrées dans le navigateur n’ont pas pu être effacées.");
  }
  render();
});
matchesContent.addEventListener("click", (event) => {
  const button = event.target.closest("[data-match-action]");
  if (!button) return;
  const matchIndex = Number(button.dataset.match);
  if (button.dataset.matchAction === "edit") {
    editingMatchIndex = matchIndex;
    render();
  } else if (button.dataset.matchAction === "validate" || button.dataset.matchAction === "save") {
    saveMatchResult(matchIndex);
  }
});
exportButton.addEventListener("click", () => {
  renderRankings();
  rankingsDialog.showModal();
});
document.querySelectorAll("[data-close-rankings]").forEach((button) => button.addEventListener("click", () => rankingsDialog.close()));
document.querySelector("#download-csv").addEventListener("click", downloadRankings);
playerDialog.addEventListener("click", (event) => {
  if (event.target === playerDialog) playerDialog.close();
});
rankingsDialog.addEventListener("click", (event) => {
  if (event.target === rankingsDialog) rankingsDialog.close();
});

render();
