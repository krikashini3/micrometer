const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

let lastTime = 0;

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
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  // Game logic goes here
  void dt;
}

/**
 * Render the current frame.
 */
function render() {
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 32px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("HTML5 Canvas Ready", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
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

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
