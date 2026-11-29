# Telegram Mini App — Only Supported Test and Operating Interface

## Canonical interface

- Bot: **@Nghasdfbot**
- Main Market Mini App route: **/signal**
- Hosting service: **ai-signal-radar-main-market**
- Use the Mini App inside the Telegram app only. Routine testing and operation must not open a separate browser session.

## Mandatory rules

1. Open Main Market from the Mini App menu in **@Nghasdfbot**.
2. Perform UI, live feed, signal, countdown, sound, vibration, Start/Stop, and user-flow tests inside Telegram.
3. Do not generate, send, or display separate browser-launch links in the product, handoff, or user instructions.
4. Do not use the retired Broker Vision Mini App route as a Main Market interface.
5. If the Main Market page is opened outside Telegram, show the Telegram-only instruction instead of loading the trading interface.
6. Keep Main Market data sources, backend, and analyzer separate from the Broker Vision project.
7. Manual trading only. Never execute broker orders automatically.

## Telegram Web App integration

- Load the official Telegram Web App SDK.
- Call `Telegram.WebApp.ready()` and `Telegram.WebApp.expand()` inside Telegram.
- The Telegram bot's Menu Button must be configured to launch the Main Market `/signal` route.
- The repository cannot change Telegram's bot-side Menu Button setting; that remains a BotFather / Telegram Bot API configuration.

This document is the operating handoff for all future Main Market work. Continue testing through the Telegram Mini App only.
