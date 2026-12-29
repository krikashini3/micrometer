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
let currentLevel = 1;
let targetReached = false;
let levelFailed = false;
let failureReason = "";
let thermalTimer = 0;
let fogOpacity = 0;
let shakeTime = 0;
let wasCalibrated = false;
let audioCtx = null;

/**
 * Play a synthesized Web Audio sound effect.
 * @param {"tick" | "calibrated" | "bounce" | "victory" | "fail"} type
 */
function playSound(type) {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "tick") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === "calibrated") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === "bounce") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.08);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === "victory") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === "fail") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(95, now + 0.25);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

const piston = {
  x: 640,
  width: 44,
  baseY: 360,
  y: 360,
  height: 28,
};

const thermalCracks = [
  { startX: 490, startY: 165, endX: 520, endY: 520, progress: 0.1, speed: 0.045 },
  { startX: 780, startY: 165, endX: 750, endY: 520, progress: 0.35, speed: 0.04 },
];

const LEVELS = {
  1: {
    name: "Introductory Kiln Chamber",
    hasThermalCracks: false,
    thermalCrackTimer: null,
    leftStart: 3.0,
    rightStart: 11.5,
  },
  2: {
    name: "Thermal Kiln Chamber",
    hasThermalCracks: true,
    thermalCrackTimer: 30,
    leftStart: 1.5,
    rightStart: 14.0,
  },
};

const embers = Array.from({ length: 18 }, (_, i) => ({
  x: 340 + ((i * 73) % 600),
  y: 220 + ((i * 59) % 340),
  radius: 1.5 + (i % 3) * 0.8,
  speed: 14 + (i % 5) * 6,
  phase: i * 0.7,
}));

const GRAVITY = 980;
const MARBLE_FRICTION = 0.992;
const MARBLE_BOUNCE = 0.55;
const MARBLE_ACCEL = 720;

const keys = {
  left: false,
  right: false,
  up: false,
  thimbleLeftDec: false,
  thimbleLeftInc: false,
  thimbleRightDec: false,
  thimbleRightInc: false,
};

const marble = {
  x: 425,
  y: 502,
  vx: 0,
  vy: 0,
  radius: 18,
  angle: 0,
  onGround: true,
};

const micrometer = {
  left: {
    value: 3.0, // mm (0..25) - starts misaligned
    min: 0,
    max: 25,
    baseX: 350,
    y: 470,
    thimbleRect: { x: 0, y: 0, w: 0, h: 0 },
  },
  right: {
    value: 11.5, // mm (0..25) - starts misaligned
    min: 0,
    max: 25,
    baseX: 930,
    y: 470,
    thimbleRect: { x: 0, y: 0, w: 0, h: 0 },
  },
  activeNode: null, // "left" | "right" | null
  dragStartY: 0,
  dragStartValue: 0,
};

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

const nextLevelButton = {
  x: LOGICAL_WIDTH / 2 - 130,
  y: 410,
  width: 260,
  height: 54,
  radius: 12,
};

const restartButton = {
  x: LOGICAL_WIDTH / 2 - 130,
  y: 410,
  width: 260,
  height: 54,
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
 * Compute the narrow bridge bounds and alignment from the two micrometer nodes.
 */
function getBridgeBounds() {
  const pxPerMm = 5.2;
  const leftTip = micrometer.left.baseX + (95 + 30 + micrometer.left.value * pxPerMm);
  const rightTip = micrometer.right.baseX - (95 + 30 + micrometer.right.value * pxPerMm);
  const widthPx = Math.max(0, rightTip - leftTip);
  const center = (leftTip + rightTip) / 2;
  const offsetMm = (center - LOGICAL_WIDTH / 2) / pxPerMm;
  return {
    left: leftTip,
    right: rightTip,
    top: 520,
    bottom: 538,
    widthPx,
    widthMm: widthPx / pxPerMm,
    center,
    offsetMm,
  };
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

  // Outer kiln support ledges & posts
  ctx.fillStyle = "#9e8b70";
  ctx.fillRect(390, 520, 85, 22);
  ctx.fillRect(805, 520, 85, 22);
  ctx.fillStyle = "#8a775d";
  ctx.fillRect(415, 542, 34, 48);
  ctx.fillRect(831, 542, 34, 48);

  // Adjustable narrow bridge connected to micrometer spindle tips
  const bridge = getBridgeBounds();
  if (bridge.widthPx > 2) {
    const isAligned = Math.abs(bridge.offsetMm) <= 1.0;

    // When calibrated/aligned, draw seamless bridge rails to outer ledges
    if (isAligned) {
      ctx.fillStyle = "rgba(34, 197, 94, 0.35)";
      ctx.fillRect(475, bridge.top + 4, Math.max(0, bridge.left - 475), 6);
      ctx.fillRect(bridge.right, bridge.top + 4, Math.max(0, 805 - bridge.right), 6);
    }

    ctx.fillStyle = isAligned ? "#d6c5ab" : "#c9b89e";
    ctx.fillRect(bridge.left, bridge.top, bridge.widthPx, bridge.bottom - bridge.top);
    ctx.strokeStyle = isAligned ? "#22c55e" : "#786752";
    ctx.lineWidth = 2;
    ctx.strokeRect(bridge.left, bridge.top, bridge.widthPx, bridge.bottom - bridge.top);

    // Bridge center alignment mark vs chamber centerline
    ctx.strokeStyle = isAligned ? "#16a34a" : "#ef4444";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bridge.center, bridge.top);
    ctx.lineTo(bridge.center, bridge.bottom);
    ctx.stroke();
  }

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
 * Draw the rolling ceramic/glass marble with rotation.
 */
function drawMarble() {
  ctx.save();
  ctx.translate(marble.x, marble.y);

  // Subtle shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(3, 5, marble.radius * 0.95, marble.radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  // Marble body
  const grad = ctx.createRadialGradient(
    -marble.radius * 0.3,
    -marble.radius * 0.3,
    marble.radius * 0.15,
    0,
    0,
    marble.radius
  );
  grad.addColorStop(0, "#e0f2fe");
  grad.addColorStop(0.45, "#38bdf8");
  grad.addColorStop(1, "#0369a1");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, marble.radius, 0, Math.PI * 2);
  ctx.fill();

  // Rotating inner swirl to show rolling motion
  ctx.save();
  ctx.rotate(marble.angle);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, marble.radius * 0.58, -0.4, 1.4);
  ctx.stroke();
  ctx.restore();

  // Specular highlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.beginPath();
  ctx.arc(-marble.radius * 0.35, -marble.radius * 0.35, marble.radius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw a single micrometer node (sleeve, spindle, and adjustable screw thimble).
 * @param {"left" | "right"} side
 */
function drawMicrometerNode(side) {
  const node = micrometer[side];
  const dir = side === "left" ? 1 : -1;
  const pxPerMm = 5.2;
  const travel = node.value * pxPerMm;

  const y = node.y;
  const sleeveStartX = node.baseX;
  const sleeveLen = 95;
  const spindleTipX = sleeveStartX + dir * (sleeveLen + 30 + travel);

  // Mounting bracket on kiln shelf
  ctx.fillStyle = "#5c534a";
  drawRoundedRect(sleeveStartX - 18, y - 28, 36, 78, 6);
  ctx.fill();
  ctx.strokeStyle = "#2b2420";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Extending spindle
  ctx.fillStyle = "#cbd5e1";
  const spindleX = Math.min(sleeveStartX, spindleTipX);
  const spindleW = Math.abs(spindleTipX - sleeveStartX);
  ctx.fillRect(spindleX, y - 8, spindleW, 16);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(spindleX, y - 8, spindleW, 16);

  // Spindle measuring face
  ctx.fillStyle = "#94a3b8";
  ctx.fillRect(spindleTipX - (dir > 0 ? 6 : 0), y - 12, 6, 24);

  // Graduated sleeve
  const sleeveX = dir > 0 ? sleeveStartX : sleeveStartX - sleeveLen;
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(sleeveX, y - 16, sleeveLen, 32);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.strokeRect(sleeveX, y - 16, sleeveLen, 32);

  // Sleeve scale ticks
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    const tx = sleeveX + (i / 10) * sleeveLen;
    const tickH = i % 5 === 0 ? 10 : 6;
    ctx.beginPath();
    ctx.moveTo(tx, y - 16);
    ctx.lineTo(tx, y - 16 + tickH);
    ctx.stroke();
  }

  // Adjustable screw thimble
  const thimbleW = 54;
  const thimbleH = 48;
  const thimbleCenterX = sleeveStartX - dir * (28 - travel * 0.35);
  const thimbleX = thimbleCenterX - thimbleW / 2;
  const thimbleY = y - thimbleH / 2;

  node.thimbleRect = { x: thimbleX, y: thimbleY, w: thimbleW, h: thimbleH };

  const isActive = micrometer.activeNode === side;
  const thimbleGrad = ctx.createLinearGradient(0, thimbleY, 0, thimbleY + thimbleH);
  thimbleGrad.addColorStop(0, isActive ? "#fcd34d" : "#d4a656");
  thimbleGrad.addColorStop(0.5, isActive ? "#f59e0b" : "#b88a44");
  thimbleGrad.addColorStop(1, "#785722");

  ctx.fillStyle = thimbleGrad;
  drawRoundedRect(thimbleX, thimbleY, thimbleW, thimbleH, 6);
  ctx.fill();
  ctx.strokeStyle = "#3f2e12";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Knurled screw lines on thimble
  ctx.strokeStyle = "rgba(44, 30, 10, 0.45)";
  ctx.lineWidth = 1.5;
  const phaseOffset = (node.value * 4) % 6;
  for (let ky = thimbleY + 6 + phaseOffset; ky < thimbleY + thimbleH - 4; ky += 6) {
    ctx.beginPath();
    ctx.moveTo(thimbleX + 6, ky);
    ctx.lineTo(thimbleX + thimbleW - 6, ky);
    ctx.stroke();
  }

  // Node readout label
  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    `${side === "left" ? "Node A" : "Node B"}: ${node.value.toFixed(2)} mm`,
    sleeveStartX,
    y - 42
  );
}

/**
 * Draw the two-node micrometer assembly and gap readout.
 */
function drawMicrometerAssembly() {
  drawMicrometerNode("left");
  drawMicrometerNode("right");

  // Bridge width & alignment readout
  const bridge = getBridgeBounds();
  const isAligned = Math.abs(bridge.offsetMm) <= 1.0;
  const alignText = isAligned
    ? "Aligned"
    : `Offset: ${bridge.offsetMm >= 0 ? "+" : ""}${bridge.offsetMm.toFixed(1)} mm`;

  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  drawRoundedRect(LOGICAL_WIDTH / 2 - 210, 86, 420, 38, 10);
  ctx.fill();

  ctx.fillStyle = isAligned ? "#86efac" : "#fde68a";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `Bridge Width: ${bridge.widthMm.toFixed(2)} mm  |  ${alignText}`,
    LOGICAL_WIDTH / 2,
    105
  );

  // Subtle controls hint at bottom
  ctx.fillStyle = "rgba(248, 250, 252, 0.7)";
  ctx.font = "500 14px system-ui, sans-serif";
  ctx.fillText(
    "Thimbles: Drag or Scroll | Q/E: Node A | J/L: Node B | Arrows/WASD: Marble",
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT - 22
  );
}

/**
 * Draw the target indicator on the far (right) side of the bridge.
 */
function drawTargetIndicator() {
  const targetX = 848;
  const targetY = 520;
  const pulse = 0.7 + 0.3 * Math.sin(elapsedTime * 4);
  const reached =
    Math.abs(marble.x - targetX) < 28 &&
    Math.abs(marble.y + marble.radius - targetY) < 12;

  ctx.save();

  // Glowing target pad on the far ledge
  ctx.shadowColor = reached ? "#22c55e" : "#f59e0b";
  ctx.shadowBlur = reached ? 20 : 12 * pulse;
  ctx.fillStyle = reached ? "#22c55e" : `rgba(245, 158, 11, ${0.75 + 0.25 * pulse})`;
  drawRoundedRect(targetX - 26, targetY - 6, 52, 6, 3);
  ctx.fill();

  // Floating directional chevron above the target
  const bobY = targetY - 58 + Math.sin(elapsedTime * 3.5) * 4;
  ctx.strokeStyle = reached ? "#86efac" : "#fde68a";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(targetX - 10, bobY - 6);
  ctx.lineTo(targetX, bobY + 4);
  ctx.lineTo(targetX + 10, bobY - 6);
  ctx.stroke();

  // Target label
  ctx.shadowBlur = 0;
  ctx.fillStyle = reached ? "#86efac" : "#fde68a";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(reached ? "TARGET REACHED!" : "TARGET", targetX, bobY - 12);

  ctx.restore();
}

/**
 * Draw the top HUD displaying level info, calibration values,
 * bridge status, and objective progress.
 */
function drawHUD() {
  const bridge = getBridgeBounds();
  const isCalibrated = bridge.widthPx > 2 && Math.abs(bridge.offsetMm) <= 1.0;
  const objectivesDone = (isCalibrated ? 1 : 0) + (targetReached ? 1 : 0);

  // Top HUD bar
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  drawRoundedRect(36, 16, LOGICAL_WIDTH - 72, 62, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textBaseline = "middle";

  // 1. Level Information (left)
  const levelConfig = LEVELS[currentLevel] || LEVELS[1];
  ctx.textAlign = "left";
  ctx.fillStyle = "#fde68a";
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillText(`LEVEL ${currentLevel}`, 56, 36);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 13px system-ui, sans-serif";
  const thermalText = levelConfig.hasThermalCracks
    ? `Thermal Timer: ${Math.max(0, thermalTimer).toFixed(1)}s`
    : "No Thermal Cracks";
  ctx.fillText(`${levelConfig.name} • ${thermalText}`, 56, 58);

  // 2. Calibration Values (center-left)
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText(
    `Node A: ${micrometer.left.value.toFixed(2)} mm   |   Node B: ${micrometer.right.value.toFixed(2)} mm`,
    275,
    36
  );
  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 13px system-ui, sans-serif";
  ctx.fillText(`Bridge Width: ${bridge.widthMm.toFixed(2)} mm`, 275, 58);

  // 3. Bridge Status (center-right)
  ctx.textAlign = "center";
  ctx.fillStyle = isCalibrated ? "#86efac" : "#fca5a5";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillText(
    isCalibrated ? "BRIDGE: CALIBRATED" : "BRIDGE: MISALIGNED",
    785,
    36
  );
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 13px system-ui, sans-serif";
  ctx.fillText(
    `Offset: ${bridge.offsetMm >= 0 ? "+" : ""}${bridge.offsetMm.toFixed(1)} mm`,
    785,
    58
  );

  // 4. Objective Progress (right)
  ctx.textAlign = "right";
  ctx.fillStyle = objectivesDone === 2 ? "#86efac" : "#fde68a";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillText(`OBJECTIVES: ${objectivesDone} / 2`, LOGICAL_WIDTH - 56, 36);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 13px system-ui, sans-serif";
  ctx.fillText(
    `${isCalibrated ? "✓" : "○"} Align Bridge   ${targetReached ? "✓" : "○"} Reach Target`,
    LOGICAL_WIDTH - 56,
    58
  );

  ctx.restore();
}

/**
 * Restart the current level immediately.
 */
function restartLevel(resetToLevelOne = false) {
  if (resetToLevelOne) {
    currentLevel = 1;
  }
  const cfg = LEVELS[currentLevel];
  micrometer.left.value = cfg.leftStart;
  micrometer.right.value = cfg.rightStart;
  marble.x = 425;
  marble.y = 502;
  marble.vx = 0;
  marble.vy = 0;
  marble.angle = 0;
  targetReached = false;
  levelFailed = false;
  failureReason = "";
  thermalTimer = cfg.thermalCrackTimer || 0;
  fogOpacity = 0;
  thermalCracks.forEach((c, i) => {
    c.progress = i === 0 ? 0.1 : 0.35;
  });
  canvas.style.cursor = "default";
}

/**
 * Trigger a failure screen with a clear reason.
 * @param {string} reason
 */
function triggerFailure(reason) {
  if (levelFailed || targetReached) return;
  levelFailed = true;
  failureReason = reason;
  shakeTime = 0.28;
  playSound("fail");
  canvas.style.cursor = "default";
}

/**
 * Advance to the next level and reset marble & micrometer state.
 */
function nextLevel() {
  if (!LEVELS[currentLevel + 1]) {
    restartLevel(true);
    return;
  }
  currentLevel += 1;
  restartLevel(false);
}

/**
 * Draw the level completion overlay with a Next Level button.
 */
function drawLevelCompleteOverlay() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const cardX = LOGICAL_WIDTH / 2 - 260;
  const cardY = 230;
  const cardW = 520;
  const cardH = 260;

  ctx.fillStyle = "#fbf8f1";
  drawRoundedRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = "#22c55e";
  ctx.lineWidth = 3;
  ctx.stroke();

  const isFinalVictory = !LEVELS[currentLevel + 1];
  const titleText = isFinalVictory ? "VICTORY!" : `LEVEL ${currentLevel} COMPLETE!`;
  const subText = isFinalVictory
    ? "You mastered the Ceramic Micrometer & Kiln!"
    : "Bridge calibrated and marble delivered safely.";
  const btnText = isFinalVictory ? "PLAY AGAIN" : "NEXT LEVEL";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#15803d";
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillText(titleText, LOGICAL_WIDTH / 2, 290);

  ctx.fillStyle = "#4a3e33";
  ctx.font = "500 18px system-ui, sans-serif";
  ctx.fillText(subText, LOGICAL_WIDTH / 2, 342);

  // Next Level / Play Again button
  ctx.fillStyle = pointer.isHoveringNext ? "#15803d" : "#16a34a";
  drawRoundedRect(
    nextLevelButton.x,
    nextLevelButton.y,
    nextLevelButton.width,
    nextLevelButton.height,
    nextLevelButton.radius
  );
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText(
    btnText,
    nextLevelButton.x + nextLevelButton.width / 2,
    nextLevelButton.y + nextLevelButton.height / 2
  );
  ctx.restore();
}

/**
 * Draw the failure screen overlay with instant restart.
 */
function drawFailureOverlay() {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const cardX = LOGICAL_WIDTH / 2 - 260;
  const cardY = 230;
  const cardW = 520;
  const cardH = 260;

  ctx.fillStyle = "#fbf8f1";
  drawRoundedRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = "#ef4444";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#b91c1c";
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillText("KILN FAILURE!", LOGICAL_WIDTH / 2, 290);

  ctx.fillStyle = "#4a3e33";
  ctx.font = "500 18px system-ui, sans-serif";
  ctx.fillText(failureReason, LOGICAL_WIDTH / 2, 342);

  // Restart button
  ctx.fillStyle = pointer.isHoveringRestart ? "#991b1b" : "#dc2626";
  drawRoundedRect(
    restartButton.x,
    restartButton.y,
    restartButton.width,
    restartButton.height,
    restartButton.radius
  );
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText(
    "RESTART (R)",
    restartButton.x + restartButton.width / 2,
    restartButton.y + restartButton.height / 2
  );
  ctx.restore();
}

/**
 * Draw an oscillating mechanical piston in Level 2+ for added challenge.
 */
function drawMechanicalPiston() {
  if (currentLevel < 2) return;

  ctx.save();
  // Vertical piston shaft
  ctx.fillStyle = "#64748b";
  ctx.fillRect(piston.x - 8, 130, 16, piston.y - 130);

  // Brass piston head
  ctx.fillStyle = "#b88a44";
  drawRoundedRect(
    piston.x - piston.width / 2,
    piston.y,
    piston.width,
    piston.height,
    6
  );
  ctx.fill();
  ctx.strokeStyle = "#3f2e12";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw moving thermal crack lines in Level 2+ that threaten the marble and bridge.
 */
function drawThermalCracks() {
  const cfg = LEVELS[currentLevel];
  if (!cfg || !cfg.hasThermalCracks) return;

  ctx.save();
  thermalCracks.forEach((crack, idx) => {
    const tipX = crack.startX + (crack.endX - crack.startX) * crack.progress;
    const tipY = crack.startY + (crack.endY - crack.startY) * crack.progress;
    const midX = (crack.startX + tipX) / 2 + Math.sin(elapsedTime * 3 + idx * 2) * 10;
    const midY = (crack.startY + tipY) / 2;

    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(crack.startX, crack.startY);
    ctx.lineTo(midX, midY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Glowing crack tip
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/**
 * Draw drifting fog in Level 2+ that gradually obscures the target indicator.
 */
function drawDriftingFog() {
  if (currentLevel < 2 || fogOpacity <= 0) return;

  ctx.save();
  for (let i = 0; i < 4; i++) {
    const fx = 815 + Math.sin(elapsedTime * 0.6 + i * 1.6) * 45 + (i - 1.5) * 24;
    const fy = 475 + Math.cos(elapsedTime * 0.4 + i) * 14;
    const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, 78);
    grad.addColorStop(0, `rgba(214, 206, 194, ${fogOpacity * 0.75})`);
    grad.addColorStop(1, "rgba(214, 206, 194, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fx, fy, 78, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw the active game screen with the pottery kiln chamber.
 */
function drawPlayingScreen() {
  drawKilnChamber();
  drawThermalCracks();
  drawMechanicalPiston();
  drawTargetIndicator();
  drawDriftingFog();
  drawMicrometerAssembly();
  drawMarble();
  drawHUD();

  if (targetReached) {
    drawLevelCompleteOverlay();
  } else if (levelFailed) {
    drawFailureOverlay();
  }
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
/**
 * Update marble physics, gravity, and kiln chamber collisions.
 * @param {number} dt
 */
function updateMarble(dt) {
  if (keys.left) marble.vx -= MARBLE_ACCEL * dt;
  if (keys.right) marble.vx += MARBLE_ACCEL * dt;
  if (keys.up && marble.onGround) {
    marble.vy = -420;
    marble.onGround = false;
  }

  marble.vy += GRAVITY * dt;
  marble.vx *= Math.pow(MARBLE_FRICTION, dt * 60);

  marble.x += marble.vx * dt;
  marble.y += marble.vy * dt;
  marble.onGround = false;

  // Calibrated bridge & outer ledge collision (prevents falling through gaps when aligned)
  const bridge = getBridgeBounds();
  const isCalibrated = bridge.widthPx > 2 && Math.abs(bridge.offsetMm) <= 1.0;
  const surfaces = isCalibrated
    ? [{ left: 390, right: 890, top: bridge.top, bottom: bridge.bottom }]
    : [
        { left: 390, right: 475, top: 520, bottom: 542 },
        { left: 805, right: 890, top: 520, bottom: 542 },
        ...(bridge.widthPx > 2
          ? [{ left: bridge.left, right: bridge.right, top: bridge.top, bottom: bridge.bottom }]
          : []),
      ];

  for (const s of surfaces) {
    if (
      marble.x + marble.radius > s.left &&
      marble.x - marble.radius < s.right &&
      marble.y + marble.radius > s.top &&
      marble.y - marble.radius < s.bottom
    ) {
      const overlapTop = marble.y + marble.radius - s.top;
      const overlapBottom = s.bottom - (marble.y - marble.radius);
      if (overlapTop < overlapBottom && marble.vy >= 0) {
        marble.y = s.top - marble.radius;
        if (Math.abs(marble.vy) > 45) {
          marble.vy = -marble.vy * MARBLE_BOUNCE;
        } else if (levelFailed) {
      const hoveringRestart =
        pos.x >= restartButton.x &&
        pos.x <= restartButton.x + restartButton.width &&
        pos.y >= restartButton.y &&
        pos.y <= restartButton.y + restartButton.height;
      pointer.isHoveringRestart = hoveringRestart;
      canvas.style.cursor = hoveringRestart ? "pointer" : "default";
    } else if (targetReached) {
      const hoveringNext =
        pos.x >= nextLevelButton.x &&
        pos.x <= nextLevelButton.x + nextLevelButton.width &&
        pos.y >= nextLevelButton.y &&
        pos.y <= nextLevelButton.y + nextLevelButton.height;
      pointer.isHoveringNext = hoveringNext;
      canvas.style.cursor = hoveringNext ? "pointer" : "default";
    } else {
          marble.vy = 0;
          marble.onGround = true;
        }
      } else if (marble.vy < 0) {
        marble.y = s.bottom + marble.radius;
        marble.vy = -marble.vy * MARBLE_BOUNCE;
      }
    }
  }

  // Kiln chamber walls & floor (archLeft=280, archRight=1000, archBottom=590)
  const archLeft = 280;
  const archRight = 1000;
  const archBottom = 590;
  const archTopY = 230;
  const archCenterX = LOGICAL_WIDTH / 2;
  const archRadius = (archRight - archLeft) / 2;

  if (marble.y + marble.radius > archBottom) {
    marble.y = archBottom - marble.radius;
    if (Math.abs(marble.vy) > 45) {
      marble.vy = -marble.vy * MARBLE_BOUNCE;
    } else if (levelFailed) {
      const hoveringRestart =
        pos.x >= restartButton.x &&
        pos.x <= restartButton.x + restartButton.width &&
        pos.y >= restartButton.y &&
        pos.y <= restartButton.y + restartButton.height;
      pointer.isHoveringRestart = hoveringRestart;
      canvas.style.cursor = hoveringRestart ? "pointer" : "default";
    } else if (targetReached) {
      const hoveringNext =
        pos.x >= nextLevelButton.x &&
        pos.x <= nextLevelButton.x + nextLevelButton.width &&
        pos.y >= nextLevelButton.y &&
        pos.y <= nextLevelButton.y + nextLevelButton.height;
      pointer.isHoveringNext = hoveringNext;
      canvas.style.cursor = hoveringNext ? "pointer" : "default";
    } else {
      marble.vy = 0;
      marble.onGround = true;
    }
  }

  if (marble.y >= archTopY) {
    if (marble.x - marble.radius < archLeft) {
      marble.x = archLeft + marble.radius;
      marble.vx = -marble.vx * MARBLE_BOUNCE;
    } else if (marble.x + marble.radius > archRight) {
      marble.x = archRight - marble.radius;
      marble.vx = -marble.vx * MARBLE_BOUNCE;
    }
  } else {
    const dx = marble.x - archCenterX;
    const dy = marble.y - archTopY;
    const dist = Math.hypot(dx, dy);
    const maxDist = archRadius - marble.radius;
    if (dist > maxDist && dist > 0) {
      const nx = dx / dist;
      const ny = dy / dist;
      marble.x = archCenterX + nx * maxDist;
      marble.y = archTopY + ny * maxDist;
      const dot = marble.vx * nx + marble.vy * ny;
      if (dot > 0) {
        marble.vx -= (1 + MARBLE_BOUNCE) * dot * nx;
        marble.vy -= (1 + MARBLE_BOUNCE) * dot * ny;
      }
    }
  }

  // Rolling rotation proportional to horizontal displacement
  marble.angle += (marble.vx * dt) / marble.radius;

  // Mechanical piston collision in Level 2+
  if (currentLevel >= 2) {
    const pLeft = piston.x - piston.width / 2;
    const pRight = piston.x + piston.width / 2;
    const pTop = piston.y;
    const pBottom = piston.y + piston.height;
    if (
      marble.x + marble.radius > pLeft &&
      marble.x - marble.radius < pRight &&
      marble.y + marble.radius > pTop &&
      marble.y - marble.radius < pBottom
    ) {
      marble.vx = (marble.x < piston.x ? -1 : 1) * 240;
      marble.vy = -140;
    }
  }

  // Check if marble reached the target pad on the far ledge
  if (
    !targetReached &&
    Math.abs(marble.x - 848) < 28 &&
    Math.abs(marble.y + marble.radius - 520) < 12
  ) {
    targetReached = true;
    playSound("victory");
  }

  // If marble falls onto the kiln floor, trigger failure
  if (marble.y + marble.radius >= 589 && !targetReached) {
    triggerFailure("The marble fell into the kiln!");
  }
}

function update(dt) {
  elapsedTime += dt;
  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt);
  }

  if (currentState === GAME_STATE.PLAYING) {
    if (levelFailed || targetReached) {
      return;
    }

    const bridgeBefore = getBridgeBounds();
    const calibratedNow = bridgeBefore.widthPx > 2 && Math.abs(bridgeBefore.offsetMm) <= 1.0;
    if (calibratedNow && !wasCalibrated) {
      playSound("calibrated");
    }
    wasCalibrated = calibratedNow;

    const thimbleSpeed = 10; // mm per second
    if (keys.thimbleLeftDec) {
      micrometer.left.value = Math.max(
        micrometer.left.min,
        micrometer.left.value - thimbleSpeed * dt
      );
    }
    if (keys.thimbleLeftInc) {
      micrometer.left.value = Math.min(
        micrometer.left.max,
        micrometer.left.value + thimbleSpeed * dt
      );
    }
    if (keys.thimbleRightDec) {
      micrometer.right.value = Math.max(
        micrometer.right.min,
        micrometer.right.value - thimbleSpeed * dt
      );
    }
    if (keys.thimbleRightInc) {
      micrometer.right.value = Math.min(
        micrometer.right.max,
        micrometer.right.value + thimbleSpeed * dt
      );
    }

    // Update Level 2+ mechanical piston, thermal crack timer, & moving cracks
    if (currentLevel >= 2) {
      fogOpacity = Math.min(0.88, fogOpacity + 0.035 * dt);
      piston.y = piston.baseY + Math.sin(elapsedTime * 2.2) * 125;
      const cfg = LEVELS[currentLevel];
      if (cfg && cfg.hasThermalCracks && !targetReached) {
        thermalTimer -= dt;
        if (thermalTimer <= 0) {
          triggerFailure("Kiln overheated before reaching the target!");
        }

        const bridge = getBridgeBounds();
        thermalCracks.forEach((crack) => {
          crack.progress += crack.speed * dt;
          const tipX = crack.startX + (crack.endX - crack.startX) * crack.progress;
          const tipY = crack.startY + (crack.endY - crack.startY) * crack.progress;

          const hitMarble = Math.hypot(tipX - marble.x, tipY - marble.y) < marble.radius + 10;
          const hitBridge =
            bridge.widthPx > 2 &&
            tipY >= bridge.top - 4 &&
            tipX >= bridge.left &&
            tipX <= bridge.right;

          if (hitMarble) {
            triggerFailure("A thermal crack struck the marble!");
          } else if (hitBridge) {
            triggerFailure("A thermal crack shattered the bridge!");
          } else if (crack.progress >= 1) {
            crack.progress = 0;
          }
        });
      }
    }

    embers.forEach((ember) => {
      ember.y -= ember.speed * dt;
      ember.x += Math.sin(elapsedTime * 2 + ember.phase) * 8 * dt;
      if (ember.y < 140) {
        ember.y = 520;
      }
    });
    updateMarble(dt);
  }
}

/**
 * Render the current frame.
 */
function render() {
  ctx.save();
  if (shakeTime > 0) {
    const mag = shakeTime * 22;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  drawBackground();

  if (currentState === GAME_STATE.TITLE) {
    drawTitleScreen();
  } else {
    drawPlayingScreen();
  }
  ctx.restore();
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
  const pos = getLogicalPointer(event.clientX, event.clientY);
  if (currentState === GAME_STATE.TITLE) {
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.isHoveringStart = isInsideStartButton(pos.x, pos.y);
    canvas.style.cursor = pointer.isHoveringStart ? "pointer" : "default";
  } else if (currentState === GAME_STATE.PLAYING) {
    if (micrometer.activeNode) {
      const node = micrometer[micrometer.activeNode];
      const deltaY = micrometer.dragStartY - pos.y;
      node.value = Math.max(
        node.min,
        Math.min(node.max, micrometer.dragStartValue + deltaY * 0.12)
      );
    } else if (levelFailed) {
      const hoveringRestart =
        pos.x >= restartButton.x &&
        pos.x <= restartButton.x + restartButton.width &&
        pos.y >= restartButton.y &&
        pos.y <= restartButton.y + restartButton.height;
      pointer.isHoveringRestart = hoveringRestart;
      canvas.style.cursor = hoveringRestart ? "pointer" : "default";
    } else if (targetReached) {
      const hoveringNext =
        pos.x >= nextLevelButton.x &&
        pos.x <= nextLevelButton.x + nextLevelButton.width &&
        pos.y >= nextLevelButton.y &&
        pos.y <= nextLevelButton.y + nextLevelButton.height;
      pointer.isHoveringNext = hoveringNext;
      canvas.style.cursor = hoveringNext ? "pointer" : "default";
    } else {
      let hoveringThimble = false;
      for (const side of ["left", "right"]) {
        const r = micrometer[side].thimbleRect;
        if (
          pos.x >= r.x &&
          pos.x <= r.x + r.w &&
          pos.y >= r.y &&
          pos.y <= r.y + r.h
        ) {
          hoveringThimble = true;
          break;
        }
      }
      canvas.style.cursor = hoveringThimble ? "ns-resize" : "default";
    }
  }
});

canvas.addEventListener("pointerdown", (event) => {
  const pos = getLogicalPointer(event.clientX, event.clientY);
  if (currentState === GAME_STATE.TITLE) {
    if (isInsideStartButton(pos.x, pos.y)) {
      startGame();
    }
  } else if (currentState === GAME_STATE.PLAYING) {
    if (levelFailed) {
      if (
        pos.x >= restartButton.x &&
        pos.x <= restartButton.x + restartButton.width &&
        pos.y >= restartButton.y &&
        pos.y <= restartButton.y + restartButton.height
      ) {
        restartLevel(false);
      }
      return;
    }

    if (targetReached) {
      if (
        pos.x >= nextLevelButton.x &&
        pos.x <= nextLevelButton.x + nextLevelButton.width &&
        pos.y >= nextLevelButton.y &&
        pos.y <= nextLevelButton.y + nextLevelButton.height
      ) {
        nextLevel();
      }
      return;
    }

    for (const side of ["left", "right"]) {
      const r = micrometer[side].thimbleRect;
      if (
        pos.x >= r.x &&
        pos.x <= r.x + r.w &&
        pos.y >= r.y &&
        pos.y <= r.y + r.h
      ) {
        micrometer.activeNode = side;
        micrometer.dragStartY = pos.y;
        micrometer.dragStartValue = micrometer[side].value;
        canvas.style.cursor = "ns-resize";
        return;
      }
    }

    const dx = pos.x - marble.x;
    const dy = pos.y - marble.y;
    const dist = Math.hypot(dx, dy) || 1;
    marble.vx += (dx / dist) * 320;
    marble.vy += (dy / dist) * 320 - 120;
  }
});

window.addEventListener("pointerup", () => {
  if (micrometer.activeNode) {
    micrometer.activeNode = null;
    canvas.style.cursor = "default";
  }
});

canvas.addEventListener(
  "wheel",
  (event) => {
    if (currentState !== GAME_STATE.PLAYING) return;
    const pos = getLogicalPointer(event.clientX, event.clientY);
    for (const side of ["left", "right"]) {
      const r = micrometer[side].thimbleRect;
      if (
        pos.x >= r.x &&
        pos.x <= r.x + r.w &&
        pos.y >= r.y &&
        pos.y <= r.y + r.h
      ) {
        event.preventDefault();
        const node = micrometer[side];
        node.value = Math.max(
          node.min,
          Math.min(node.max, node.value - Math.sign(event.deltaY) * 0.25)
        );
        return;
      }
    }
  },
  { passive: false }
);

window.addEventListener("keydown", (event) => {
  if (
    currentState === GAME_STATE.TITLE &&
    (event.key === "Enter" || event.key === " ")
  ) {
    event.preventDefault();
    startGame();
    return;
  }

  if (currentState === GAME_STATE.PLAYING) {
    if (event.key === "r" || event.key === "R") {
      restartLevel(false);
      return;
    }
    if (levelFailed && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      restartLevel(false);
      return;
    }
    if (targetReached && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      nextLevel();
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
      keys.left = true;
    } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
      keys.right = true;
    } else if (
      event.key === "ArrowUp" ||
      event.key === "w" ||
      event.key === "W" ||
      event.key === " "
    ) {
      event.preventDefault();
      keys.up = true;
    } else if (event.key === "q" || event.key === "Q") {
      keys.thimbleLeftDec = true;
    } else if (event.key === "e" || event.key === "E") {
      keys.thimbleLeftInc = true;
    } else if (event.key === "j" || event.key === "J") {
      keys.thimbleRightDec = true;
    } else if (event.key === "l" || event.key === "L") {
      keys.thimbleRightInc = true;
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    keys.left = false;
  } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    keys.right = false;
  } else if (
    event.key === "ArrowUp" ||
    event.key === "w" ||
    event.key === "W" ||
    event.key === " "
  ) {
    keys.up = false;
  } else if (event.key === "q" || event.key === "Q") {
    keys.thimbleLeftDec = false;
  } else if (event.key === "e" || event.key === "E") {
    keys.thimbleLeftInc = false;
  } else if (event.key === "j" || event.key === "J") {
    keys.thimbleRightDec = false;
  } else if (event.key === "l" || event.key === "L") {
    keys.thimbleRightInc = false;
  }
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
