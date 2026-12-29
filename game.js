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
let elapsedTime = 0;

const embers = Array.from({ length: 18 }, (_, i) => ({
  x: 340 + ((i * 73) % 600),
  y: 220 + ((i * 59) % 340),
  radius: 1.5 + (i % 3) * 0.8,
  speed: 14 + (i % 5) * 6,
  phase: i * 0.7,
}));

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
 * Draw a pottery kiln chamber with ceramic firebrick textures,
 * glowing furnace elements, and mechanical decorations.
 */
function drawKilnChamber() {
  const pulse = 0.85 + 0.15 * Math.sin(elapsedTime * 2.4);

  // Outer workshop wall
  ctx.fillStyle = "#2b2420";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Kiln outer steel & ceramic casing
  const kilnX = 210;
  const kilnY = 70;
  const kilnW = 860;
  const kilnH = 580;

  ctx.save();
  ctx.fillStyle = "#3c3530";
  drawRoundedRect(kilnX, kilnY, kilnW, kilnH, 28);
  ctx.fill();
  ctx.strokeStyle = "#5c5148";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Arched inner chamber
  const archLeft = 280;
  const archRight = 1000;
  const archBottom = 590;
  const archTopY = 230;
  const archCenterX = LOGICAL_WIDTH / 2;
  const archRadius = (archRight - archLeft) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(archLeft, archBottom);
  ctx.lineTo(archLeft, archTopY);
  ctx.arc(archCenterX, archTopY, archRadius, Math.PI, 0, false);
  ctx.lineTo(archRight, archBottom);
  ctx.closePath();
  ctx.clip();

  // Deep furnace interior gradient
  const innerGrad = ctx.createRadialGradient(
    archCenterX,
    460,
    40,
    archCenterX,
    410,
    420
  );
  innerGrad.addColorStop(0, `rgba(255, 168, 52, ${0.42 * pulse})`);
  innerGrad.addColorStop(0.55, "#4a2416");
  innerGrad.addColorStop(1, "#23120c");
  ctx.fillStyle = innerGrad;
  ctx.fillRect(archLeft, 60, archRight - archLeft, archBottom - 60);

  // Ceramic firebrick texture (staggered bricks)
  const brickW = 64;
  const brickH = 28;
  for (let row = 0; row < 20; row++) {
    const y = 70 + row * brickH;
    const offset = (row % 2) * (brickW / 2);
    for (let x = archLeft - brickW; x < archRight + brickW; x += brickW) {
      const bx = x + offset;
      const shade = ((row * 7 + Math.floor(bx / brickW) * 13) % 18) - 9;
      ctx.fillStyle = `rgb(${112 + shade}, ${58 + Math.floor(shade / 2)}, ${40 + Math.floor(shade / 3)})`;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(bx + 2, y + 2, brickW - 4, brickH - 4);
    }
  }
  ctx.globalAlpha = 1;

  // Glowing heating coils along left and right inner walls
  const coilPositions = [310, 365, 420, 475];
  coilPositions.forEach((cy, idx) => {
    const coilGlow = 0.78 + 0.22 * Math.sin(elapsedTime * 3 + idx * 0.9);
    // Left coil
    ctx.save();
    ctx.shadowColor = "#ff7b00";
    ctx.shadowBlur = 18 * coilGlow;
    ctx.fillStyle = `rgba(255, 195, 90, ${coilGlow})`;
    drawRoundedRect(archLeft + 10, cy, 26, 14, 6);
    ctx.fill();
    // Right coil
    drawRoundedRect(archRight - 36, cy, 26, 14, 6);
    ctx.fill();
    ctx.restore();
  });

  // Rising glowing embers
  embers.forEach((ember) => {
    const flicker = 0.5 + 0.5 * Math.sin(elapsedTime * 5 + ember.phase);
    ctx.fillStyle = `rgba(255, 200, 95, ${0.75 * flicker})`;
    ctx.beginPath();
    ctx.arc(ember.x, ember.y, ember.radius, 0, Math.PI * 2);
    ctx.fill();
  });

  // Ceramic kiln shelf / pedestal
  ctx.fillStyle = "#c9b89e";
  ctx.fillRect(390, 520, 500, 22);
  ctx.fillStyle = "#9e8b70";
  ctx.fillRect(390, 542, 500, 8);
  // Support posts
  ctx.fillStyle = "#8a775d";
  ctx.fillRect(425, 550, 34, 40);
  ctx.fillRect(821, 550, 34, 40);

  ctx.restore();

  // Archway cast-iron rim
  ctx.strokeStyle = "#1f1a17";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(archLeft, archBottom);
  ctx.lineTo(archLeft, archTopY);
  ctx.arc(archCenterX, archTopY, archRadius, Math.PI, 0, false);
  ctx.lineTo(archRight, archBottom);
  ctx.stroke();

  // Mechanical decorations: rivets around kiln casing
  ctx.fillStyle = "#8c7d70";
  for (let rx = kilnX + 32; rx <= kilnX + kilnW - 32; rx += 64) {
    ctx.beginPath();
    ctx.arc(rx, kilnY + 20, 4, 0, Math.PI * 2);
    ctx.arc(rx, kilnY + kilnH - 20, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top exhaust flue & damper lever
  ctx.fillStyle = "#4b433d";
  ctx.fillRect(archCenterX - 42, 16, 84, 56);
  ctx.strokeStyle = "#2b2420";
  ctx.lineWidth = 3;
  ctx.strokeRect(archCenterX - 42, 16, 84, 56);
  // Damper lever
  ctx.strokeStyle = "#b88a44";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(archCenterX + 42, 44);
  ctx.lineTo(archCenterX + 86, 30);
  ctx.stroke();
  ctx.fillStyle = "#d4a656";
  ctx.beginPath();
  ctx.arc(archCenterX + 86, 30, 7, 0, Math.PI * 2);
  ctx.fill();

  // Side mechanical pyrometer gauge
  const gaugeX = 1135;
  const gaugeY = 230;
  ctx.save();
  ctx.fillStyle = "#b88a44";
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f5efe2";
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 35, 0, Math.PI * 2);
  ctx.fill();
  // Gauge needle
  const needleAngle = -Math.PI * 0.75 + 0.65 * Math.PI * pulse;
  ctx.strokeStyle = "#b23a26";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gaugeX, gaugeY);
  ctx.lineTo(
    gaugeX + Math.cos(needleAngle) * 26,
    gaugeY + Math.sin(needleAngle) * 26
  );
  ctx.stroke();
  ctx.fillStyle = "#2c241d";
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw the active game screen with the pottery kiln chamber.
 */
function drawPlayingScreen() {
  drawKilnChamber();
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
  elapsedTime += dt;

  if (currentState === GAME_STATE.PLAYING) {
    embers.forEach((ember) => {
      ember.y -= ember.speed * dt;
      ember.x += Math.sin(elapsedTime * 2 + ember.phase) * 8 * dt;
      if (ember.y < 140) {
        ember.y = 520;
      }
    });
  }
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
