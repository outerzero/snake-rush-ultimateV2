import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

// ---------- Engine: WebAssembly first, JavaScript fallback ----------
async function loadEngine() {
  try {
    const mod = await import("./snake.js");
    const engine = await mod.default();
    console.info("Snake engine: WebAssembly");
    return engine;
  } catch (e) {
    console.warn("snake.js / snake.wasm not found, using JS engine.", e);
    const mod = await import("./engine.js");
    return mod.default();
  }
}

// ---------- Supabase (optional, never blocks the game) ----------
async function loadDb() {
  if (!SUPABASE_URL.startsWith("https://") ||
      SUPABASE_URL.includes("YOUR_") ||
      SUPABASE_ANON_KEY.includes("YOUR_")) return null;
  try {
    const { createClient } = await import(
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (e) {
    console.warn("Supabase failed to load:", e);
    return null;
  }
}

const M = await loadEngine();
const db = await loadDb();

const $ = id => document.getElementById(id);
const canvas = $("board");
const ctx = canvas.getContext("2d");
const CELL = 20;

const G = {
  init: M._game_init, tick: M._game_tick, dir: M._game_direction,
  score: M._game_score, level: M._game_level, alive: M._game_alive,
  len: M._game_length, sx: M._game_snake_x, sy: M._game_snake_y,
  fx: M._game_food_x, fy: M._game_food_y, count: M._game_obstacle_count,
  ox: M._game_obstacle_x, oy: M._game_obstacle_y,
  shield: M._game_shield, shieldActive: M._game_shield_active
};

let running = false, paused = false, last = 0, acc = 0;
let coins = Number(localStorage.coins || 0);
let best = Number(localStorage.best || 0);
let timeLeft = 60, audio = null, musicOn = true, musicTimer = null;
let channel = null, subscribed = false, lastSend = 0;
let opponent = null, queue = [];
let skin = localStorage.skin || "green";
const effects = {
  green: "#35ed91", blue: "#45a9ff", purple: "#c084fc", gold: "#ffcf4a"
};
if (!effects[skin]) skin = "green";

$("coins").textContent = coins;
$("skin").value = skin;

function save() {
  localStorage.coins = coins;
  localStorage.best = best;
  localStorage.skin = skin;
  $("coins").textContent = coins;
}

// ---------- Sound ----------
function sound(freq = 500, duration = .12) {
  if (!musicOn) return;
  try {
    audio = audio || new AudioContext();
    if (audio.state === "suspended") audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.value = .05;
    osc.connect(gain); gain.connect(audio.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
    osc.stop(audio.currentTime + duration);
  } catch (e) {}
}

function music() {
  clearTimeout(musicTimer);
  if (!musicOn || !running) return;
  sound(220, .3);
  musicTimer = setTimeout(music, 450);
}

// ---------- Drawing ----------
function draw() {
  ctx.clearRect(0, 0, 400, 400);
  ctx.strokeStyle = "#17263a";
  for (let i = 0; i <= 400; i += CELL) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 400); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(400, i); ctx.stroke();
  }

  ctx.fillStyle = "#a855f7";
  for (let i = 0; i < G.count(); i++)
    ctx.fillRect(G.ox(i) * 20 + 2, G.oy(i) * 20 + 2, 16, 16);

  ctx.fillStyle = "#ff526c";
  ctx.shadowColor = "#ff526c"; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(G.fx() * 20 + 10, G.fy() * 20 + 10, 7, 0, Math.PI * 2);
  ctx.fill(); ctx.shadowBlur = 0;

  const shielded = G.shieldActive() === 1;
  for (let i = 0; i < G.len(); i++) {
    ctx.fillStyle = i === 0 ? "#ffffff" : effects[skin];
    ctx.shadowColor = shielded ? "#45a9ff" : effects[skin];
    ctx.shadowBlur = shielded ? 16 : 8;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(G.sx(i) * 20 + 1, G.sy(i) * 20 + 1, 18, 18, 5);
    else ctx.rect(G.sx(i) * 20 + 1, G.sy(i) * 20 + 1, 18, 18);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  if (opponent) {
    ctx.fillStyle = "#ffcf4a";
    ctx.fillRect(opponent.x * 20 + 3, opponent.y * 20 + 3, 14, 14);
  }
}

function stats() {
  const score = G.score();
  $("score").textContent = score;
  $("level").textContent = G.level();
  if (score > best) { best = score; save(); }
}

// ---------- Achievements / daily ----------
function achievements() {
  const unlocked = JSON.parse(localStorage.achievements || "[]");
  const possible = [
    ["first", "First Bite", G.score() >= 10],
    ["hundred", "Century Club", G.score() >= 100],
    ["five", "Level Five", G.level() >= 5],
    ["collector", "Coin Collector", coins >= 100],
    ["survivor", "Survivor", G.score() >= 300]
  ];
  for (const [id, , ok] of possible) {
    if (ok && !unlocked.includes(id)) {
      unlocked.push(id); coins += 25; sound(900);
    }
  }
  localStorage.achievements = JSON.stringify(unlocked);
  $("achievements").innerHTML = possible.map(a =>
    `<li>${unlocked.includes(a[0]) ? "🏅" : "🔒"} ${a[1]}</li>`).join("");
  save();
}

function daily() {
  const key = "daily-" + new Date().toISOString().slice(0, 10);
  const show = n => {
    $("dailyProgress").textContent = `Progress: ${Math.min(n, 10)}/10`;
    if (n >= 10) $("daily").textContent = "🎉 Challenge completed!";
  };
  show(Number(localStorage[key] || 0));
  return {
    add() {
      const next = Number(localStorage[key] || 0) + 1;
      localStorage[key] = next;
      show(next);
      if (next === 10) { coins += 100; save(); sound(1000); }
    }
  };
}
const dailyChallenge = daily();

// ---------- Leaderboard ----------
function escapeHTML(v) {
  return String(v).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

async function submitScore() {
  if (!db || G.score() <= 0) return;
  const name = $("playerName").value.trim().slice(0, 16) || "Player";
  const { error } = await db.from("scores").insert({
    player_name: name, score: G.score()
  });
  if (error) console.error("Leaderboard:", error.message);
  loadLeaderboard();
}

async function loadLeaderboard() {
  if (!db) {
    $("leaderboard").innerHTML = "<li>Online leaderboard needs Supabase setup.</li>";
    return;
  }
  const { data, error } = await db.from("scores")
    .select("player_name,score").order("score", { ascending: false }).limit(10);
  if (error) {
    $("leaderboard").innerHTML = "<li>Could not load scores.</li>";
    return;
  }
  $("leaderboard").innerHTML = data.map(r =>
    `<li>${escapeHTML(r.player_name)} — ${r.score}</li>`).join("")
    || "<li>No scores yet!</li>";
}

// ---------- Modal ----------
function showModal(title, text, button) {
  $("modalTitle").textContent = title;
  $("modalText").textContent = text;
  $("modalButton").textContent = button;
  $("modal").classList.remove("hidden");
}
function hideModal() { $("modal").classList.add("hidden"); }

// ---------- Game flow ----------
function start() {
  G.init();
  G.shield(0);
  running = true; paused = false; acc = 0; last = 0;
  timeLeft = 60; queue = []; opponent = null;
  $("start").textContent = "↻ RESTART";
  $("pause").textContent = "⏸ PAUSE";
  $("status").textContent = "Good luck!";
  $("time").textContent = $("mode").value === "time" ? "60" : "∞";
  hideModal();
  draw(); stats(); sound(600); music();
}

function endGame() {
  running = false;
  clearTimeout(musicTimer);
  const s = G.score();
  $("status").textContent = "GAME OVER! Score: " + s;
  $("start").textContent = "▶ PLAY AGAIN";
  sound(140, .4);
  submitScore();
  showModal("GAME OVER", `Score: ${s}  •  Best: ${best}`, "PLAY AGAIN");
}

$("modalButton").addEventListener("click", start);
$("start").addEventListener("click", start);

$("pause").addEventListener("click", () => {
  if (!running && !paused) return;
  paused = !paused; running = !paused;
  $("pause").textContent = paused ? "▶ RESUME" : "⏸ PAUSE";
  $("status").textContent = paused ? "PAUSED" : "Game running";
  if (!paused) { last = 0; music(); }
});

$("music").addEventListener("click", () => {
  musicOn = !musicOn;
  $("music").textContent = musicOn ? "🔊 SOUND" : "🔇 MUTED";
  if (musicOn && running) music(); else clearTimeout(musicTimer);
});

$("mode").addEventListener("change", () => {
  if (!running) $("time").textContent = $("mode").value === "time" ? "60" : "∞";
});

$("skin").addEventListener("change", () => {
  const selected = $("skin").value;
  const costs = { green: 0, blue: 50, purple: 100, gold: 200 };
  const owned = JSON.parse(localStorage.ownedSkins || '["green"]');
  if (selected === skin) return;
  if (owned.includes(selected)) { skin = selected; save(); draw(); return; }
  if (coins >= costs[selected]) {
    coins -= costs[selected];
    owned.push(selected);
    localStorage.ownedSkins = JSON.stringify(owned);
    skin = selected; save(); sound(700); draw();
    $("status").textContent = "Skin unlocked!";
  } else {
    $("skin").value = skin;
    $("status").textContent = "Not enough coins!";
  }
});

$("shield").addEventListener("click", () => {
  if (!running || G.shieldActive()) return;
  if (coins < 30) { $("status").textContent = "Need 30 coins for shield!"; return; }
  coins -= 30; G.shield(1); save(); sound(800);
  $("status").textContent = "🛡️ Shield activated!";
});

// ---------- Controls ----------
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
function direction(d) {
  if (!DIRS[d] || !running) return;
  if (queue.length < 2) queue.push(DIRS[d]);   // applied one per tick
}

document.addEventListener("keydown", e => {
  const map = {
    arrowup: "up", w: "up", arrowdown: "down", s: "down",
    arrowleft: "left", a: "left", arrowright: "right", d: "right"
  };
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "select") return;   // allow typing names
  const dir = map[e.key.toLowerCase()];
  if (dir) { e.preventDefault(); direction(dir); }
  if (e.code === "Space") { e.preventDefault(); $("pause").click(); }
});

document.querySelectorAll("[data-dir]").forEach(b =>
  b.addEventListener("click", () => direction(b.dataset.dir)));

let touch = null;
canvas.addEventListener("touchstart", e => {
  touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
canvas.addEventListener("touchend", e => {
  if (!touch) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 20)
    direction(Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  touch = null;
}, { passive: true });

// ---------- Multiplayer ----------
async function joinRoom() {
  if (!db) { $("opponent").textContent = "Configure Supabase first."; return; }
  if (channel) { await db.removeChannel(channel); channel = null; subscribed = false; }

  const room = $("room").value.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20);
  if (!room) { $("opponent").textContent = "Enter a room code."; return; }

  const player = $("playerName").value.trim().slice(0, 16) || "Player";
  channel = db.channel("snake-room-" + room);
  channel.on("broadcast", { event: "state" }, ({ payload }) => {
    if (payload.player !== player) {
      opponent = payload;
      $("opponent").textContent = `${payload.player}: ${payload.score} points`;
    }
  }).subscribe(status => {
    subscribed = status === "SUBSCRIBED";
    $("opponent").textContent = subscribed ? "Connected to room " + room : status;
  });
}
$("join").addEventListener("click", joinRoom);

function broadcast(now) {
  if (!channel || !subscribed || now - lastSend < 150) return;
  lastSend = now;
  channel.send({
    type: "broadcast", event: "state",
    payload: {
      player: $("playerName").value.trim().slice(0, 16) || "Player",
      x: G.sx(0), y: G.sy(0), score: G.score()
    }
  });
}

// ---------- Main loop ----------
function loop(now) {
  requestAnimationFrame(loop);
  if (!running) return;
  if (!last) last = now;
  const dt = Math.min(now - last, 100);
  last = now;

  const mode = $("mode").value;
  if (mode === "time") {
    timeLeft -= dt / 1000;
    $("time").textContent = Math.max(0, Math.ceil(timeLeft));
    if (timeLeft <= 0) { endGame(); return; }
  }

  const base = { easy: 180, normal: 125, hard: 85 };
  const difficulty = base[localStorage.difficulty || "normal"] || 125;
  const interval = Math.max(48, difficulty - (G.level() - 1) * 7);

  acc += dt;
  while (acc >= interval && running) {
    acc -= interval;
    if (queue.length) G.dir(...queue.shift());

    const oldScore = G.score();
    G.tick();

    const gained = G.score() - oldScore;
    if (gained > 0) {
      coins += Math.max(1, Math.round(gained / 10));
      dailyChallenge.add();
      save(); achievements();
      sound(650);
      if (mode === "time") timeLeft = Math.min(60, timeLeft + 1);
    }
    if (!G.alive()) { endGame(); break; }
  }
  broadcast(now);
  draw(); stats();
}

G.init();
draw();
loadLeaderboard();
achievements();
showModal("SNAKE RUSH", "Ready for the challenge?", "PLAY GAME");
requestAnimationFrame(loop);
