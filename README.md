# AI UNIVERSAL SIGNAL RADAR — MAIN MARKET

## Official operating interface

- **Use the Telegram Mini App in bot `@Nghasdfbot` only.**
- Telegram Mini App route: `/signal` on the Main Market Render service.
- The Mini App is restricted to Telegram's in-app Web App environment. If opened outside Telegram, it displays an instruction to launch it from the bot.
- Do not use a separate browser session, browser-launch links, or the retired Broker Vision Mini App URL for Main Market testing or operation.
- All routine UI, signal, countdown, sound/vibration, and user-flow testing must be performed inside Telegram.

## Market system

- EUR/USD, Non-OTC, M1.
- Twelve Data REST history and live-price WebSocket.
- CALL / PUT / STANDBY; manual decision support only.
- No automatic broker order execution and no signal messages sent to Telegram chat.
- The app calls Telegram Web App `ready()` and `expand()` when opened in the Telegram client.

## Backend

- Branch: `main-market`
- Render service: `ai-signal-radar-main-market`
- Build: `cd main-market && npm install`
- Start: `cd main-market && npm start`
- Keep provider credentials server-side as Render environment secrets. Never commit secrets or place them in client bundles.

## Bot launch configuration

- Bot: `@Nghasdfbot`
- Configure the bot's Telegram Menu Button to open the Main Market `/signal` Mini App.
- The Telegram-side menu-button setting is managed by the bot owner through BotFather or the Telegram Bot API; a GitHub commit cannot change that setting.

The decision logic is a rule-based signal engine, not a proven profitable strategy. Validate signal behavior in demo/paper use before relying on it.
