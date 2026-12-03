<p align="center">
  <img src="snake-rush-logo.svg" alt="Snake Rush Ultimate" width="600">
</p>

# 🐍 Snake Rush Ultimate

A modern arcade Snake game built with C, WebAssembly,
HTML, CSS, JavaScript and Supabase.

## Features

- Online Top 10 leaderboard
- Unlockable snake skins
- Daily challenges
- Boss levels
- Real-time multiplayer score competition
- Coins and rewards
- Sound effects and generated background tones
- 60-second time attack
- Shield power-up
- Achievement badges
- Keyboard and mobile controls

## Technologies

- C
- Emscripten
- WebAssembly
- HTML5
- CSS3
- JavaScript
- Supabase

## Installation

1. Install Emscripten.
2. Create a Supabase project.
3. Run supabase.sql in the Supabase SQL Editor.
4. Add your Supabase URL and public anon key to config.js.
5. Compile the C engine:

   make

6. Optional: if you skip step 5, the game runs on the built-in JavaScript engine (engine.js). If you compile, keep snake.js and snake.wasm in the project root and the game uses WebAssembly automatically.

## Run locally

Use:

python -m http.server 8000

Visit:

http://localhost:8000

## GitHub Pages

Upload all source files and generated WebAssembly files.

Go to:

Settings > Pages > Deploy from a branch

Select:

Branch: main
Folder: / (root)

Save and wait for deployment.

## Important

The leaderboard and multiplayer need Supabase.
The online score submission in this demo is not cheat-proof.
Daily progress, coins, skins and achievements are
stored locally in the browser.

## License

MIT License
