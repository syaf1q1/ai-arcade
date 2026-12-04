AI Arcade - Player build
=======================

Three AI games in your browser: Midnight Mansion (mystery), Fridge Wars (kitchen) and Quiz Showdown.
Everything runs on your own computer; nothing else needs installing.

Start
  Windows: Start menu -> AI Arcade.      Linux: run the AI-Arcade-*.AppImage (chmod +x first).

First start
  A settings window asks for an API key for an AI model service (OpenAI or Google Gemini).
  Press "Test key", pick a model, press Save. Games use your key, so model costs are billed to your account.
  Optional: a Gmail address + Google app password, so "Forgot password" can email reset links.

Then the arcade opens in your browser at http://localhost:3100. Create an account and play.
Closing the small AI Arcade window stops the games.

Your files (kept when you update or uninstall)
  Windows: %LOCALAPPDATA%\AI Arcade        Linux: ~/.local/share/ai-arcade
  settings.json  your key and settings (only you can read it on Linux; keep it private)
  games\         accounts, saved games, leaderboards
  logs\          one log per part, useful if something does not start

Trouble
  "Ports already in use": another copy of AI Arcade (or the developer build) is running. Close it.
  "The key was refused": copy the key again from your provider's site; check billing is set up.
  To start again from scratch, quit and delete the folder above.
