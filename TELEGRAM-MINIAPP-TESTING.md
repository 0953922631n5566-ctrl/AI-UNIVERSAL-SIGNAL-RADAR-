# Telegram Mini App — Canonical Testing Target

## Canonical Main Market testing interface

- **Use this URL for all future Main Market testing in Telegram:**
  https://ai-signal-radar-main-market.onrender.com/signal
- Project: Main Market / Signal Radar.
- Platform: Telegram Mini App, opened inside the Telegram app.
- Testing rule: perform normal UI, signal, countdown, alert, and user-flow tests through this Telegram Mini App only. Do not switch to a separate browser-based test session unless a browser request is specifically needed for a technical diagnosis.
- Keep this URL as the default testing destination in future handoffs and task execution.

## Telegram bot launch target

- **Bot:** @Nghasdfbot
- **Main Market Mini App URL to configure as the bot's menu button:** https://ai-signal-radar-main-market.onrender.com/signal
- The Mini App page loads the official Telegram Web App SDK and calls `ready()` and `expand()` when opened inside Telegram.
- The bot's menu-button URL must still be configured in Telegram (BotFather or Telegram Bot API); a repository commit alone cannot change the bot's Telegram-side settings.

## Project separation

- This is the Main Market Signal Radar Mini App, not the separate Broker Vision AI Mini App.
- Broker Vision AI has its own service and route:
  https://universal-broker-vision-api.onrender.com/miniapp
- Do not substitute the Broker Vision AI URL for Main Market Telegram testing.
- Do not merge the two projects' data sources, backend services, APK workflows, or testing assumptions.

## Operating note

Before each future Main Market task, open this document and use the canonical Telegram Mini App URL above as the user's primary test interface. Keep manual trading only; never execute broker orders automatically.
