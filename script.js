const GRID_SIZE = 9;
let grid = [];       // status tiap kotak: true = terisi, false = kosong
let colorGrid = [];  // warna kelas CSS untuk tiap kotak terisi
let score = 0;
let highscore = Number(localStorage.getItem("blockBlastHighscore")) || 0;
let currentPieces = []; // 3 balok yang sedang bisa dipilih
let selectedPieceIndex = null; // index balok yang lagi dipilih pemain
let selectedDifficulty = "normal";
let draggingPieceIndex = null;
let dragMoved = false;
let nextScoreMilestone = 100;

// Kumpulan bentuk balok (mirip Tetris tapi lebih variatif)
// Setiap bentuk digambarkan sebagai array 2D: 1 = ada blok, 0 = kosong
const SHAPES = [
  [[1]],                          // kotak tunggal
  [[1, 1]],                       // domino horizontal
  [[1], [1]],                     // domino vertikal
  [[1, 1, 1]],                    // garis 3 horizontal
  [[1], [1], [1]],                // garis 3 vertikal
  [[1, 1], [1, 1]],               // kotak 2x2
  [[1, 1, 1], [1, 0, 0]],         // bentuk L
  [[1, 1, 1], [0, 0, 1]],         // bentuk L terbalik
  [[0, 1], [1, 1], [1, 0]],       // bentuk S/Z
  [[1, 1, 1, 1]],                 // garis 4 horizontal
];

// Warna signature untuk tiap bentuk, dipakai di tray & papan
const SHAPE_COLORS = [
  "c-amber", "c-cyan", "c-cyan", "c-violet", "c-violet",
  "c-rose", "c-lime", "c-lime", "c-sky", "c-amber",
];

const DIFFICULTY_SHAPES = {
  easy: [0, 1, 2, 3, 4, 5],
  normal: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  hard: [3, 4, 5, 6, 7, 8, 9, 9, 6, 7],
};

const boardEl = document.getElementById("board");
const trayEl = document.getElementById("pieceTray");
const backgroundMusic = document.getElementById("backgroundMusic");
const placeSound = document.getElementById("placeSound");
const clearSound = document.getElementById("clearSound");
const musicBtn = document.getElementById("musicBtn");
const settingsBtn = document.getElementById("settingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const musicToggle = document.getElementById("musicToggle");
const volumeControl = document.getElementById("volumeControl");
const restartGameBtn = document.getElementById("restartGameBtn");
const scoreExplosion = document.getElementById("scoreExplosion");
const difficultySelect = document.getElementById("difficultySelect");
const applyDifficultyBtn = document.getElementById("applyDifficultyBtn");
const resetHighscoreBtn = document.getElementById("resetHighscoreBtn");
const lobby = document.getElementById("lobby");
const startLobbyBtn = document.getElementById("startLobbyBtn");

const savedVolumeText = localStorage.getItem("blockBlastVolume");
const savedVolume = savedVolumeText === null ? 0.8 : Number(savedVolumeText);
if (Number.isFinite(savedVolume)) volumeControl.value = savedVolume;
backgroundMusic.volume = Number(volumeControl.value);

restartGameBtn.addEventListener("click", startGame);

function updateMusicButton() {
  const isPlaying = !backgroundMusic.paused;
  musicBtn.textContent = isPlaying ? "Musik: Nyala" : "Musik: Mati";
  musicBtn.setAttribute("aria-label", isPlaying ? "Matikan musik" : "Nyalakan musik");
  musicToggle.checked = isPlaying;
}

settingsBtn.addEventListener("click", () => {
  settingsPanel.classList.remove("hidden");
});

closeSettingsBtn.addEventListener("click", () => {
  settingsPanel.classList.add("hidden");
});

volumeControl.addEventListener("input", () => {
  backgroundMusic.volume = Number(volumeControl.value);
  localStorage.setItem("blockBlastVolume", volumeControl.value);
});

musicToggle.addEventListener("change", async () => {
  if (musicToggle.checked) {
    try {
      backgroundMusic.load();
      await backgroundMusic.play();
    } catch (error) {
      musicToggle.checked = false;
      updateMusicButton();
    }
  } else {
    backgroundMusic.pause();
  }
  updateMusicButton();
});

resetHighscoreBtn.addEventListener("click", () => {
  highscore = 0;
  localStorage.removeItem("blockBlastHighscore");
  updateScore();
});

applyDifficultyBtn.addEventListener("click", () => {
  selectedDifficulty = difficultySelect.value;
  settingsPanel.classList.add("hidden");
  startGame();
});

musicBtn.addEventListener("click", async () => {
  if (backgroundMusic.paused) {
    try {
      backgroundMusic.load();
      await backgroundMusic.play();
      updateMusicButton();
    } catch (error) {
      musicBtn.textContent = "Musik tidak tersedia";
      musicToggle.checked = false;
    }
  } else {
    backgroundMusic.pause();
    updateMusicButton();
  }
});

document.addEventListener("pointerdown", (event) => {
  if (event.target.closest("#settingsPanel, #settingsBtn")) return;
  if (!backgroundMusic.paused) return;
  backgroundMusic.play()
    .then(() => {
      updateMusicButton();
    })
    .catch(() => {});
}, { once: false });

function createBoard() {
  grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  colorGrid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  boardEl.innerHTML = "";
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cell = document.createElement("div");
      cell.classList.add("cell");
      cell.dataset.row = r;
      cell.dataset.col = c;
      cell.addEventListener("mouseenter", () => showPreview(r, c));
      cell.addEventListener("mouseleave", clearPreview);
      cell.addEventListener("click", () => placePieceAt(r, c));
      boardEl.appendChild(cell);
    }
  }
}

function generatePieces() {
  // Reset selection setiap kali tray baru dibuat
  selectedPieceIndex = null;
  const shapePool = DIFFICULTY_SHAPES[selectedDifficulty];
  currentPieces = Array.from({ length: 3 }, () => {
    const shapeIndex = shapePool[Math.floor(Math.random() * shapePool.length)];
    return { shape: SHAPES[shapeIndex], color: SHAPE_COLORS[shapeIndex], used: false };
  });
  renderTray();
}

function renderTray() {
  trayEl.innerHTML = "";
  currentPieces.forEach((piece, index) => {
    const pieceEl = document.createElement("div");
    pieceEl.classList.add("piece-option");
    if (piece.used) pieceEl.style.visibility = "hidden";
    if (index === selectedPieceIndex) pieceEl.classList.add("selected");

    const cols = piece.shape[0].length;
    pieceEl.style.gridTemplateColumns = `repeat(${cols}, 18px)`;

    piece.shape.flat().forEach((val) => {
      const cellEl = document.createElement("div");
      cellEl.classList.add("piece-cell", val ? "block" : "empty");
      if (val) cellEl.classList.add(piece.color);
      pieceEl.appendChild(cellEl);
    });

    pieceEl.addEventListener("click", () => selectPiece(index));
    pieceEl.addEventListener("pointerdown", event => {
      if (piece.used) return;
      event.preventDefault();
      selectPiece(index);
      draggingPieceIndex = index;
      dragMoved = false;
      pieceEl.classList.add("dragging");
    });
    trayEl.appendChild(pieceEl);
  });
}

function getBoardCellAtPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  return element?.closest("#board .cell") || null;
}

document.addEventListener("pointermove", event => {
  if (draggingPieceIndex === null) return;
  dragMoved = true;
  const cell = getBoardCellAtPoint(event.clientX, event.clientY);
  if (cell) {
    showPreview(Number(cell.dataset.row), Number(cell.dataset.col));
  } else {
    clearPreview();
  }
});

document.addEventListener("pointerup", event => {
  if (draggingPieceIndex === null) return;
  const cell = getBoardCellAtPoint(event.clientX, event.clientY);
  if (dragMoved && cell) {
    placePieceAt(Number(cell.dataset.row), Number(cell.dataset.col));
  }
  draggingPieceIndex = null;
  dragMoved = false;
  clearPreview();
  document.querySelectorAll(".piece-option.dragging")
    .forEach(element => element.classList.remove("dragging"));
});

function selectPiece(index) {
  if (!currentPieces[index] || currentPieces[index].used) return;
  selectedPieceIndex = index;
  renderTray();
}

function canPlaceAt(shape, row, col) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[0].length; c++) {
      if (!shape[r][c]) continue;
      const gr = row + r, gc = col + c;
      if (gr < 0 || gr >= GRID_SIZE || gc < 0 || gc >= GRID_SIZE) return false;
      if (grid[gr][gc]) return false;
    }
  }
  return true;
}

function showPreview(row, col) {
  clearPreview();
  if (selectedPieceIndex === null || !currentPieces[selectedPieceIndex] ||
      currentPieces[selectedPieceIndex].used) return;
  const shape = currentPieces[selectedPieceIndex].shape;
  const valid = canPlaceAt(shape, row, col);

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[0].length; c++) {
      if (!shape[r][c]) continue;
      const gr = row + r, gc = col + c;
      if (gr < 0 || gr >= GRID_SIZE || gc < 0 || gc >= GRID_SIZE) continue;
      const cellEl = boardEl.children[gr * GRID_SIZE + gc];
      cellEl.classList.add(valid ? "preview" : "invalid-preview");
    }
  }
}

function clearPreview() {
  document.querySelectorAll(".preview, .invalid-preview")
    .forEach(el => el.classList.remove("preview", "invalid-preview"));
}

function placePieceAt(row, col) {
  if (selectedPieceIndex === null || !currentPieces[selectedPieceIndex] ||
      currentPieces[selectedPieceIndex].used) return;
  const piece = currentPieces[selectedPieceIndex];
  const shape = piece.shape;
  if (!canPlaceAt(shape, row, col)) return;
  const placedCells = [];

  // Tandai grid sebagai terisi + simpan warnanya
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[0].length; c++) {
      if (shape[r][c]) {
        grid[row + r][col + c] = true;
        colorGrid[row + r][col + c] = piece.color;
        placedCells.push(boardEl.children[(row + r) * GRID_SIZE + col + c]);
      }
    }
  }

  score += shape.flat().filter(Boolean).length; // +1 per blok yang ditaruh
  piece.used = true;
  selectedPieceIndex = null;

  placeSound.currentTime = 0;
  placeSound.play().catch(() => {});

  clearPreview();
  const { linesCleared, clearedCells } = clearLines();
  redrawBoard();
  clearedCells.forEach(cell => cell.classList.add("clearing"));
  setTimeout(() => {
    clearedCells.forEach(cell => cell.classList.remove("clearing"));
  }, 650);
  placedCells.forEach(cell => cell.classList.add("cracked"));
  setTimeout(() => {
    placedCells.forEach(cell => cell.classList.remove("cracked"));
  }, 550);
  updateScore();
  flashClearedFeedback(linesCleared);

  if (currentPieces.every(p => p.used)) generatePieces();
  checkGameOver();
}

function clearLines() {
  const fullRows = [];
  const fullCols = [];
  const clearedCellIndexes = new Set();

  for (let r = 0; r < GRID_SIZE; r++) {
    if (grid[r].every(cell => cell)) fullRows.push(r);
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    if (grid.every(row => row[c])) fullCols.push(c);
  }

  fullRows.forEach(r => {
    for (let c = 0; c < GRID_SIZE; c++) clearedCellIndexes.add(r * GRID_SIZE + c);
  });
  fullCols.forEach(c => {
    for (let r = 0; r < GRID_SIZE; r++) clearedCellIndexes.add(r * GRID_SIZE + c);
  });

  fullRows.forEach(r => {
    grid[r].fill(false);
    colorGrid[r].fill(null);
  });
  fullCols.forEach(c => {
    for (let r = 0; r < GRID_SIZE; r++) {
      grid[r][c] = false;
      colorGrid[r][c] = null;
    }
  });

  const linesCleared = fullRows.length + fullCols.length;
  if (linesCleared > 0) {
    score += linesCleared * 20; // bonus skor per baris/kolom yang hancur
    clearSound.currentTime = 0;
    clearSound.play().catch(() => {});
  }
  return {
    linesCleared,
    clearedCells: [...clearedCellIndexes].map(index => boardEl.children[index]),
  };
}

function flashClearedFeedback(linesCleared) {
  if (linesCleared <= 0) return;
  const scoreEl = document.getElementById("score");
  scoreEl.classList.remove("pop");
  // Force reflow supaya animasi bisa retrigger
  void scoreEl.offsetWidth;
  scoreEl.classList.add("pop");
}

function redrawBoard() {
  const colorClasses = ["c-amber", "c-cyan", "c-violet", "c-rose", "c-lime", "c-sky"];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cellEl = boardEl.children[r * GRID_SIZE + c];
      cellEl.classList.toggle("filled", grid[r][c]);
      cellEl.classList.remove(...colorClasses);
      if (grid[r][c] && colorGrid[r][c]) {
        cellEl.classList.add(colorGrid[r][c]);
      }
    }
  }
}

function updateScore() {
  document.getElementById("score").textContent = score;
  while (score >= nextScoreMilestone) {
    triggerScoreExplosion();
    nextScoreMilestone += 100;
  }
  if (score > highscore) {
    highscore = score;
    try {
      localStorage.setItem("blockBlastHighscore", highscore);
    } catch (e) {
      // localStorage bisa gagal di beberapa lingkungan (mis. mode privat) - abaikan
    }
  }
  document.getElementById("highscore").textContent = highscore;
}

function triggerScoreExplosion() {
  scoreExplosion.innerHTML = "";
  for (let index = 0; index < 16; index++) {
    const particle = document.createElement("span");
    particle.className = "score-particle";
    particle.style.setProperty("--angle", `${index * 22.5}deg`);
    particle.style.setProperty("--distance", `${38 + (index % 3) * 12}px`);
    scoreExplosion.appendChild(particle);
  }
  scoreExplosion.classList.remove("burst");
  void scoreExplosion.offsetWidth;
  scoreExplosion.classList.add("burst");
}

function checkGameOver() {
  const anyFit = currentPieces.some(piece => {
    if (piece.used) return false;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlaceAt(piece.shape, r, c)) return true;
      }
    }
    return false;
  });

  if (!anyFit) {
    document.getElementById("finalScore").textContent = `Skor kamu: ${score}`;
    document.getElementById("overlay").classList.remove("hidden");
  }
}

document.getElementById("restartBtn").addEventListener("click", startGame);

startLobbyBtn.addEventListener("click", () => {
  lobby.classList.add("hidden");
  startGame();
});

function startGame() {
  score = 0;
  nextScoreMilestone = 100;
  selectedPieceIndex = null;
  document.getElementById("overlay").classList.add("hidden");
  createBoard();
  generatePieces();
  updateScore();
}