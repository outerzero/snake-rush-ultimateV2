// JavaScript port of snake.c. main.js uses this automatically
// when snake.js / snake.wasm are not available, so the game
// still runs on GitHub Pages without compiling.
export default function createJsEngine() {
  const N = 20, MAX = 400, MAX_OBS = 50;
  let snake = [], obs = [], food = { x: 0, y: 0 };
  let len = 0, score = 0, level = 1;
  let dx = 1, dy = 0, alive = 1, shield = 0, boss = 0, bossTick = 0;

  const eq = (a, b) => a.x === b.x && a.y === b.y;
  const occupied = p =>
    snake.slice(0, len).some(s => eq(s, p)) || obs.some(o => eq(o, p));
  const randomPoint = () => {
    let p;
    do { p = { x: (Math.random() * N) | 0, y: (Math.random() * N) | 0 }; }
    while (occupied(p));
    return p;
  };

  const api = {
    _game_init() {
      len = 3; score = 0; level = 1; obs = []; alive = 1;
      shield = 0; boss = 0; bossTick = 0; dx = 1; dy = 0;
      snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
      food = randomPoint();
    },
    _game_direction(x, y) {
      if (!alive || (x === -dx && y === -dy)) return;
      if ((x === 0 && Math.abs(y) === 1) || (y === 0 && Math.abs(x) === 1)) {
        dx = x; dy = y;
      }
    },
    _game_shield(v) { shield = v ? 1 : 0; },
    _game_tick() {
      if (!alive) return;
      bossTick++;
      const head = { x: snake[0].x + dx, y: snake[0].y + dy };

      if (head.x < 0 || head.x >= N || head.y < 0 || head.y >= N) {
        if (!shield) { alive = 0; return; }
        shield = 0;                       // shield: wrap to the other side
        head.x = (head.x + N) % N;
        head.y = (head.y + N) % N;
      }

      const eating = eq(head, food);
      const bodyEnd = eating ? len : len - 1;
      let hit = false;
      for (let i = 0; i < bodyEnd; i++) if (eq(head, snake[i])) hit = true;
      for (const o of obs) if (eq(head, o)) hit = true;
      if (hit) {
        if (shield) shield = 0;
        else { alive = 0; return; }
      }

      if (eating && len < MAX) len++;
      for (let i = len - 1; i > 0; i--) snake[i] = { ...snake[i - 1] };
      snake[0] = head;

      if (eating) {
        score += 10;
        food = randomPoint();
        const nl = Math.floor(score / 50) + 1;
        if (nl > level) {
          level = nl;
          if (level % 3 === 0) boss = 1;
          if (obs.length < MAX_OBS) obs.push(randomPoint());
        }
      }

      if (boss && bossTick % 5 === 0 && obs.length > 0) {
        const o = obs[obs.length - 1];
        const next = { x: (o.x + 1) % N, y: o.y };
        if (!eq(next, food)) o.x = next.x;
      }
    },
    _game_score: () => score,
    _game_level: () => level,
    _game_alive: () => alive,
    _game_length: () => len,
    _game_shield_active: () => shield,
    _game_boss_active: () => boss,
    _game_snake_x: i => (i >= 0 && i < len ? snake[i].x : -1),
    _game_snake_y: i => (i >= 0 && i < len ? snake[i].y : -1),
    _game_food_x: () => food.x,
    _game_food_y: () => food.y,
    _game_obstacle_count: () => obs.length,
    _game_obstacle_x: i => (i >= 0 && i < obs.length ? obs[i].x : -1),
    _game_obstacle_y: i => (i >= 0 && i < obs.length ? obs[i].y : -1)
  };
  return Promise.resolve(api);
}
