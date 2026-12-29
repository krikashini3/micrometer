const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

const GAME_STATE = {
  TITLE: "title",
  PLAYING: "playing",
};

let currentState = GAME_STATE.TITLE;
let lastTime = 0;

const pointer = {
  x: 0,
  y: 0,
  isHoveringStart: false,
};

const startButton = {
  x: LOGICAL_WIDTH / 2 - 130,
  y: 545,
  width: 260,
  height: 60,
  radius: 12,
};

/**
 * Resize the canvas backing store for crisp high-DPI rendering
 * while keeping logical coordinates fixed at 1280x720.
 */
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);

  ctx.setTransform(
    canvas.width / LOGICAL_WIDTH,
    0,
    0,
    canvas.height / LOGICAL_HEIGHT,
    0,
    0
  );
}

/**
 * Convert client pointer coordinates to logical canvas coordinates.
 * @param {number} clientX
 * @param {number} clientY
 */
function getLogicalPointer(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
    y: ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
  };
}

/**
 * Check if a point is inside the start button.
 * @param {number} x
 * @param {number} y
 */
function isInsideStartButton(x, y) {
  return (
    x >= startButton.x &&
    x <= startButton.x + startButton.width &&
    y >= startButton.y &&
    y <= startButton.y + startButton.height
  );
}

/**
 * Draw a rounded rectangle path.
 */
function drawRoundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

/**
 * Draw the ceramic workshop / precision drafting background.
 */
function drawBackground() {
  // Warm porcelain gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  bgGrad.addColorStop(0, "#f5f0e6");
  bgGrad.addColorStop(1, "#e6dec8");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle precision grid
  ctx.strokeStyle = "rgba(120, 105, 85, 0.12)";
  ctx.lineWidth = 1;
  const gridSize = 40;

  for (let x = 0; x <= LOGICAL_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LOGICAL_HEIGHT);
    ctx.stroke();
  }

  for (let y = 0; y <= LOGICAL_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_WIDTH, y);
    ctx.stroke();
  }

  // Decorative outer drafting frame
  ctx.strokeStyle = "rgba(92, 77, 60, 0.25)";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, LOGICAL_WIDTH - 48, LOGICAL_HEIGHT - 48);
}

/**
 * Draw the title screen: title, instructions card, and start button.
 */
function drawTitleScreen() {
  // Title
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#2c241d";
  ctx.font = "700 58px system-ui, -apple-system, sans-serif";
  ctx.fillText("CERAMIC MICROMETER", LOGICAL_WIDTH / 2, 115);

  ctx.fillStyle = "#6b5b4b";
  ctx.font = "500 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("Precision Measurement & Calibration", LOGICAL_WIDTH / 2, 165);

  // Instructions panel
  const panelX = LOGICAL_WIDTH / 2 - 360;
  const panelY = 215;
  const panelW = 720;
  const panelH = 285;

  ctx.save();
  ctx.shadowColor = "rgba(44, 36, 29, 0.12)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#fbf8f1";
  drawRoundedRect(panelX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#d5c7b2";
  ctx.lineWidth = 2;
  drawRoundedRect(panelX, panelY, panelW, panelH, 16);
  ctx.stroke();

  // Instructions header
  ctx.fillStyle = "#3a2f26";
  ctx.font = "700 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("HOW TO PLAY", LOGICAL_WIDTH / 2, panelY + 42);

  // Divider line
  ctx.strokeStyle = "#e3d8c5";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(panelX + 48, panelY + 68);
  ctx.lineTo(panelX + panelW - 48, panelY + 68);
  ctx.stroke();

  // Instruction lines
  const instructions = [
    "1. Inspect the ceramic component placed between the anvil and spindle.",
    "2. Rotate the thimble using the Mouse, Touch, or Arrow Keys to close the gap.",
    "3. Read the main sleeve and thimble scales to determine the exact thickness.",
    "4. Lock in your measurement to score points for accuracy.",
  ];

  ctx.textAlign = "left";
  ctx.fillStyle = "#4a3e33";
  ctx.font = "500 19px system-ui, -apple-system, sans-serif";

  instructions.forEach((line, index) => {
    ctx.fillText(line, panelX + 48, panelY + 110 + index * 42);
  });

  // Start button
  ctx.save();
  ctx.shadowColor = "rgba(44, 36, 29, 0.2)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = pointer.isHoveringStart ? "#9a4e32" : "#b25d3d";
  drawRoundedRect(
    startButton.x,
    startButton.y,
    startButton.width,
    startButton.height,
    startButton.radius
  );
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#fffaf3";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "START",
    startButton.x + startButton.width / 2,
    startButton.y + startButton.height / 2
  );

  // Subtle keyboard hint
  ctx.fillStyle = "#7b6b5b";
  ctx.font = "500 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("Click START or press Enter / Space", LOGICAL_WIDTH / 2, 635);
}

/**
 * Draw the active game screen placeholder.
 */
function drawPlayingScreen() {
  ctx.fillStyle = "#2c241d";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 32px system-ui, sans-serif";
  ctx.fillText(
    "Measurement Workspace Ready",
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT / 2
  );
}

/**
 * Start the game.
 */
function startGame() {
  if (currentState === GAME_STATE.TITLE) {
    currentState = GAME_STATE.PLAYING;
    canvas.style.cursor = "default";
  }
}

/**
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  void dt;
}

/**
 * Render the current frame.
 */
function render() {
  drawBackground();

  if (currentState === GAME_STATE.TITLE) {
    drawTitleScreen();
  } else {
    drawPlayingScreen();
  }
}

/**
 * Main animation loop.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

canvas.addEventListener("pointermove", (event) => {
  if (currentState !== GAME_STATE.TITLE) return;
  const pos = getLogicalPointer(event.clientX, event.clientY);
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.isHoveringStart = isInsideStartButton(pos.x, pos.y);
  canvas.style.cursor = pointer.isHoveringStart ? "pointer" : "default";
});

canvas.addEventListener("pointerdown", (event) => {
  if (currentState !== GAME_STATE.TITLE) return;
  const pos = getLogicalPointer(event.clientX, event.clientY);
  if (isInsideStartButton(pos.x, pos.y)) {
    startGame();
  }
});

window.addEventListener("keydown", (event) => {
  if (
    currentState === GAME_STATE.TITLE &&
    (event.key === "Enter" || event.key === " ")
  ) {
    event.preventDefault();
    startGame();
  }
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
