# PROJECT HANDOFF — AI UNIVERSAL SIGNAL RADAR

## Project separation
- Existing Android/OCR system remains unchanged on main.
- New MAIN MARKET Telegram Mini App is isolated on branch main-market.
- Repository: 0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-.

## PM operating standard
Inspect GitHub permissions and read this file before each task. Implement directly where possible, adapt when blocked, preserve existing functionality, run tests/build/deploy checks, update this handoff and commit every material change. Report implemented/tested/built/deployed/live-verified/device-tested/production-validated separately. Never claim 100% reliability or Production-Ready without evidence. This is durable project guidance, not a system prompt that can force unrelated sessions.

## Requirements
- Twelve Data only; six selectable Non-OTC pairs: AUD/USD, EUR/USD, EUR/GBP, GBP/JPY, EUR/JPY, GBP/USD.
- Scan exactly one selected pair at a time; EUR/USD is the default. Switching pairs clears the prior pair's active signal context and loads/reuses the newly selected pair's history.
- 1-minute candles (1M); never scan all six concurrently.
- Situation-aware market perception and regime selection: TRENDING, RANGING, HIGH_VOLATILITY, REVERSAL, UNCLEAR.
- Adaptive evidence includes EMA, RSI, MACD, price action, support/resistance, volatility and momentum.
- Outputs CALL / PUT / STANDBY with auditable reasons. No fake confidence scores.
- Stale, missing, conflicting or unconfirmed data => STANDBY.
- Mini App displays results directly; never send signal messages to Telegram chat.
- Pre-close alerts at 10s and 3s; 3-second entry preparation; CALL/PUT sound and vibration; signal hold 40s; per-candle dedupe; no STANDBY alert.
- Start/STOP monitoring in Mini App. Manual trading only; never place broker orders.
- No OCR, OTC or Android screen capture in this branch.
- Secrets must stay server-side and never enter GitHub or client bundles.

## Implemented in initial main-market branch commit
- Node 20 / Express / WebSocket app under main-market/.
- Twelve Data REST time-series client plus Twelve Data live-price WebSocket attempt.
- Tick-based 1-minute OHLC aggregation and REST resync.
- Transparent adaptive heuristic engine: EMA 9/21/50, RSI14, MACD, ATR ratio, range and support/resistance.
- Market regime classification and conservative STANDBY-first decisions.
- 40-second signal hold, direction flip guard and per-candle dedupe.
- Mini App UI with start/stop, state, evidence, countdown, sound and vibration toggles.
- Unit tests and Node test script.
- REST resync defaults to 120s (about 720 requests/day while active), staying below the published Basic 800/day quota with limited headroom.

## Known limitations / external checks
- Twelve Data WebSocket access depends on plan/account entitlement; verify actual subscribe response. If unavailable, REST fallback operates at 120s and cannot provide reliable 10s/3s live timing. UI should remain STANDBY when the tick feed is stale.
- Twelve Data Basic currently lists 8 API credits/minute and 800/day; the time-series endpoint costs 1 credit per symbol. Confirm the user's account's actual limits.
- The rule engine is not a trained ML model and has no demonstrated predictive edge.
- No historical backtest, paper-trading, latency, false-positive, or out-of-sample validation yet.
- No Telegram bot token supplied. BotFather can set Menu Button URL manually; server-side initData validation remains a security enhancement to add once a bot token is provided.
- No live Render deployment, public endpoint check, or Telegram device test is confirmed until verified after deployment.
- Do not call this Production-Ready before security, operational, end-to-end, and market-validation gates pass.

## Deployment plan
Render Free Web Service, Singapore, branch main-market; build: cd main-market && npm install; start: cd main-market && npm start. Configure TWELVE_DATA_API_KEY only as a Render environment secret. Never commit it.

## Latest task status
- GitHub repo and admin/push permissions verified.
- Read current main-branch handoff before editing.
- Created isolated branch main-market; main and its existing Render Static Site were not modified.
- Initial app source and tests committed to branch; see latest commit link in task report.
- Next: create Render Free web service for branch, set API key as server-side secret, deploy, test /health, Twelve Data REST and WebSocket, then verify Mini App.

## 2026-11-01 — Implementation and deployment checkpoint

- Initial branch source commit: 4e03c0bafc683e824cf9544e1e5cc3a3a4a01da8.
- Freshness guard commit: 40e71d4647c9e3ce4ca1c6f285f46bab63f6f095; directional output now requires a live streaming tick no older than 25 seconds.
- Signal invalidation commit: c7846b018790336d891dc34c174d6462a3f958b7; missing metrics/freshness clears any held signal rather than retaining CALL/PUT.
- Render Free Web Service created: service ID srv-dbjls149v7es73ag0k4g, Singapore, branch main-market, URL https://ai-signal-radar-main-market.onrender.com.
- TWELVE_DATA_API_KEY was provisioned as a Render environment secret only. It is not in the repository, frontend, or APK. The user should rotate the key because it was pasted into a chat message; update the Render secret after rotation.
- First deploy of initial source commit reached Render status live. Deploys for the two subsequent safety fixes were queued/in progress at this checkpoint. Health endpoint and actual market data not yet verified.
- Build log for first deploy: Node 20.20.2 installed; npm install completed; 70 packages added; 0 vulnerabilities reported; Render reported Build successful. This is dependency installation, not proof of runtime correctness.
- GitHub commit status endpoint returned no checks at this checkpoint; CI test result is not yet verified.
- No Telegram bot token is configured. BotFather can point the Menu Button at the deployed URL, but server-side initData verification and hardened per-user controls remain pending.
- Not Production-Ready: live WebSocket entitlement, REST auth, 10s/3s alert timing, Telegram Android behavior, and chronological market validation remain to be tested.

## Final implementation checkpoint — 2026-11-01

### Latest source commits
- 40e71d4647c9e3ce4ca1c6f285f46bab63f6f095 — require fresh streaming ticks for directional analysis.
- c7846b018790336d891dc34c174d6462a3f958b7 — clear held signals when freshness/evidence is missing.
- ff2d3263eac8a8f7780359f6284b9e64b0c436e5 — run unit tests during install.
- 08079e4bad3e0aa30daf76ea2b9118c25a562bf7 — reset candle context across missing minute gaps.
- 27a20e05cc73925ecbff590d4c92076abc917bc9 and 37d2c2afebcaa504e935aae53d22b620ef41d329 — reset alert deduplication and suppress STANDBY sounds.
- 95b47aa74c4351298ff38bd8ff1e27fa71c3bf4a — add JS syntax checks to install/build.
- 3a20e24224fb162f37e60c4a831776b3b8c7ed10 — add price-action body and 5-bar momentum evidence.
- 354791c7a8a6687e30c39677d4377a435b7359ef — report actual WebSocket readiness and detect stale ticks.
- 18307988a8b2726f76dc97cc59f8cd34b221b162 — reconnect on absent usable stream ticks.
- acee90d32c7c2394c9c278a8d3daf2e41ff1b851 — prevent stop/reconnect socket races.

### Verified deployment evidence
- Render service: srv-dbjls149v7es73ag0k4g; Free plan; Singapore; branch main-market.
- Public URL: https://ai-signal-radar-main-market.onrender.com
- Latest source deployment: dep-dbjltg2qphnc73e4ohdg, commit acee90d32c7c2394c9c278a8d3daf2e41ff1b851.
- Render build log confirms Node 20.20.2, npm install, test command, 5 tests passed / 0 failed, JavaScript node --check chain completed without syntax errors, Build successful, and app process started with “MAIN MARKET Radar listening on 10000”.
- Render deployment API still reported update_in_progress at the last poll despite successful build and application startup logs; re-check deploy status and service events.
- External HTTP health/UI check could not be performed from this assistant environment (web/container network could not resolve/access the Render URL). Do not claim /health or browser UI independently verified.
- The service was created with TWELVE_DATA_API_KEY as a Render environment secret. The secret value is not recorded here or in GitHub. Since the user pasted the key into chat, advise rotating it and updating the Render secret directly in Dashboard after rotation.
- The Mini App does not send Telegram chat messages. BotFather can set the menu URL, but BOT_TOKEN/initData verification has not been configured.
- The Twelve Data live WebSocket subscription has not yet been exercised by a real Mini App client. User must open the URL and press Start; then inspect Render logs and state for a successful EUR/USD price stream. If account plan denies WebSocket, app deliberately remains STANDBY; 120-second REST sync is not fast enough to promise 10s/3s live alerts.
- Not Production-Ready: no end-to-end Telegram Android test, no confirmed WebSocket subscription, no external health/UI check, no security initData validation, no paper-trading/backtest/out-of-sample market validation.

### Deployment status correction — 2026-11-01
- Rechecked Render service events after the prior checkpoint.
- Latest handoff commit 801e05fef89076dc2f3724cfac49dac93b9b45cd completed successfully: build succeeded, deploy ended with deployStatus=succeeded.
- Application process startup was observed in Render logs: “MAIN MARKET Radar listening on 10000”.
- Render reports the service is not suspended and uses the Free plan in Singapore.
- Public HTTP health response and real browser rendering remain unverified from this assistant environment; the URL is ready for the user to open.


## Mini App blank / Not Found investigation — 2026-11-01
- User opened the new Telegram Mini App and reported a dark screen with “Not Found” under bot title “Noghjklbot”.
- Render service details show active/not suspended, branch main-market, URL https://ai-signal-radar-main-market.onrender.com. Latest deployment before fix (commit 989ca34e515bcc514231b7f2de6a22cd7ad3a3d7) is status live; Render app logs show “MAIN MARKET Radar listening on 10000”.
- Inspected main-market/server.js and public/index.html: Express static serving was relative to process working directory. Although Render start command changes into main-market, harden path resolution to avoid working-directory-dependent 404s.
- Fix commit 8d2baf5878d66420b0e7bb66a8ffdef42434c087: resolve public directory relative to server.js via import.meta.url and explicitly serve index.html at GET /.
- Auto-deploy is enabled; verify new deploy reaches live and inspect request logs / user retest. Public HTTP endpoint remains inaccessible from assistant web runtime; do not claim the fix is confirmed on device until retested.
- Need distinguish whether the Telegram BotFather Menu Button currently points to this exact URL or an older bot URL. User screenshot/title alone does not prove which URL returned Not Found.


## API feed heartbeat and fail-closed lock — 2026-11-01
- User confirmed the Main Market Mini App opens and displays live EUR/USD Streaming + REST candle data. User requested a visible blinking green API indicator only while fresh API prices are actually arriving, and a red warning/locked STANDBY state on network/API/quota failure.
- Implemented on main-market branch:
  - 30eeb7ac3cb78ccb06aa2c9f35c4f6c96e43244d — server exposes API health state and fail-closed lock state.
  - 8f90eb88e5167384c21f3c41556a7690bb34a3e2 — frontend renders API LIVE / LOCKED / CONNECTING / OFFLINE and sends a Telegram alert (or browser alert) on lock transition.
  - df33a7b550e62948de7dbe14c5ce696aca513096 — blinking green live indicator and red locked/offline styling.
  - 2d3aa34d812f75c81d8fcdd9672c35519c165a86 — retain lock for quota/auth/rate-limit errors until API REST request succeeds again.
  - 0a5e2e76353da8fb2498697fcfb64ce8a5c7ecaf — block directional analysis while data is locked.
  - eec84305bcc6d8d308aab48e68d7380b009e8742 — display green API health after actual ticks even during 60-candle warmup.
  - 9b9c3008785102f925ff9d8b99253b94d6b39a50 — prevent repeated alerts during reconnect attempts.
- Semantics: ONLINE only becomes true after a valid EUR/USD live price tick; WebSocket open alone is CONNECTING. A 25-second live-tick timeout locks signal output to STANDBY. REST/API errors clear directional output and publish a lock reason. REST success can clear a quota/auth lock; a new live tick is still required for ONLINE status. STANDBY remains a market decision and is not itself an API error.
- User-visible API pill is independent of CALL/PUT signal: pulsing green API LIVE; red API LOCKED/OFFLINE; amber CONNECTING. Lock transition triggers Telegram WebApp showAlert when available, otherwise browser alert.
- Build/deploy for this feature batch must be rechecked after latest commit 9b9c3008785102f925ff9d8b99253b94d6b39a50. User device test is pending; do not claim the updated UI has been seen on device yet.

- Additional client-side outage protection: commit 2ec123f9d46c9063f7cea7a34d339df33cb38158. If the phone loses its WebSocket connection to Render, the Mini App immediately forces local STANDBY, paints the API pill red, clears the countdown, shows an outage alert, and attempts reconnection. This closes the separate case where the mobile internet drops while the server-side API connection has not yet reported its own failure.

- Build issue caught and corrected before considering the mobile-offline lock complete: commit 2ec123f9d46c9063f7cea7a34d339df33cb38158 initially failed Render's node --check because the reconnect handler contained a literal escaped newline. Corrected in f2c49d46b4c28dbec470026a478c3e7477a62150. Re-run Render build and verify latest deploy; do not use the failed deploy.

- Correction to the first syntax repair: the file contained a literal backslash followed by the letter n, not two backslashes. The initial replacement did not match; exact character-code inspection found and removed it. Final syntax repair commit: 67fd6c95ee11b3f9ee844f3bf09220deefeb679d. Verify Render node --check and latest deployment after this commit.


## 2026-11-01 — Fail-closed API outage handling fix

- User reaffirmed the MAIN MARKET Mini App scope and supplied the full product specification: Twelve Data EUR/USD Non-OTC 1M, adaptive situation-aware analysis, separate API health vs CALL/PUT/STANDBY, fail-closed behavior, manual trading only. The Android/OCR project on `main` remains out of scope and unchanged.
- Inspected `main-market/server.js`, `src/analyzer.js`, `src/twelve-data.js`, `public/index.html`, and `public/app.js` before editing.
- Found a runtime defect: WebSocket error/close paths called `lockData()`, but the function was not defined. REST sync failures only published a STANDBY message and did not set the API lock. The 25-second streaming watchdog also cleared signal output but did not consistently mark the API as LOCKED.
- Fixed in commit `efa61fdff0898221644e2119a864b62f0cf09537` (`fix: fail closed on Twelve Data API and stream outages`):
  - Added the missing `lockData()` handler, which clears held CALL/PUT state and publishes STANDBY with API LOCKED.
  - REST failures now enter the same lock path.
  - Authentication, authorization, quota and rate-limit errors are treated as fatal API locks; a later successful REST request clears the fatal latch, but API LIVE still requires a new actual streaming tick.
  - A missing streaming tick for more than 25 seconds now locks signal output and closes the stale stream for reconnect.
  - WebSocket error/rejection/close paths now share the safe lock behavior.
- Render service `srv-dbjls149v7es73ag0k4g`, branch `main-market`, automatically deployed commit `efa61fdff0898221644e2119a864b62f0cf09537`.
- Render deploy `dep-dbjmjf5g1s2s7384p9c0` reached status `live`. Build logs show `npm install` succeeded, 5 tests passed / 0 failed, and the server started with `MAIN MARKET Radar listening on 10000`.
- Local assistant network could not resolve the Render hostname, so an independent external HTTP GET of `/health` and browser rendering was not possible. Render itself reported the service live; user-side Mini App retest is still required.
- The existing analyzer still requires 60 candles and uses a transparent heuristic engine; it is not a trained AI model and has no validated predictive edge. Do not reduce warmup or alter strategy thresholds without a separate evidence-based task. Existing alerts, 40-second signal hold, and per-candle dedupe remain in place.
- Not yet verified: real Twelve Data WebSocket subscription with the user's account, live price arrival, mobile network loss behavior in Telegram, 10s/3s timing on device, and actual browser/Telegram rendering.
- Next: user opens the deployed Mini App, taps Start, and checks whether API becomes LIVE only after a real EUR/USD tick; if it remains CONNECTING/LOCKED, capture the visible message and matching Render logs. Then continue audit of alert timing and market-regime logic without weakening fail-closed behavior.


### Follow-up correction — HTTP status classification and latest redeploy

- Corrected a regex escaping issue in the new API error classifier so HTTP status codes 401, 403 and 429 are matched as numeric status codes, not as literal backslash text.
- Source commit: `c2e68b544b5c99ef186712a642633ef13f9c9e36`.
- Render deploy: `dep-dbjmk092tl4s73el5jj0`; build completed successfully. Render logs confirm the Node process started and printed `MAIN MARKET Radar listening on 10000`. At the latest poll the deploy API still reported `update_in_progress`, although the new instance had started and the service metadata reported not suspended. Recheck final deploy status.
- The handoff documentation update is recorded in this commit. It triggers an additional automatic deployment because auto-deploy is enabled; verify that final documentation-only deploy reaches live.
- External public HTTP checks remain unavailable from the assistant network due DNS resolution failure. Do not claim browser or end-user Telegram rendering has been verified.


## 2026-11-01 — Telegram Mini App Not Found: root index.html proposal checked

- Re-verified GitHub repository access: admin/maintain/push permissions are available. Active work remains isolated to branch `main-market`; do not change the Android/OCR project on `main`.
- Re-read this handoff and inspected the current branch tree, `main-market/server.js`, `main-market/package.json`, and `main-market/public/index.html`.
- Confirmed Render Web Service `srv-dbjls149v7es73ag0k4g` is connected to this repository, branch `main-market`, with rootDir empty, build command `cd main-market && npm install`, and start command `cd main-market && npm start`. Auto-deploy is enabled.
- The served page already exists at `main-market/public/index.html`. `main-market/server.js` resolves its public directory relative to `import.meta.url`, registers static serving from that directory, and explicitly handles `GET /` with `res.sendFile(path.join(APP_DIR,"public","index.html"))`. Therefore adding a duplicate `/index.html` beside the root README is not the correct fix for this service configuration and is intentionally not done; the Node service runs from `main-market` and explicitly serves its public index.
- Render deployment list confirms commit `937d25b8f1970ee7edf24bc44d122d5f7dd8204f` is the latest deployment and status `live` (deploy `dep-dbjmkhe417fc73b39e4g`). Render app logs confirm `cd main-market && npm start`, `MAIN MARKET Radar listening on 10000`, and Render's “Your service is live” message.
- Render request-log query returned no request entries in the queried window. Assistant web runtime could not access the public Render URL or `/health`, so HTTP response/body and browser rendering are not independently verified here. Telegram device rendering is also not verified.
- Most likely remaining diagnostic split: (1) BotFather Menu Button URL may point to a different/old URL or include a stale path, or (2) the correct URL may return an application/route issue not visible in the current empty request logs. Do not claim either cause as confirmed. Next step is verify the exact URL configured for the Mini App against `https://ai-signal-radar-main-market.onrender.com/` and inspect a fresh Render request log at the same time the user opens it.
- No source/runtime files changed in this investigation. Existing app behavior and Twelve Data secrets were left untouched. No new Render deploy was triggered by this diagnostic note.
- PM rule reaffirmed: treat the user's PM checklist as durable project handoff guidance; do not represent a chat message as an enforceable system prompt across all future sessions. Continue reading this file before each change and append verified results after each material implementation.


## 2026-11-02 — Main Market sound playback fix
- User reported that alert sound was not audible. Inspected the deployed branch source: the previous frontend created a brand-new Web Audio context only when a server event arrived, outside a user gesture, and never resumed a suspended context. Mobile Telegram WebViews can block/suspend that audio, so the sound code existed but playback was not reliably unlocked.
- Updated `main-market/public/app.js`: create and resume one persistent AudioContext from the Start button gesture (and when enabling sound); play audible two-note signal tones and distinct preparation tones through that context; keep sound toggle behavior; use Telegram HapticFeedback when available plus Android navigator.vibrate for vibration.
- No analyzer, market strategy, Twelve Data, alert timing, signal hold, or Android/OCR branch changes.
- Pending after commit: run JavaScript syntax check and project tests, verify Render auto-deploy reaches live, then user must tap Start in Telegram and confirm audible sound on the device. Actual device audio/vibration cannot be certified remotely.


## 2026-11-02 — Countdown alert timing correction
- User reported that the 10-second pre-close preparation sound was not audible. Re-inspection found the frontend called `clearInterval(timer)` and restarted the countdown on every WebSocket market-state update. Since updates arrive frequently, the countdown could repeatedly reset and skip the exact `left === 10` / `left === 3` checks.
- Fixed in source commit `12bb76dd01cc348b440aecfddf6c626e01e825b8`: keep one timer per candle-close timestamp, update the current signal without restarting the timer, poll at 100ms, and fire alerts when remaining time crosses 10s and 3s rather than requiring exact integer equality. Per-candle/per-signal threshold dedupe remains; STANDBY does not play entry warnings; 3s warning vibrates.
- Render deploy `dep-dbjnefnb9u1s73btrqbg` reached deployStatus=succeeded. Build completed successfully and Render logs show all 5 existing tests passed (0 failed). Existing test suite does not yet contain browser countdown/audio unit tests.
- Previous audio-context unlock fix remains in place. User-side Telegram/Xiaomi audio and vibration confirmation is still pending; do not claim device playback is verified until user tests it.
- No market analysis rules, 60-candle warmup, Twelve Data settings, signal hold, Android/OCR branch, or manual-only trading policy changed.


## 2026-11-02 — Fix missed 10s / 3s preparation sounds

- User reported that the final 10-second pre-close monitoring sound was not playing.
- Re-read this handoff and inspected the active main-market/public/app.js, main-market/public/index.html, and main-market/server.js before changing code.
- Root cause confirmed in the frontend countdown logic: when the same candle countdown was already running, every incoming market-state update returned early. If the signal changed from STANDBY to CALL/PUT after the 10-second or 3-second boundary had passed, the alert was never replayed. The old code only checked threshold crossings on timer ticks, and the signal gate suppressed the warning while STANDBY.
- Fixed in commit 478d2bb992451067d7decf60531ada0df27d62fe (fix: catch up missed pre-close sound alerts):
  - Detect transition from STANDBY/non-directional to CALL/PUT while the same candle countdown is active.
  - If the remaining time is already within 10 seconds, play the preparation sound immediately.
  - If the remaining time is already within 3 seconds, play both the preparation and entry-preparation sounds, plus vibration, subject to per-candle/per-signal deduplication.
  - STANDBY remains silent; existing countdown, candle timing, signal sound, vibration controls and server-side strategy are otherwise unchanged.
  - Recreate AudioContext if the browser/Telegram WebView has closed it.
- GitHub update completed on branch main-market. Render auto-deploy is enabled; wait for the deploy triggered by this source commit and verify build/test/deploy status before reporting completion.
- Still required: verify audible playback on the user's physical Android/Telegram device. Render/build success cannot prove the phone's speaker, Telegram WebView audio policy, media volume or DND behavior.


## 2026-11-02 — Add immediate sound and vibration test controls
- User provided the current Mini App screen; it showed only notification enable/disable checkboxes, not dedicated test buttons. Confirmed the checkboxes do not produce a test sound or vibration when tapped: they only enable/disable future alerts.
- Added separate **ทดสอบเสียง** and **ทดสอบสั่น** buttons below the notification toggles. Each invokes its test immediately from the user's tap; test actions deliberately bypass the notification toggle so the user can test the phone independently. Normal market alerts still respect their respective toggles.
- No change to analyzer, market strategy, API, countdown timing, signal hold, candle warmup, or Android/OCR branch.
- Validation/deployment pending: run syntax checks and project tests, then verify Render auto-deploy. Physical speaker/vibration still requires the user to tap the buttons on the Xiaomi/Telegram device.

## 2026-11-02 — Monitoring Start appears frozen: feed diagnostics and fail-visible correction

- User confirmed the sound and vibration test buttons work, but reported that pressing Start monitoring leaves the Mini App apparently frozen.
- Re-verified repository access, main-market branch head d074ba2965faadf4fa3f247ec09d92d38912e9c4, read this handoff, and inspected the live source files main-market/server.js, main-market/public/app.js, main-market/public/index.html, and main-market/src/twelve-data.js.
- Confirmed the latest deployed UI source contains a Start handler that opens/reuses /live and sends {action:start} once the socket is open. The server then starts a Twelve Data REST history sync and a Twelve Data WebSocket subscription. Existing UI has no backend runtime diagnostics, so a failed/missing API key or streaming failure was difficult to distinguish from a frozen screen.
- Implemented a targeted backend observability/fail-visible correction in source commit b521a215b5797e5d34559817eb44564430ab3ebf (fix: surface monitoring feed connection failures):
  - Missing TWELVE_DATA_API_KEY now enters the explicit fail-closed LOCKED state instead of remaining indefinitely in CONNECTING.
  - Log monitoring start, WebSocket open/subscription, first received price, subscription errors, WebSocket errors/close, REST sync failures, and every lock reason in Render app logs.
  - Catch synchronous WebSocket-constructor errors and schedule the existing reconnect path rather than leaving monitoring in an unhandled exception.
  - Existing STANDBY/fail-closed rules remain; no fabricated price, no automatic trading, no change to the analyzer, 60-candle warmup, alert timing, signal hold, or Android/OCR branch.
- Render source deploy dep-dbjsfu2vcj2c73fcj3sg for commit b521a215b5797e5d34559817eb44564430ab3ebf reached status LIVE. Build logs show npm install/postinstall succeeded, all 5 existing tests passed (0 failed), Node syntax checks passed for server.js, public/app.js, src/twelve-data.js, and src/analyzer.js, and the new instance started with MAIN MARKET Radar listening on port 10000. Render logged Your service is live.
- Runtime feed behavior after the user presses Start has not yet been captured on this deployment; the app runtime logs queried immediately after deploy contained only process startup and no fresh user session. The public Render URL and /health endpoint remain inaccessible from the assistant web runtime, so no independent HTTP/browser response claim is made.
- Documentation commit for this update is being recorded separately; because Render auto-deploy is enabled, its documentation-only deployment must also be checked to reach LIVE.
- Root cause is not yet proven: the currently available Render logs predate this report and contain no recent user request/stream activity, and the assistant environment cannot independently fetch the Render public URL. The new diagnostics are intended to reveal whether the key is missing, REST history fetch fails, WebSocket subscription is rejected, or no price events arrive.
- Next actions: verify source deployment reaches LIVE; inspect fresh app logs after the user taps Start; if a specific Twelve Data/API failure appears, fix that cause. Do not ask the user to change API settings unless logs prove an external credential/plan issue. User-side Mini App retest is required only after the deployment is live.


## 2026-11-02 — REST history completion / analysis refresh fix

- User's Mini App screen showed API LIVE and a valid EUR/USD live price, but analysis remained at STANDBY with only 1/60 candles.
- Render app logs for the user's exact Start event confirm:
  - `23:17:28.536Z` — `[market-feed] START requested` for EUR/USD 1min.
  - `23:17:29.287Z` — Twelve Data WebSocket OPEN and subscription sent.
  - `23:17:32.040Z` — first live price received.
  - No REST history completion/failure log existed, so the number of historical candles returned could not be verified from that session.
- Inspected `main-market/server.js`, `main-market/src/twelve-data.js`, and this handoff on branch `main-market`.
- Confirmed a race in `sync()`: after REST history merged into the live candle buffer, it called `analyze()` only when no WebSocket tick had arrived yet. If the first live tick arrived before REST completed, the 60-candle history could be loaded without immediately refreshing the UI/analysis.
- Fixed in source commit `6dd794f43fceae3f6cd9bad566b41eda51f11bca` (`fix: reanalyze after REST candle history loads`):
  - Always re-run analysis after a successful REST history merge, whether or not a live tick has already arrived.
  - Add a structured `[market-feed] REST history loaded` log with the REST candle count, merged buffer count, and whether a live tick exists.
  - Keep the 60-candle warmup, Twelve Data EUR/USD 1min settings, stale-data guard, alert timing, 40-second signal hold, and manual-only/no-auto-orders policy unchanged.
- Source commit pushed to `main-market`. Render auto-deploy is enabled; build/test/deploy status must be checked after this commit.
- Existing Render logs prove WebSocket open and first live price, but do not yet prove how many REST candles were returned. The new log will distinguish REST history success from an API/response error on the next start or refresh.
- Device retest is pending after the updated deployment reaches LIVE. Do not claim the 60 candles were successfully loaded or that the on-device screen is fixed until the next Render log and Mini App state confirm it.
- Android/OCR branch `main` was not modified.


## 2026-11-02 — Main Market pre-close alert and shorter warmup correction

- User reported that the 10-second pre-close sound remained silent after repeated earlier fixes, and that a 60-candle warmup was too long.
- Inspected the current main-market branch, this handoff, frontend countdown/audio code, analyzer, Twelve Data REST parser, server warmup branch, and Render service/deploy/log state before editing. The Android/OCR branch main was not changed.
- Render logs from the prior live session show Twelve Data REST successfully returned 120 historical candles (received: 120, available: 120/121) shortly after Start. Therefore, 60 candles did not require waiting 60 minutes when REST history is available; the visible 1/60 state was the live tick arriving before the REST request completed. Historical data is fetched in one REST request.
- Confirmed frontend alert logic was explicitly gated on CALL/PUT, so the 10-second attention warning did not play while the signal was STANDBY. Also, the server's warmup response omitted nextCandleAt, so the client had no countdown to drive an alert while warming up.
- Implemented on main-market:
  - 557750a46e9994039842ea5bc88c3751d4979b4f — 10-second watch chime is now separate from trade-direction alerts; it plays once per candle when monitoring is active and API is ONLINE, including during STANDBY. The 3-second entry-preparation sound/vibration remains restricted to confirmed CALL/PUT. Immediate CALL/PUT sound is only emitted during active monitoring with API ONLINE.
  - f58827a5b6ce98f63ab70780b2176a33da4d2c90 — analyzer now uses the 30-bar warmup-compatible indicator set: EMA 9/21/26, RSI 14, MACD 12/26 with 5-period signal, ATR 14/20, 20-bar support/resistance and 5-bar momentum.
  - 4b0409e60822b4126704cf80f85f448866865314 — server uses the shared 30-candle threshold and publishes the candle-close timestamp even during warmup so the pre-close timer can run.
  - 6ecbca0b7428e5b214dfc3c8fe27939cfc00cc51 — Twelve Data history validation aligned to 30 minimum candles; still requests up to 120 historical candles for context.
  - 31a7af47a36ae8515bf3677d919b5e19edce8331 — analyzer tests updated for 29-bar standby and successful 30-bar calculation.
  - 6a95c108172714efd53138aa51c491888e1c5a54 — shared MIN_CANDLES=30 configuration.
- Strategy tradeoff: warmup is reduced from 60 to 30 minutes of 1-minute bars. The shorter indicator set is more responsive and may be noisier than EMA50/MACD9/ATR50. It remains an analysis aid, not a proven predictive model; manual-only/no-auto-orders and fail-closed freshness checks remain.
- Validation status at time of handoff update: GitHub source commits succeeded. Render auto-deploy build, automated test result, final LIVE deployment, and real Telegram/Xiaomi audio timing still require verification. The assistant cannot certify physical-device speaker output remotely.
- Next: verify the latest source deploy includes all six source commits, check Render build logs for 5 passing tests and syntax checks, verify final deploy status LIVE, then ask user to close/reopen the Mini App and test one real 10-second candle boundary while API LIVE. Confirm the 10-second watch chime in STANDBY and the 3-second entry alert only when CALL/PUT is present.


### Validation update — 2026-11-02

- Render build for branch main-market at commit 2247e8cf469005c5c4626f6a964a198e0bbe0603 completed successfully.
- Render build logs confirm the updated 30-candle boundary test passed (29 candles => STANDBY; 30 candles => metrics available), all 5 tests passed / 0 failed, and the postinstall Node syntax-check chain completed successfully.
- Render deploy dep-dbjsoe3il8vc73amjn70 reached status LIVE; Render deploy event records deployStatus=succeeded. The new app process started and logged MAIN MARKET Radar listening on port 10000.
- This verifies build, automated tests, and Render deployment only. It does not prove audible output on the user's Xiaomi/Telegram WebView. The user must reopen the Mini App and confirm the next 10-second boundary sound while API LIVE; this is the remaining acceptance test.


## 2026-11-02 — Historical preload increased to 200 closed candles

- User explicitly authorized implementation of historical preload so Main Market does not wait for new candles to accumulate after opening.
- Scope remains isolated to branch `main-market`; Android/OCR branch `main` is untouched.
- Implemented source changes:
  - `80e91f078f7c80d1029a49ca86a1824e5c6f8037` — shared settings: minimum 200 closed 1-minute candles, request 220 historical bars, retain up to 260 bars, REST refresh default 300 seconds.
  - `5eb4bf8ff04067485209fefc576a95bce0556a7f` — Twelve Data REST parser requests 220 bars, removes the still-forming current minute candle, and refuses to return history unless at least 200 fully closed bars are present.
  - `e8d0312db67891c3f38720fd1361b8af15eca1ba` — analyzer warmup counts only fully closed candles; a current live candle cannot be counted as one of the 200 historical bars.
  - `a02e56d4ca73263f8b429449758ca312d7a6cc43` — server loads 220 historical bars on Start and on 5-minute resync, merges only a fresh current-minute live candle, reports loaded/required counts, and retains historical context.
  - `df326f101f78dff0c904c10c0add0d37d9533485` — marks a live candle closed when the next minute begins and avoids merging a stale live candle over newer REST history.
  - `e1a287c41d9effc8bae33ea032dff515d0a8527a` — adds tests for 199 closed + 1 live = not ready, and 200 closed + live = metrics ready.
  - `67258dace60bdad14f854a0373d2aa01b81036f1` — updates stale-data test to use a full 200-candle history.
- API quota optimization: EUR/USD remains one symbol; one REST time-series request retrieves the 220 bars. Periodic REST refresh is now every 300 seconds by default (about 288 scheduled refreshes per 24 hours while monitoring continuously, plus the initial fetch), instead of every 120 seconds. WebSocket remains the live-price channel. This reduces REST request frequency; it does not change the user's Twelve Data plan or guarantee their actual quota allowance.
- Important runtime behavior: a successful 220-bar response should yield at least 200 fully closed bars immediately, so the user does not wait 200 minutes. Directional analysis still requires a fresh live WebSocket tick; if REST returns fewer than 200 closed bars or the live feed is unavailable/stale, the system deliberately remains STANDBY.
- Render validation:
  - First intermediate deployment for config-only commit `80e91f...` failed because the existing test still expected 30; this was a temporary out-of-sync commit during sequential file updates, not a runtime failure. The test was then updated for 200.
  - Build for commit `e1a287c41d9effc8bae33ea032dff515d0a8527a` completed successfully and logs showed 5 tests passed / 0 failed. At the last check its deploy was still `update_in_progress`; latest commit `67258dace60bdad14f854a0373d2aa01b81036f1` was queued. Recheck the latest queued deploy and require status LIVE before calling this change deployed.
- Not yet verified: actual Twelve Data response returns 200+ fully closed EUR/USD bars after the change; the runtime log `REST history loaded` must confirm `receivedClosed >= 200`. Also not yet verified: real Telegram/Xiaomi session reaches metrics immediately after the first live tick. No prediction accuracy or trading performance is claimed.
- User-facing target: opening Mini App and tapping Start should fetch history immediately, calculate with 200 completed candles as soon as the first fresh WebSocket price arrives, then continue live updates. No automated broker orders; manual-only policy and existing alerts/signal hold remain unchanged.


- Quota-safety follow-up commit `453768ca3598a0fe8fc361b6e17ff2d199db3d04`: REST sync is now shared/in-flight guarded and rate-limited to one request per configured 300-second interval across WebSocket reconnects. Reconnect loops cannot cause a fresh REST credit every few seconds. Stop clears the interval and permits a fresh history request on the next user Start.
- The complete final code state now includes the stale-live-candle merge fix (`df326f101f78dff0c904c10c0add0d37d9533485`), revised full-length stale-data test (`67258dace60bdad14f854a0373d2aa01b81036f1`), and REST reconnect quota throttle (`453768ca3598a0fe8fc361b6e17ff2d199db3d04`). Their final Render deployment and build checks remain pending at this handoff revision.


### Final validation update — 2026-11-02

- Final branch head deployed: `9636afbe434eef0fae8fab323719223e7505d30e`.
- Render deploy `dep-dbjsuk3il8vc73amn9t0` reached status `live`; Render event records `deployStatus=succeeded`.
- Render build log for the final commit shows the 200-candle warmup boundary test passed, stale 200-candle test passed, all 5 tests passed / 0 failed, npm audit reported 0 vulnerabilities, and Build successful. The configured postinstall command includes Node syntax checks for server.js, public/app.js, src/twelve-data.js and src/analyzer.js; the build completed successfully.
- Render runtime logs confirm the final instance started with `MAIN MARKET Radar listening on 10000` and Render reported `Your service is live`.
- The prior source deploy `dep-dbjsuc12tl4s73eq4840` also reached LIVE before the final quota-throttle/handoff revision. Final deploy supersedes it.
- Still pending real data acceptance: user must press Start in the Mini App; inspect Render log `[market-feed] REST history loaded` and confirm `receivedClosed >= 200`, then confirm a fresh WebSocket tick enables metrics without a 30/60/200-minute accumulation wait. This has not been observed in a post-deploy user session yet.
- External HTTP GET /health and Telegram/Xiaomi device display/audio were not independently verified in this run. Do not claim these checks passed.
- Handoff-only update; use `[skip render]` so documentation does not trigger a redundant service deployment.


## 2026-11-02 — Increase Main Market notification volume

- User confirmed the 10-second pre-close watch sound is now audible and working normally. Directional CALL/PUT entry alert has not yet been heard in a real signal event, so that acceptance test remains pending.
- User reported that the alert sound level was too quiet and asked to increase it.
- Inspected the current `main-market/public/app.js` on branch `main-market`. The Web Audio oscillator gain envelope peaked at `0.18` for all generated tones.
- Updated the peak gain from `0.18` to `0.32` (approximately 5 dB higher amplitude, subject to device/browser output behavior). This increases the 10-second watch, 3-second entry-preparation, and CALL/PUT tones consistently.
- Source commit: `43790b6d06c745ffb9cf171ccc91c283417fe589`.
- Preserved tone frequencies, duration, alert timing, per-candle deduplication, sound toggle, vibration behavior, signal logic, 200-closed-candle preload, and manual-only/no-auto-orders policy. No Android/OCR branch changes.
- Render auto-deploy is expected from the source commit; build/test/deploy status must be checked before asking the user to reload. Physical loudness and CALL/PUT playback must still be verified on the user's Xiaomi 11T / Telegram WebView. The user may also need to raise Android media volume; app gain cannot override the phone's system volume or silent/DND settings.


## 2026-11-02 — Main Market six-pair selection and per-pair support reporting

- User explicitly authorized adding all six pairs and requested a visible/alerted warning for any pair the Twelve Data account does not support:
  - AUD/USD, EUR/USD, EUR/GBP, GBP/JPY, EUR/JPY, GBP/USD.
- Work is isolated on branch `feature/multi-pair-monitor`, based on the deployed `main-market` branch. Android/OCR branch `main` remains untouched.
- Implemented in the feature branch:
  - Six-pair configuration; all six are selected by default, with multi-select checkboxes and browser-local selection persistence.
  - Independent candle history, tick freshness, analysis, signal hold, per-candle deduplication and status for each selected pair.
  - One shared Twelve Data price WebSocket subscription for selected symbols, with per-symbol subscribe result handling.
  - Individual REST history checks; pairs rejected for invalid symbol, permission, plan or subscription reasons are marked UNSUPPORTED and excluded from directional signals.
  - Per-pair cards display CALL / PUT / STANDBY, last price, RSI, data age, reason and support/connection state.
  - Unsupported pairs trigger a Telegram WebApp alert (browser alert fallback) and remain visibly marked on the dashboard.
  - Sound/vibration signal alert and the existing 10-second / 3-second candle alerts are deduplicated independently per pair.
  - REST refresh interval changed to 900 seconds. At six symbols and one REST credit per symbol per refresh, the planned cadence is approximately 576 REST credits/day (96 refreshes × 6 symbols), below the published Basic 800/day quota, assuming all six are selected continuously and no additional retries/restarts.
  - Repeated Stop/Start within the 15-minute cache window reuses successful history instead of spending another six REST credits immediately.
- Preserved: 200 fully closed historical candles, request of 220 bars, existing EMA/RSI/MACD/ATR and situation-aware heuristic, fail-closed STANDBY behavior, 40-second signal hold, sound gain 0.32, manual-only trading and no broker order placement.
- Provider entitlement caveat: Twelve Data documentation says Basic/Grow WebSocket access is trial-limited to eligible symbols; full WebSocket access depends on plan. A successful REST history response does not prove a pair is eligible for live Streaming. The app must verify actual subscribe results and fresh price ticks per pair. A pair without fresh streaming remains non-directional / STANDBY.
- Validation at this handoff point: source edits and a six-pair/quota configuration test have been committed to the feature branch. Automated tests, Node syntax checks, Render build/deploy, actual account symbol eligibility and Telegram/Xiaomi device behavior are NOT YET VERIFIED. Do not describe the feature as deployed or live until the PR is merged and Render reports the final deployment LIVE.
- Next steps: inspect the complete diff, merge the feature branch into `main-market`, verify Render build runs all tests and syntax checks, confirm the deploy reaches LIVE, then have the user press Start and inspect per-symbol REST/subscribe/tick logs. Confirm unsupported pairs explicitly and ensure supported pairs independently receive fresh ticks before allowing CALL/PUT.


### Final validation — six-pair Main Market deployment (2026-11-02)

- PR #1 merged into `main-market`; merge commit / deployed source: `da6be43cc5a80ecd538fd9d5793c4291bcdfc80b`.
- Render deploy: `dep-dbjtgbbncjis73e0p5bg`; deploy-ended event reports `deployStatus=succeeded`. Render log at 2026-11-02T00:24:50Z says `Your service is live`, and the new process logged `MAIN MARKET multi-pair Radar listening on 10000`.
- Render build completed successfully. Postinstall output confirms 7 tests passed / 0 failed, including the new exact-six-symbol and 900-second REST cadence test. The postinstall command also chains `node --check` for server.js, public/app.js, src/twelve-data.js and src/analyzer.js; the build completed successfully after the test command.
- Render URL remains https://ai-signal-radar-main-market.onrender.com. Service branch remains `main-market`; the Android/OCR `main` branch and its service were not changed.
- Code/build/deploy verified. NOT YET VERIFIED: actual live REST history and WebSocket subscription acceptance for each of the six symbols under the user's Twelve Data account, visible UI on Telegram/Xiaomi, per-pair unsupported alerts, and physical CALL/PUT/10s/3s audio/vibration.
- User acceptance test: open/reopen the Main Market Mini App, select the pairs to scan (all six are checked by default), tap Start, and observe each card. Any rejected symbol/plan/stream is shown as `ไม่รองรับ` with an alert; only a pair with at least 200 closed history candles and a fresh Streaming tick may produce CALL/PUT. If any pair remains CHECKING/WAITING/ERROR, inspect fresh Render logs before altering credentials or plan.
- Do not describe the six symbols as all supported until runtime logs show successful REST history and fresh Streaming ticks for each. The app intentionally keeps unsupported/stale pairs out of directional signal output.


### Streaming support timeout clarification and final redeploy — 2026-11-02

- Added a per-pair timeout when a WebSocket subscription is acknowledged but no first price arrives within 25 seconds.
- Distinguish explicit provider rejection (`UNSUPPORTED`) from no first tick (`STREAM_TIMEOUT` / “ยังยืนยันไม่ได้ว่าคู่นี้รองรับหรือไม่”). This avoids falsely claiming a pair is unsupported merely because the market is closed, the provider is delayed, or no tick has arrived yet. Both states remain non-directional / STANDBY and trigger a visible user alert.
- Final source commits for this clarification:
  - `e7993430e5b164d1f97a75d21b13239586993947` — server reports missing first Streaming ticks separately from unsupported pairs.
  - `1aab251c816741850612739a82d698e2830056d6` — timeout applies even after a successful subscribe acknowledgement.
  - `37a29d00dc39c4458c816e143c36511040286dce` and `3c46a1ea8f37f5bf9fdb6c1e6cd3d266691b5c22` — client warning/label and readable alert formatting.
- Latest Render deploy: `dep-dbjtgu0gbm7c7383a8ug`, source commit `3c46a1ea8f37f5bf9fdb6c1e6cd3d266691b5c22`, status `live`, finished 2026-11-02T00:26:37Z. Build log confirms 7 tests passed / 0 failed, the configured Node syntax-check chain passed, and the process started with `MAIN MARKET multi-pair Radar listening on 10000`.
- Still pending: user-side Mini App refresh and real Twelve Data account acceptance per pair; no claim that all six currently have Streaming permission until fresh logs show it. The app is deployed, but runtime support and audible/haptic acceptance must be checked after the user taps Start.


## 2026-11-02 — Restore original single-pair Main Market scanner with pair selector

- User chose to return to the original single-market scanning model rather than scan all six pairs concurrently.
- UI now uses mutually exclusive radio-style pair choices for AUD/USD, EUR/USD, EUR/GBP, GBP/JPY, EUR/JPY and GBP/USD. EUR/USD is the default selection.
- When monitoring is running and the user selects a different pair, the client sends a `select` action; the server closes the previous WebSocket, clears signal state/timers for the old pair, changes the selected symbol, loads/reuses that pair's 220-bar REST history, and subscribes to Streaming for that one pair only.
- Start action is server-enforced to accept exactly one symbol even if a stale client sends multiple symbols.
- Restored REST resync cadence from 15 minutes to 5 minutes (300 seconds), appropriate for a single selected pair. Render env var `REST_SYNC_SECONDS` was explicitly set to `300` so an older 900-second environment override cannot defeat the restored cadence.
- Preserved original analysis behavior: 200 closed-candle warmup, 220 history request, EMA/RSI/MACD/ATR/Price Action, STANDBY on stale/missing data, 40-second signal hold, 10s/3s alerts, CALL/PUT sound and vibration, manual-only/no auto-orders.
- Files changed: `src/config.js`, `server.js`, `public/app.js`, `public/index.html`, `test/analyzer.test.js`.
- Test now asserts six selectable symbols, only EUR/USD as the default, and 300-second REST refresh.
- Pending validation: Render build/test/deploy and actual user-device switching between symbols. Do not call this change live until Render reports the latest deploy LIVE. Check that the selected pair alone is shown and receives fresh ticks after changing radio selection.


### Deployment verification — single-pair scanner (2026-11-02)

- Final server refinement commit: `3d7a2283075b39e17cea29c553c597dc364970e7`.
- Render deployment `dep-dbjtnhdg1s2s738d4glg` finished `live` at 2026-11-02T00:40:06Z; deploy-ended event reports `succeeded`.
- Build logs: 7 tests passed / 0 failed; configured `node --check` chain completed and build reported successful. New process log confirms `MAIN MARKET single-pair Radar listening on 10000`.
- Runtime config: `REST_SYNC_SECONDS=300` on Render; one REST history refresh per selected pair every five minutes.
- Verified by source/build/deploy only. Not yet device-verified: user must close/reopen Telegram Mini App, select another pair while running, confirm only one pair card appears and fresh live price is received. Do not claim all six pairs are provider-supported; only the currently selected pair is checked, and unsupported selection must remain STANDBY with a clear warning.


## 2026-11-02 — Restore compact dropdown pair selector and address frozen/overloaded Mini App layout

- User reported the deployed Main Market Mini App appeared stuck and asked to restore the prior compact screen with one pair-selection button that opens an in-page dropdown menu, rather than showing six pair choices permanently on the screen.
- Confirmed Render service `ai-signal-radar-main-market` uses repository `0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-`, branch `main-market`, URL `https://ai-signal-radar-main-market.onrender.com`. Android/OCR on `main` remains out of scope and untouched.
- Inspected current `main-market/public/index.html`, `public/app.js`, `public/styles.css`, `server.js`, configuration and tests. The latest deployed source used six always-visible radio rows/grid in the selector area. This is the concrete UI mismatch with the requested compact dropdown. The current deployment was LIVE; Render logs show process startup and successful deploy, but they do not establish the user's exact on-device freeze cause.
- Work is isolated to branch `fix/main-market-dropdown-selector` based on the deployed single-pair source commit `3d7a2283075b39e17cea29c553c597dc364970e7`.
- Planned UI fix: replace the always-visible six-pair grid with one selected-pair summary button; tapping opens an overlay dropdown menu containing the same six radio options. Selecting an option closes the menu, updates the selected-pair label and local preference, and preserves the existing live single-pair switch action.
- Preserve server-side single-pair enforcement, EUR/USD default, 200 closed-candle warmup, 220-bar REST preload, 300-second REST refresh, existing analysis/alerts and fail-closed STANDBY rules. No strategy or provider logic is intentionally changed.
- Add an automated markup regression test to ensure the compact dropdown exists and six options remain available without the old always-visible selector grid.
- Validation/build/deploy and merge status are pending; do not ask the user to reload until the updated branch is merged, Render reports a successful LIVE deployment, and service logs confirm startup.
- Device-specific Telegram WebView behavior and whether this resolves the reported freeze still require the user's Xiaomi/Telegram acceptance test. If the UI still freezes, obtain a screenshot and inspect fresh request/app logs before changing market logic.


### Dropdown restoration — build and deployment verification (2026-11-02)

- PR #2 merged into `main-market`; merge/squash commit: `f73ed6f2838979e9316f836f85ea5ce4d0cc1068`.
- Render deployment: `dep-dbjtrne417fc73bbtng0`, source commit `f73ed6f2838979e9316f836f85ea5ce4d0cc1068`, status `live`; finished 2026-11-02T00:49:05.938Z.
- Render build completed successfully. Build logs confirm the new dropdown regression test passed, all 8 tests passed / 0 failed, npm audit reported 0 vulnerabilities, and the configured Node syntax-check chain ran as part of postinstall without a build failure.
- Render runtime logs confirm the new process started successfully: `MAIN MARKET single-pair Radar listening on 10000` at 2026-11-02T00:48:58Z.
- Service remains on Free / Singapore / branch `main-market`, URL `https://ai-signal-radar-main-market.onrender.com`. No paid resource or market strategy change.
- The six always-visible pair choices were replaced with a single selected-pair dropdown trigger and an overlay menu. Selection closes the menu and updates the selected pair display. Existing live pair-switch action, EUR/USD default, 200-candle preload, 300-second REST refresh, analysis and alert behavior are preserved.
- Not yet verified: public HTTP response body from this assistant environment, actual rendering/interaction inside Telegram WebView on Xiaomi 11T, whether this resolves the user's reported freeze, and real Twelve Data streaming acceptance for each chosen pair. The user must close the old Mini App and reopen the deployed URL to receive the new HTML/CSS/JS. Do not claim device acceptance or market feed correctness until observed.
- Next acceptance test: reopen the Mini App, confirm the screen shows one compact pair button, tap it to see the six options, select AUD/USD, then select EUR/USD while monitoring. Confirm the menu closes after selection, the selected label changes, and the status accurately reports LIVE/unsupported/waiting without fabricating a signal.


## 2026-11-02 — Large manual entry signal display redesign

- User requested a larger, clearer signal light to help decide when to manually enter an order.
- Work isolated on branch `feature/large-entry-signal-display`, based on latest `main-market`. Android/OCR `main` branch untouched.
- UI change: replace the small CALL/PUT/STANDBY text with a prominent signal panel, large circular lamp, large directional label, and explicit Thai action guidance: CALL = พิจารณาเข้า CALL; PUT = พิจารณาเข้า PUT; STANDBY = ยังไม่เข้าออเดอร์. Green for CALL, red for PUT, neutral grey for STANDBY.
- Make the selected single-pair card full-width on mobile, enlarge pair name/status, price/RSI/data-age metrics and candle countdown. Preserve the compact pair dropdown and existing sound/vibration controls.
- No changes to EMA/RSI/MACD/ATR/Price Action calculations, signal thresholds/hold, data freshness requirements, alert timing, Twelve Data integration, single-pair selection, or server-side no-auto-orders behavior.
- Add regression coverage that the client renders all three large signal states and the CSS defines distinct CALL/PUT/STANDBY lamp styling.
- Validation/build/deploy and actual Telegram/Xiaomi display remain pending. Do not ask user to refresh until the PR is merged and Render deployment is confirmed LIVE.


### Large entry signal redesign — deployment verification (2026-11-02)

- PR #3 merged into `main-market`; squash commit: `a3874e37ea6639b783d45217f2ea7f8b6d832a35`.
- Render deployment `dep-dbjttgqvcj2c73fe1e50` reached `live`; deploy-ended event reports `succeeded` at 2026-11-02T00:52:46Z.
- Build log confirms 9 tests passed / 0 failed, including the new large CALL/PUT/STANDBY display regression test. npm audit reported 0 vulnerabilities. Configured Node syntax-check chain ran as part of successful postinstall/build.
- Runtime log confirms `MAIN MARKET single-pair Radar listening on 10000`; Render reported `Your service is live`. Primary URL remains `https://ai-signal-radar-main-market.onrender.com`.
- New interface replaces small signal text with a large circular lamp and large CALL/PUT/STANDBY label. Green CALL, red PUT, neutral grey STANDBY. Thai action guidance differentiates “พิจารณาเข้า CALL/PUT” from “ยังไม่เข้าออเดอร์”. Pair card is full-width and price/RSI/data-age/countdown are enlarged for mobile.
- Preserved: compact pair dropdown, six selectable pairs but one active pair, EUR/USD default, existing analysis and data-quality gates, 200 closed-candle warmup, alert timing/sound/vibration, and manual-only/no-auto-orders behavior. No Android/OCR changes.
- Not yet verified: visual rendering on user's Telegram WebView/Xiaomi 11T and physical CALL/PUT sound/vibration; no live signal event was fabricated for UI testing. User should close/reopen Mini App to load the new assets. If display still appears cached, fully close Telegram Mini App and reopen the link.


## 2026-11-02 — Neon regime / AI reasoning UI enhancement (implementation branch)

- User supplied a neon-style HTML prototype and asked to use its additional presentation ideas while retaining the previously approved Main Market screen/layout.
- Reviewed current handoff, live branch source, analyzer output contract and UI. The existing UI already had the large CALL/PUT/STANDBY lamp, single-pair dropdown and manual-only behavior.
- Added a compact MARKET REGIME badge mapped from the analyzer's actual regime field (TRENDING_UP, TRENDING_DOWN, RANGING, HIGH_VOLATILITY, REVERSAL, UNCLEAR/UNKNOWN) and an explicitly labeled AI REASONING panel using the analyzer's actual reason string.
- Added subtle neon pulse animation to directional CALL/PUT lamps with reduced-motion support. STANDBY remains visually neutral grey as in the approved Main Market design.
- Deliberately excluded prototype simulation/autocycling, fabricated sample regimes, manual test CALL/PUT controls, OTC default, unsupported BTC/ETH choices, and broker-order buttons/sendData order payloads. These would misrepresent the real Twelve Data feed or conflict with manual-only/no-auto-order requirements.
- No analyzer rules, candle warmup, market-data source, pair list, alert timing, signal hold, or server order behavior changed.
- Added regression test for actual regime/reason rendering and absence of simulation/order UI.
- Implementation branch: feature/neon-regime-reasoning-ui. Tests/build/PR/deployment/device validation pending.


### Neon regime / reasoning UI — deployment verification (2026-11-02)

- PR #4 merged into `main-market`; squash commit: `5cc7a7a83198fe552ae9277a9f04c5e3da355e12`.
- Render deployment: `dep-dbju142vcj2c73fe4bc0`, status `live`; deploy-ended event reports `succeeded` at 2026-11-02T01:00:41Z.
- Build logs confirm 10 tests passed / 0 failed, including the new live regime/reasoning UI regression test. npm audit reported 0 vulnerabilities; Node syntax checks completed as part of postinstall.
- Runtime logs confirm the new process started: `MAIN MARKET single-pair Radar listening on 10000`. Render reports the deployment live.
- Public URL remains https://ai-signal-radar-main-market.onrender.com. User should fully close and reopen the Telegram Mini App to refresh the new assets.
- Implemented: actual analyzer regime badge, AI REASONING panel using the live reason string, subtle animated CALL/PUT lamps with reduced-motion support. STANDBY remains neutral grey.
- Preserved: prior approved mobile layout, compact single-pair selector, EUR/USD default, market calculations, 200 closed-candle warmup, freshness/API locks, signal hold, alert timing/sound/vibration, and manual-only/no-auto-orders behavior.
- Excluded prototype-only simulation/autocycling, fake CALL/PUT test states, OTC default, unsupported crypto options, and broker order buttons.
- Not yet verified: actual Telegram WebView rendering on Xiaomi 11T, device sound/vibration, and live market feed behavior after refresh. Render LIVE/build success does not establish those device checks.


## 2026-11-02 — Full Kawasaki neon Main Market layout (user-approved visual reference)

- User clarified that the supplied HTML is the exact visual direction desired for the Telegram Mini App, not merely a request to add a reasoning box. Rebuilt the Main Market UI shell to match the reference: near-black/green Kawasaki neon palette, Universal Radar header and connection pill, selected-pair + M1 bar, large pulsing CALL/PUT/neutral STANDBY lamp, Market Regime badge, AI REASONING panel, neon pair-selection modal, start/stop controls, sound/vibration preferences and compact footer.
- Pair selector is now a modal rather than the previous inline details dropdown. It retains only the six existing Main Market supported NON-OTC pairs (AUD/USD, EUR/USD, EUR/GBP, GBP/JPY, EUR/JPY, GBP/USD), defaults to EUR/USD, and continues scanning one selected pair at a time.
- Live data and analyzer outputs remain authoritative: signal, regime, reason, price, RSI, feed status and candle countdown are populated from the existing Twelve Data/Main Market WebSocket state. No demo cycling or fabricated scenarios.
- Deliberately excluded from the supplied prototype: OTC default, BTC/USD and ETH/USD (not configured in this Main Market service), CALL/PUT manual broker-order buttons, Telegram sendData order payloads, force-standby order button and fake test-signal controls. The app remains manual-only and does not place broker orders.
- Preserved analyzer formulas, 200 closed-candle warmup, feed freshness locks, 40-second signal hold, 10-second pre-alert, 3-second entry alert, sound/vibration behavior, Twelve Data API handling and backend pair switching.
- PR #5 merged into `main-market`; squash commit: `1b71d38920fc58994ca5fe2d31f585035d5f701f`.
- GitHub Actions Main Market Checks run #70 succeeded. Render build succeeded; Render deployment `dep-dbk0i8h5efls73eh559g` reached `live` and deploy-ended event reported `succeeded` at 2026-11-02T03:53:43Z. Runtime logs confirm `MAIN MARKET single-pair Radar listening on 10000` and `Your service is live`.
- Primary URL: https://ai-signal-radar-main-market.onrender.com. Ask the user to fully close/reopen Telegram Mini App to refresh. Visual layout and pair-modal interaction on the user's Xiaomi 11T Telegram WebView, plus actual sound/vibration, still require device acceptance testing; do not claim those are verified.


## 2026-11-02 — Audio/haptics reliability and simplified Mini App UI (in progress)

- User reported the Telegram Mini App appeared frozen and neither the alert sound test nor vibration test produced a physical response. Render being LIVE is not proof of browser/device media behavior.
- Root cause found in deployed client code: the sound-test button reported "sent" without awaiting/checking playback; when the sound toggle was off, the test path could create an AudioContext and then skip the actual tone because the tone function used the non-forced unlock path. The vibration test also always reported success while silently swallowing unsupported/failed API calls.
- Work isolated on `fix/main-market-audio-haptics-simple-ui`: create/resume Web Audio directly from the test button's user gesture, await playback setup, report Web Audio unsupported/blocked errors, use Telegram HapticFeedback first and browser vibration as fallback, and report unsupported/rejected vibration instead of false success.
- Simplified Main Market presentation to a compact dark-green layout with clear pair selection, one prominent live signal, compact regime/reason, start/stop, and separate sound/vibration tests. No demo signal or auto-order functionality.
- Preserve server/analyzer logic, Twelve Data, six supported NON-OTC pairs, one-pair-at-a-time behavior, 200 closed-candle warmup, data freshness locks, signal hold, and 10s/3s alert policy.
- Automated regression tests added for device-test handling and simplified UI. GitHub Actions Main Market Checks run #76 succeeded: 13 tests passed / 0 failed, including the new sound/haptics and simplified-layout regressions. npm install succeeded. PR #6 is open for merge; Render deployment and on-device acceptance are pending. Alert playback failures are surfaced in the on-screen test-status line rather than becoming unhandled promise rejections. The former neon-animation CSS assertions were updated to match the simplified static lamp style.
- Device limitation: a web app can confirm Web Audio API readiness and whether the browser accepted a vibration command, but cannot prove that the phone physically emitted sound/vibration. Telegram WebView/Android media volume, DND, system vibration settings and app permissions still need physical acceptance.


### Audio/haptics simplified UI — merge and deployment verification (2026-11-02)

- PR #6 merged into `main-market`; squash commit: `e56bc461ba826f276e65cdec0a82b5998d979a11`.
- Source branch: `fix/main-market-audio-haptics-simple-ui`.
- GitHub Actions Main Market Checks run #76 passed: npm install succeeded; 13 tests passed / 0 failed, including audio/haptics diagnostics and simplified-layout regressions.
- Render deployment `dep-dbk0m5bm8hqs738a7m1g` reached `live`; deploy-ended event reports `succeeded` at 2026-11-02T04:02:03Z.
- Render runtime logs confirm process startup: `MAIN MARKET single-pair Radar listening on 10000`; Render reports `Your service is live`.
- Updated client now initializes/resumes Web Audio from the direct user tap, awaits test-tone setup and displays an error when Web Audio is unavailable or blocked. This fixes the previous test-path bug where a disabled sound toggle could prevent the forced test tone.
- Vibration test now calls Telegram HapticFeedback when available, falls back to browser vibration otherwise, and displays unsupported/rejected results rather than always claiming success. The UI explicitly distinguishes a sent haptic command from confirmed physical vibration.
- Replaced the visually dense Kawasaki neon shell with a simpler compact dark-green screen. Retained actual live CALL/PUT/STANDBY, regime/reason, price/RSI/data age/countdown, single-pair selector, start/stop and sound/vibration controls.
- No changes to server, market calculations, Twelve Data, 200 closed-candle warmup, 40-second signal hold, 10s/3s alert timing, freshness locks, six NON-OTC pairs or manual-only behavior. Android/OCR branch remains untouched.
- Post-deploy error-log query after 04:02:03Z returned no error entries at the time checked.
- Public endpoint/browser UI could not be fetched from this assistant network environment (DNS resolution failure / web fetch inaccessible). Render's successful deploy event and runtime startup logs are verified, but external HTTP response and user's Telegram/Xiaomi rendering remain unverified.
- Physical speaker/vibrator behavior cannot be tested remotely. User acceptance remains required: fully close/reopen Telegram Mini App, tap each test button, and verify actual phone output. If test status says unsupported/blocked, use that exact message to diagnose the device/browser setting. Do not report device acceptance until confirmed.


## 2026-11-02 — Telegram Mini App connectivity fallback and cache hardening (in progress)

- User reported that the Main Market Telegram Mini App is entirely unusable after the prior sound/UI release.
- Rechecked the latest `main-market` source, deployment events, service config and runtime logs. Render service `srv-dbjls149v7es73ag0k4g` is configured for repository branch `main-market`, root directory empty, build `cd main-market && npm install`, start `cd main-market && npm start`. Deployment `dep-dbk0m5bm8hqs738a7m1g` for `e56bc461ba826f276e65cdec0a82b5998d979a11` reached LIVE and logs show app listening on port 10000. The preceding build ran 13 tests with 13 passed / 0 failed.
- Render request-log query returned no HTTP request records in the inspected window; this does not prove the Mini App URL is wrong, but means no user page request could be matched to the service. Assistant network could not resolve the public Render hostname, so independent HTTP GETs for `/`, `/health`, `/api/state`, `/app.js` and `/styles.css` are not possible from this environment.
- Implementing HTTP control/polling fallback so the UI can still start/select/stop and receive state if Telegram WebView cannot establish or retain WebSockets; a 12-second client heartbeat lease preserves scan-only-while-open behavior and stops scanning after the fallback client disappears.
- Add no-cache headers for HTML/JS/CSS and explicit asset version query strings to prevent Telegram WebView from reusing mismatched stale assets. Add JS runtime error display and server health/version diagnostics.
- Preserve market analyzer, 200 closed-candle warmup, Twelve Data source, fail-closed stale-data behavior, 40-second hold, alert timing, manual-only trading and separate Android/OCR branch.
- A review pass also ensures the fallback sends an immediate lease heartbeat when it switches to polling, so the server cannot expire the scan before the first periodic heartbeat. Added an end-to-end Node integration smoke test that starts the real Express service and exercises root HTML, no-cache JS asset, health, HTTP start, heartbeat and stop. Integration tests exposed two deployment-order issues and were used to correct them: removed duplicate Express routes that shadowed the health/version handlers, then served HTML, JavaScript and CSS explicitly with no-store headers (Express static maxAge had overridden the attempted cache header). Build, tests, merge, deployment and external/device acceptance pending. User must use the exact Main Market URL in Telegram's BotFather Mini App/Menu Button configuration if the bot still points to an older URL; no BotFather credential is present in this project connection.


### HTTP fallback release — verification checkpoint (2026-11-02)

- PR #7 merged to `main-market`; merge commit: `e5bd1144e389fa726503c9f19f60a9dfbcdfacd8`.
- GitHub Actions Main Market Checks run #85 succeeded. `npm install` postinstall and explicit `npm test` both completed; 15 tests passed / 0 failed. `npm install` postinstall also completed `node --check` for server.js, public/app.js, src/twelve-data.js and src/analyzer.js.
- Added real HTTP integration smoke test: starts the Express service locally in CI, checks `/`, `/health` version, `/app.js`, `/styles.css` and no-store cache headers, then exercises POST start, heartbeat and stop; all passed.
- Render deployment `dep-dbk0r3tg1s2s738g0vn0` for merge commit reached status `live`; build ended `succeeded`; runtime logs confirm `MAIN MARKET single-pair Radar listening on 10000` and Render says `Your service is live`.
- New client transport behavior: WebSocket remains preferred; if it fails to open within 8 seconds or disconnects, the app switches to HTTPS state polling every 2 seconds and POST control for start/select/stop. The fallback renews a 12-second lease immediately and every 5 seconds; server stops monitoring after the client disappears. This retains scan-only-while-Mini-App-open semantics.
- HTML root, `app.js` and `styles.css` are explicitly served with `Cache-Control: no-store`; asset query versions are changed to `20261102-http-fallback`. Added visible runtime JS error reporting and a health version field.
- Market analyzer and strategy unchanged: 200 closed-candle warmup, Twelve Data, stale-data fail-closed behavior, signal hold and alert rules; no broker order placement. Android/OCR branch untouched.
- Render service is active/not suspended, branch `main-market`, auto-deploy enabled. The deploy event and process startup are verified. Assistant network still cannot resolve/fetch the public Render domain, so direct external browser GET and Telegram/Xiaomi rendering cannot be independently verified here. Post-deploy Render error-log query returned no entries in the queried interval.
- No BotFather token/config access is available in this connection. If the Telegram bot's Menu Button / Mini App still points to an older URL, set it to exactly `https://ai-signal-radar-main-market.onrender.com/`. Do not assume the bot's saved URL was changed by the Render deploy.
- User-side final acceptance remains necessary: fully close Telegram, reopen the bot Mini App and press Start. If the user still sees an old page or blank screen, capture the visible URL/title/error; this will distinguish a BotFather URL mismatch from a device WebView issue. Do not report device acceptance until confirmed.


### Mini App interaction fix — non-blocking Telegram SDK (2026-11-02)

- User reported that the Mini App page rendered but pair selection/start/stop and sound/vibration test controls did not respond; connection remained OFFLINE.
- Code inspection found the Telegram WebApp SDK was loaded as a parser-blocking synchronous external script in the document head. If Telegram's CDN is slow/unavailable inside the WebView, the browser can pause parsing before it reaches the app script at the bottom of the page, leaving every control inert. This is a strong code-level cause consistent with the reported symptoms; device reproduction is still pending.
- Changed Telegram SDK to async so the app's own JavaScript can initialize independently. Telegram WebApp access is now looked up lazily, and SDK-specific calls are optional-safe.
- Audio test tone volume/duration increased, and audio unlock is attempted on pointerdown for Start and Test Sound while still requiring a real user gesture. Startup/runtime JS errors are reported immediately.
- Added a visible client boot-ready status and regression test for non-blocking SDK loading.
- Cache-busting version: 20261102-nonblocking-sdk. Market strategy, Twelve Data, server scan lease, and manual-only order safety are unchanged. Must verify CI, deploy, and real Telegram/Xiaomi interaction before calling device acceptance complete.


## 2026-11-02 — Main Market sound and vibration alert correction

- Scope: branch `main-market` only. Android/OCR branch `main` was not changed.
- Source commits:
  - `61ff3c462f5e72f975bab84327472e79800f57dc` — make pre-candle sound and vibration directional-only.
  - `4a62785ec6812d036dea0a100d2d36995a086388` — add regression assertions for CALL/PUT-only pre-alerts and haptic feedback.
- Changes in `main-market/public/app.js`:
  - The 10-second warning now only fires when the selected pair has CALL or PUT and API status is ONLINE; STANDBY stays silent.
  - Both 10-second warning and 3-second entry-preparation alerts request vibration as well as sound.
  - Telegram HapticFeedback notification API is preferred (success for signal, warning for preparation), then impact API, then browser `navigator.vibrate` fallback.
  - Device test status distinguishes Telegram haptics from browser vibration and reports unsupported/blocked feedback.
- Added a regression test in `main-market/test/analyzer.test.js` for directional-only alerts and both haptic pathways.
- Current source head before this documentation update: `4a62785ec6812d036dea0a100d2d36995a086388`.
- Pending verification: GitHub Actions test run and Render auto-deploy for the latest code; actual audible output and physical vibration must still be confirmed on the user's Android device inside Telegram. Browser/Telegram APIs can report that a request was sent but cannot prove the phone physically vibrated or that media volume is audible.
- Important outstanding blocker from prior audit: `POST /api/control` and `GET /api/state` do not yet have Telegram `initData` authentication. No BOT_TOKEN availability was verified because Render does not expose secret values through the available service inspection. Do not expose or hardcode tokens; secure the endpoints before calling the service production-ready.
- Market-feed limitation remains: directional output requires a fresh Twelve Data streaming tick; REST resync alone cannot guarantee precise 10s/3s timing. Six pairs are selectable one at a time, but each pair's Twelve Data entitlement must be verified individually.


### Verification result — Main Market feedback fix (2026-11-02)

- Regression test source correction: `1c0aefdf3310c27cd5a4f5dcab79440a34335f85` (the initial test commit had an escaped newline; corrected before successful build).
- GitHub Actions run `41389059005` completed successfully for commit `1c0aefdf3310c27cd5a4f5dcab79440a34335f85`; install and all 17 tests passed, 0 failed.
- Render deploy `dep-dbk14q7avr4c73cjp4mg` for the same commit reached status `live`; Render build logs show 17 tests passed / 0 failed and Build successful.
- Public `/health` endpoint could not be fetched from the assistant's web runtime; Render deployment state is verified, but HTTP response content and actual Telegram WebView/device behavior are not independently verified.
- Next device check: open the Main Market Mini App, enable both sound and vibration, tap Start once to unlock audio, then use the in-app Test Sound and Test Vibration controls. Confirm the 10-second warning and 3-second entry alert only occur on CALL/PUT; STANDBY must remain silent. Check phone media volume and Telegram's haptics setting if the test controls report sent but no physical feedback is perceived.
- Do not consider security closed: Telegram `initData` validation for `/api/control` and `/api/state` is still outstanding. Also, actual live Twelve Data tick reception and supported status per selected pair still require a real client session.


## 2026-11-02 — Root static Mini App cross-origin API support

- Root static site now hosts a copy of the Main Market client; it calls this service cross-origin from `https://ai-universal-signal-radar.onrender.com`.
- Added explicit allowlist CORS middleware in `main-market/server.js` for the root static-site origin and canonical Main Market origin. It allows GET, POST, OPTIONS and Content-Type, handles preflight, and does not enable credentials or wildcard origins.
- Commit: `779f856e376134515142d89c2dbfb0980f6139f8`.
- This enables the root-hosted UI to call `/api/state` and `/api/control` on the Main Market service and connect to its `/live` WebSocket.
- Security caveat remains: CORS is not authentication. The control and state endpoints still need Telegram `initData` validation and appropriate rate/session protections before the service can be considered production-secure. No bot token was added to public source or browser code.
- Verify Render deploy and actual preflight/API responses from the static-site origin before calling the cross-origin path operational. Telegram WebView and physical sound/haptics require device confirmation.


### Idle server status correction — 2026-11-02

- Added `serverOnline:true` to the state snapshot; clients now display `SERVER ONLINE` while the backend is reachable and scanner is idle. During scanning the badge continues to reflect actual Twelve Data feed status.
- Server commit: `e40c0f23b4546ca406cbe49244ca825f89b707c0`; UI commit: `398f1255134f59edc167788fa8f1bd07f9fbb263`; regression test commit: `cc7a6b651eb66dada3e7e2162b1a785fa2be4607`.
- This is only server availability reporting; it does not imply Twelve Data is streaming or that all pairs are supported.
- Pending: latest GitHub Actions, Render deploy, HTTP/CORS preflight, and Telegram device verification.


### Mini App startup crash fix — 2026-11-02

- User screenshot exposed `Uncaught TypeError: values.find is not a function` with OFFLINE status and inert controls.
- Confirmed the canonical client called `setSelected(saved)` at startup while `saved` is a scalar string from localStorage; the function assumed an array and threw before `pollState()` / WebSocket connection initialization.
- Patched `main-market/public/app.js` to normalize scalar/array/null selection values before using `.find()`. Preserves selected pair and one-pair-at-a-time behavior; no server/analyzer strategy changes.
- Client fix commit: `c73c67c925240342ed950d17e7954169ef943e95`.
- Added a regression test verifying persisted scalar selection cannot trigger this startup crash. CI and Render deployment pending; Telegram/Xiaomi device confirmation remains outstanding.


### Separate REST support from live Streaming support — 2026-11-02

- User confirmed EUR/USD works while other selectable pairs report unsupported. Render logs show EUR/GBP successfully loaded REST history, then the Twelve Data WebSocket subscription failed and the backend incorrectly promoted that Streaming failure to an overall pair UNSUPPORTED state.
- Root cause: `feedStatus()` treated any `streamStatus === UNSUPPORTED` as total pair failure before checking whether REST was READY. `analyzeMarket()` also returned early without indicators when there was no live tick, hiding valid REST-derived price/Close/RSI.
- Changed status model: `UNSUPPORTED` now means REST itself is unavailable; `REST_ONLY` means REST history is ready but live Streaming is unavailable. REST_ONLY is API ONLINE for data display, but it never permits CALL/PUT without a fresh tick.
- Analyzer now calculates indicators from at least 200 closed REST candles even without Streaming, exposes `lastPrice`, `metrics.rsi14`, `livePriceReady:false`, and forces STANDBY with an explicit reason until fresh Streaming arrives.
- UI distinguishes REST_ONLY and displays Price, Close, RSI and data age. Stream subscription errors no longer erase usable REST data or mark the REST feed as locked.
- Added regression test for 220 closed candles with no Streaming: indicators and Close must be available while signal remains STANDBY.
- Pair list remains six selectable pairs; no claim that all six have live Streaming entitlement. EUR/USD behavior and analyzer thresholds are preserved. User device acceptance and per-pair Twelve Data Streaming entitlements remain to be verified.
- Code changes in progress; update commit IDs, CI and Render deployment status after verification.


## 2026-11-02 — Confirmed master scope: six pairs, single-pair scanning

- User explicitly confirmed the product scope: support all six pairs — AUD/USD, EUR/USD, EUR/GBP, GBP/JPY, EUR/JPY, GBP/USD — while selecting/scanning exactly one pair at a time. EUR/USD remains the default.
- This confirmation supersedes any older handoff text that says EUR/USD is the only selectable symbol or that all six pairs should scan concurrently. Historical checkpoints below are retained as history, not current requirements.
- Re-inspected current `main-market` source before recording this decision:
  - `main-market/src/config.js`: `SYMBOLS` contains exactly the six requested pairs; `DEFAULT_SYMBOLS` contains only EUR/USD; `REST_SYNC_SECONDS=300`.
  - `main-market/server.js`: server enforces a single selected symbol on Start, accepts a single-pair `select` action, closes the prior stream, clears prior signal context, and starts history/stream work for the chosen pair.
  - `main-market/public/app.js`: compact selector persists one selected pair and sends one symbol on Start; changing the pair while monitoring sends a single-pair select action.
  - `main-market/test/analyzer.test.js`: regression assertions cover the exact six-symbol list, EUR/USD default, one-pair selection, and 300-second REST refresh.
- No market calculation or UI code change was required for this confirmation: the current source already implements the confirmed selection model. This checkpoint updates the authoritative project requirements and handoff only; it does not claim new runtime or provider capability.
- Important distinction: listing a pair in the selector does not prove the user's Twelve Data account supports REST history or live WebSocket prices for that pair. Each selected pair must be checked at runtime. REST-only data may display price/Close/RSI, but CALL/PUT remains blocked without a fresh live Streaming tick; unsupported, stale or unconfirmed feeds remain STANDBY.
- Current technical baseline visible in source: 200 fully closed 1-minute candles required, request 220 historical bars, REST resync every 300 seconds, fresh Streaming tick required for directional output, manual-only trading, no broker order placement, no OCR/OTC.
- Files changed in this checkpoint: `PROJECT-HANDOFF.md` only.
- Validation status: source inspection confirms the six-pair configuration and single-pair enforcement; no new automated test/build/deploy was triggered by this documentation-only update. Existing tests in source cover the selection contract, but this checkpoint does not claim a fresh test run, Render deployment, external HTTP check, or Xiaomi/Telegram device test.
- Next PM steps: run the branch's full `npm test` and syntax-check/build pipeline; inspect current Render deployment state; confirm live REST/Streaming entitlement one pair at a time (especially EUR/USD baseline, then the other five); verify pair switching, signal invalidation, countdown/alerts, and actual device behavior. Record each pair as REST-supported / Streaming-supported / REST-only / unsupported / not yet verified; never infer support from selector presence.


---

## 2026-11-02 — User-authorized MAIN MARKET v2 rewrite (candidate checkpoint)

The user explicitly authorized a complete rewrite: “ผมอนุญาตให้คุณเขียนครับใหม่ทั้งหมด”. Scope was confirmed as MAIN MARKET only. The existing Android/OCR project on `main` must remain untouched.

### Isolation and source control
- Created isolated branch: `rewrite/main-market-v2`, based on `main-market`.
- Opened draft PR #9 to `main-market`: https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/pull/9
- Latest candidate commit: `15dabf2f35a745b8464312411c5ac473d6fa75dc`.
- Production branch `main-market` has not been merged or modified by this rewrite. Android/OCR branch `main` was not changed.
- Candidate changed 10 files: `main-market/REWRITE-PLAN.md`, `main-market/src/config.js`, `main-market/src/analyzer.js`, `main-market/src/twelve-data.js`, `main-market/server.js`, `main-market/public/index.html`, `main-market/public/styles.css`, `main-market/public/app.js`, `main-market/test/analyzer.test.js`, and `.github/workflows/main-market-v2.yml`.

### Implemented on the isolated candidate
- Replaced runtime configuration with the six confirmed Non-OTC pairs, one selected pair at a time, EUR/USD default, M1, 200 closed-candle warmup, 220-bar REST request, 300-second REST refresh, 25-second live tick freshness limit and 40-second signal hold.
- Rebuilt Twelve Data REST parsing: pair allowlist, request timeout, provider error classification, OHLC validation, UTC timestamp parsing, duplicate timestamp removal, chronological sorting and exclusion of the current unclosed candle.
- Rebuilt the evidence/decision engine: EMA 9/21/50, RSI14, MACD, ATR, volatility, recent momentum, candle structure and support/resistance; recognizes trending, ranging, high-volatility, reversal and unclear regimes.
- Analyzer rejects malformed OHLC, duplicate/reversed timestamps, stale history and gaps among the latest five M1 bars. Older historical market-closure gaps are tolerated. REST history can show indicators, but CALL/PUT requires a fresh Streaming tick. The engine is transparent rule-based logic, not a trained ML model; no predictive edge or win rate is claimed.
- Rebuilt Node service around one server-enforced selected pair, separate REST/Streaming state, HTTP/WebSocket transport, client lease, fail-closed handling, signal hold, invalidation and per-candle deduplication.
- Rebuilt mobile Mini App layout and pair selector, live signal lamp, market regime/evidence, price/Close/RSI/EMA display, candle countdown, start/stop, sound/vibration and 10s/3s directional-only alerts.
- Added a fresh regression suite and a v2-specific workflow.

### Automated verification
- GitHub Actions Main Market Checks run `41395675719`: **success**.
- GitHub Actions Main Market v2 Rewrite Checks run `41395675750`: **success**.
- Logs for run `41395675719` show `npm install` succeeded and `npm test` completed with **13 tests passed, 0 failed**. The v2 workflow's syntax-check step also completed successfully for server, config, analyzer, Twelve Data client and browser client.
- The HTTP smoke test starts the Express service and verifies root HTML, health, start, heartbeat and stop control paths.
- These checks apply to the candidate commit `15dabf2f35a745b8464312411c5ac473d6fa75dc`.

### Not yet done / release blockers
- PR #9 is still a draft and has not been merged. Render remains connected to `main-market`; the candidate has **not** been deployed. No production service was changed by this rewrite.
- The assistant runtime cannot reach GitHub over direct network from its local container; verification was performed through GitHub Actions. No local clone/build was claimed.
- Live Twelve Data REST and Streaming entitlement for each of the six pairs has not been retested against the user's actual key. Provider WebSocket subscribe responses and live ticks remain unverified on this candidate.
- Public control/state endpoints still need Telegram `initData` authentication (or another approved authenticated session design) before production promotion. Rate limiting and CORS are not authentication. Do not claim production security.
- Physical sound and vibration on Telegram WebView / Xiaomi 11T remain unverified.
- No historical backtest, paper-trading, latency, false-positive or out-of-sample predictive validation has been run. Do not label the system Production-Ready.
- No secrets or API keys were added to the repository or client code. No paid resources were created.

### Next PM actions
1. Review candidate server/client lifecycle and close the Telegram authentication/security gap before promotion.
2. Add provider WebSocket protocol fixtures/integration tests and verify REST/Streaming separately for each pair with the user's live account.
3. Verify latest PR checks remain green after any further edits, then request promotion only after security review.
4. After an approved merge, inspect Render deployment and verify health/runtime logs. Finally test Telegram WebView and physical alerts on Xiaomi 11T.


### Follow-up fixes and final candidate verification — 2026-11-02

- Follow-up review fixed three UI/runtime edge cases on the rewrite branch:
  - Bound the feed-status element referenced by the client, preventing a null-element render exception.
  - When the app is idle, synchronize the saved local pair with the server's selected pair before showing that pair's market data; ignore a stale idle snapshot for a different pair.
  - Keep the next-M1 countdown aligned to the next clock minute even before the first live tick arrives.
- Signal lifecycle hardening: if evidence reverses during the 40-second hold, cancel to STANDBY and retain the candle dedupe marker so an opposite signal cannot immediately fire on the same closed candle.
- Stale feed, data error and unsupported REST states now map to API LOCKED while scanning; REST_ONLY remains data-display ONLINE but directional output remains blocked.
- Added regression assertions for saved-pair synchronization, the feed-status element and the health interval field.
- Final code commit tested: `e1056d9ab8f978dcf7410f30b8fb8c1b1a8aefc6`.
- Final candidate CI:
  - Main Market v2 Rewrite Checks run `41395902930`: **success**, including install/test and all syntax checks.
  - Main Market Checks run `41395903066`: **success**; logs show **13 tests passed, 0 failed**.
- The subsequent handoff documentation commit is `983f0cb02ebbcdbe72df7a585073f842bc23a502`; it changes documentation only. The validated application code remains the preceding tested commit.
- PR #9 remains draft/unmerged. No Render deployment or production branch update has occurred.
- Remaining release blockers are unchanged: Telegram `initData` authentication, actual Twelve Data REST/Streaming verification per pair, physical Telegram/Xiaomi sound/haptics, and historical/out-of-sample market validation.



## 2026-11-02 — Telegram Mini App authentication implemented on v2 candidate

- Implemented server-side Telegram Web App `initData` validation in `main-market/src/telegram-auth.js` using Telegram's HMAC-SHA256 verification algorithm, timing-safe hash comparison, duplicate-field rejection, mandatory user ID, 24-hour maximum age and 60-second future-clock tolerance.
- Added `POST /api/auth` which exchanges valid initData for a cryptographically random, four-hour, HttpOnly, Secure, SameSite=Lax session cookie. Authentication requests are rate-limited. Session records are kept server-side and expired sessions are periodically removed.
- Protected `GET /api/state` and `POST /api/control` with the session middleware. Protected WebSocket `/live` during the HTTP upgrade; unauthenticated upgrades receive HTTP 401. No initData or session token is placed in a WebSocket URL or application log.
- Mini App now requires Telegram's raw `WebApp.initData` before polling, connecting or issuing controls. When opened outside Telegram or when verification fails, the controls stay disabled and the UI displays an authentication/locked message.
- Health endpoint exposes only non-sensitive service metadata. JSON body limit increased to 8 KB for Telegram initData payloads.
- Added tests for valid signature, tampering, expired/future auth dates, missing bot token, unauthenticated HTTP state/control, unauthenticated WebSocket rejection, authenticated WebSocket, and authenticated start/heartbeat/stop.
- Latest validated application code commit: `1c6fc8254820fef736ddd333cbc8f3ac12d89422`.
- The server also accepts the legacy `BOT_TOKEN` environment variable as a fallback, while `TELEGRAM_BOT_TOKEN` is the documented preferred name. `.env.example` now lists `TWELVE_DATA_API_KEY`, `TELEGRAM_BOT_TOKEN` and `PORT` only.
- GitHub Actions results for the final application code commit:
  - Main Market Checks run `41397415865`: **success**, `npm test` reports **14 passed / 0 failed**; syntax checks passed.
  - Main Market v2 Rewrite Checks run `41397415903`: **success**, `npm test` reports **14 passed / 0 failed**; syntax checks passed for server, config, analyzer, Twelve Data client, Telegram auth module and browser client.
  - Both install workflows reported **0 npm vulnerabilities**.
- PR #9 remains **Draft / open / unmerged**. Render production service remains attached to branch `main-market`; no v2 code was deployed and no production branch was changed.
- Release blocker: production must have `TELEGRAM_BOT_TOKEN` configured as a private Render environment variable before the new Mini App can authenticate. No bot token has been supplied or confirmed in the project context. Do not ask the user to paste it into chat or commit it to GitHub. Set it only in the Render Dashboard after the user has access to BotFather's token.
- Still not verified: real Twelve Data REST and Streaming entitlement for all six pairs using the user's live API key; Telegram WebView cookie/session behavior on Xiaomi 11T; actual sound/vibration and 10s/3s timing on device; historical/backtest and out-of-sample predictive performance. The rule engine remains heuristic and must not be marketed as a proven predictive AI.
- Promotion policy: do not merge PR #9 or point the production Render service at this branch until the bot token is configured privately and the live provider + Telegram device gates are passed. Existing `main-market` production and Android/OCR `main` remain preserved.



### Production provider observations from Render logs — 2026-11-02 (legacy main-market deployment)

- These observations are from the existing production service running the older `main-market` branch, not from the v2 candidate.
- During the single-pair checks around 05:17–05:29 UTC, the old service logged successful REST history loads of 220 requested / 220 available / 200 required for GBP/JPY, EUR/GBP, GBP/USD and AUD/USD. For those same attempts the Twelve Data Streaming subscription was rejected as unsupported.
- EUR/USD logged a successful first live Streaming price in the same period.
- EUR/JPY appears in earlier multi-pair production logs with Streaming reported unsupported; a fresh single-pair REST result for EUR/JPY was not established in the latest log window.
- This confirms why v2 separates REST-only from Streaming: a pair may display REST-derived Price/Close/RSI while remaining STANDBY for direction until a fresh live tick is available. Do not infer live signal capability from successful REST history or selector presence.
- This is legacy-service evidence only; repeat the per-pair check against the v2 candidate after it is deployed with the private secrets configured.


### User confirmation — existing Render Telegram bot token — 2026-11-02

- User confirmed in chat that the Main Market Render service already has a Telegram bot token configured.
- The v2 server reads `TELEGRAM_BOT_TOKEN` first and falls back to the legacy `BOT_TOKEN` variable. Therefore either existing variable name is supported by the candidate code; no new token needs to be sent in chat.
- The assistant cannot inspect secret environment-variable names/values through the available Render service metadata. Record this as user-confirmed presence, not independently verified environment configuration. Do not expose or request the secret.
- Deployment check still required: confirm the Telegram Mini App URL opens the Main Market service origin (`https://ai-signal-radar-main-market.onrender.com`) because this candidate uses same-origin relative `/api/auth`, `/api/state`, `/api/control`, and `/live` paths with an HttpOnly session cookie. A separate static-site origin would need a deliberate credentialed CORS/API/WebSocket design; do not assume the old cross-origin static copy works with this session implementation.
- No production deployment or PR merge is authorized by this confirmation alone. Keep PR #9 Draft until same-origin Mini App routing, actual provider access for each pair, and Xiaomi/Telegram device checks are complete.


### Release gate recheck — 2026-11-02 (after user confirmed BOT_TOKEN exists)

- Re-fetched PR #9: open, Draft, not merged; base `main-market`; head `rewrite/main-market-v2`; current PR head is the documentation checkpoint `bab1da5b01bba608635bb65ff328d5af7b5de532`.
- Re-fetched Actions for application commit `1c6fc8254820fef736ddd333cbc8f3ac12d89422`: Main Market Checks run `41397415865` and Main Market v2 Rewrite Checks run `41397415903` both completed successfully. PR head subsequently changed only for documentation; no app-code changes since that validated application commit are recorded in this checkpoint.
- Render production service `ai-signal-radar-main-market` is still configured to branch `main-market`, Auto Deploy on commit. Latest deploy `dep-dbk1mv5h3lcs738poeq0` is Live for production commit `0f046d986da825efc0272cf763ca45d8e91e77d3` (documentation-only commit). This is the existing production deployment, not the v2 candidate.
- Render service metadata does not expose environment-variable names or values. User confirmed BOT_TOKEN exists, and candidate code supports both `BOT_TOKEN` and `TELEGRAM_BOT_TOKEN`; actual variable-name presence cannot be independently read through available Render tools.
- Attempted direct public `/health` check through available web retrieval; endpoint was not accessible through that retrieval tool. No HTTP success is claimed from that attempt.
- Render error-log query returned historical npm-test failures dated 2026-11-02 00:37–04:32 UTC; these precede the latest live deployment at 05:12 UTC. They are historical build/app errors, not proof that the current live deployment is failing. Request-log query returned no records in the queried range. Recheck latest app logs after any controlled runtime test.
- Critical operational dependency: PR #9's candidate uses same-origin relative API paths and a Secure HttpOnly cookie. It must be served from the Main Market Render origin, not an unrelated static-site origin. Telegram Mini App URL configuration is external to this GitHub repository and has not been independently inspected.
- No merge, production branch change, environment-variable mutation, or deployment of v2 was performed in this checkpoint.


### Telegram Mini App URL discovery and cross-origin auth correction — 2026-11-02

- Do not ask the user to provide the Mini App URL again. It was found in the connected GitHub repository and Render workspace.
- Render Static Site service `AI-UNIVERSAL-SIGNAL-RADAR-` (`srv-dbjhmeutlv9c73d8m9q0`) is configured from repository branch `main`, rootDir empty, publishPath `.`, auto-deploy on commit; public UI URL: `https://ai-universal-signal-radar.onrender.com`.
- Render Node Web Service `ai-signal-radar-main-market` (`srv-dbjls149v7es73ag0k4g`) is configured from branch `main-market`; canonical API/WebSocket origin: `https://ai-signal-radar-main-market.onrender.com`.
- Root `index.html` and `app.js` on branch `main` contain the complete Main Market Mini App UI and explicitly call the canonical Node API over cross-origin HTTPS and WSS. The project handoff documents this as the current Main Market Mini App. This is the configured project UI origin, though the BotFather-side Telegram URL value itself is not exposed by GitHub/Render tools.
- Previous v2 auth implementation incorrectly assumed same-origin paths/cookies. Corrected candidate branch `rewrite/main-market-v2` only:
  - client uses explicit `API_ORIGIN=https://ai-signal-radar-main-market.onrender.com` for auth, state, and control requests;
  - all credentialed fetches use `credentials: include`;
  - WebSocket connects to the canonical API host, not the static-site host;
  - server returns `Access-Control-Allow-Credentials: true` for exact allowlisted origins, including the static Mini App origin;
  - v2 workflow now asserts these cross-origin auth/session wiring requirements.
- This is a source-level correction, not a live browser/Telegram verification. CI must pass after the final patch; actual Telegram WebView cookie behavior still requires runtime validation after a controlled deployment.
- Keep PR #9 Draft and do not merge/deploy until CI passes and release checks are complete. Do not alter branch `main` or production branch `main-market` in this fix.


### Cross-origin credential propagation follow-up — 2026-11-02

- Candidate client now sends `credentials: "include"` on all three authenticated HTTP operations: POST `/api/auth`, GET `/api/state`, and POST `/api/control`. WebSocket now targets the canonical API host, so the API-host session cookie is sent on the socket handshake.
- Candidate server returns `Access-Control-Allow-Credentials: true` only when the request Origin is in the exact allowlist (or is the API's own origin). The allowed list contains the verified static Mini App origin and canonical API origin. No wildcard origin is used.
- v2 workflow now checks the explicit API origin, WebSocket target, exact static origin allowlist, credentialed CORS header, and at least three credentialed fetches.
- GitHub Actions for app-code commit `548f60161d54cae426869b55399e13c737bd8d6b`: Main Market Checks run `41398658621` and Main Market v2 Rewrite Checks run `41398658722` both completed successfully. The later workflow-only assertion update `a04be1752557a8a1fff00613bdbc40973dd40a02` has not yet been independently confirmed by a returned Actions run; do not claim that additional grep assertion itself passed until its run is visible.
- PR #9 remains Draft and unmerged. No Render deployment has been made for the candidate. Runtime cookie/CORS/WebSocket behavior in Telegram WebView is still unverified.


## 2026-11-02 — 60-candle warmup and stronger vibration correction

- User reported that the Mini App played sound but vibration was absent, and asked to reduce the REST warmup from 200+ bars if needed so the app can be run.
- Changed candidate configuration on `rewrite/main-market-v2`:
  - Minimum closed M1 candles: **60** (previously 200).
  - Twelve Data REST request: **80** bars (previously 220).
  - Internal candle buffer: **100** bars (previously 260).
  - REST refresh remains 300 seconds (about 288 requests/day for one selected pair if continuously active), and only one selected pair is requested at a time.
- 60 bars are sufficient for the configured EMA50, RSI14, MACD(12,26,9), ATR14/20 and recent 20-bar range calculations. The analyzer still rejects malformed OHLC, duplicate/out-of-order timestamps, stale data and gaps among the most recent five M1 bars.
- Server state now reports the configured minimum (60) instead of a hard-coded 200. REST history can display indicators, but CALL/PUT still requires an actual fresh Streaming tick no older than 25 seconds; REST-only pairs remain STANDBY.
- Strengthened haptic alert handling: directional signals use Telegram `HapticFeedback.impactOccurred("heavy")` plus `notificationOccurred("success")`; 10-second/3-second preparation alerts use medium/heavy impact plus warning notification. Android browser vibration remains the fallback when Telegram HapticFeedback is unavailable. The existing vibration toggle and test button remain enabled by default.
- Added WebSocket Origin allowlist enforcement matching the credentialed CORS origins. The approved static Mini App origin and same-origin API are accepted; foreign browser origins are rejected with HTTP 403 before session handling.
- Added regression tests for 60-bar indicator readiness, 59-bar STANDBY, the 80-bar REST cap, vibration methods, approved Mini App WebSocket origin and rejected foreign origin.
- Updated v2 CI assertions to enforce the 60/80 settings, both haptic methods and WebSocket origin guard.
- Code commits in this change set:
  - `60412859804ea1617bf3b86e3e541ea5d44807e` — 60/80/100 candle configuration.
  - `d7108f5f1cc0126bc21dd1a00b63984cf4507684` — candle threshold and indicator tests.
  - `5ae340798baaa4adbd1df150d7509e6756ed4206` — stronger vibration/haptic handling.
  - `e366329330c99a9a9bbb1d684e0e9013eec58084` and `1a0da85aa378e5cb1ade495dfcabb66d5c320e03` — WebSocket origin restriction and correct HTTP rejection framing.
  - `fd5ba92d42746f558753d2614e48c689dca7d6cf` — origin and haptic regression coverage.
  - `d13d5fd5742defafd23ad76b74c31f32bf2ebbc2` — expose actual 60-bar requirement in server state.
  - `9d805c2f6b66aa1a8ab7d5403e8966c56cc0bffc` — CI assertions.
- Validation still pending at this handoff update: latest GitHub Actions run for the combined code changes; controlled Render deployment; real Twelve Data REST/Streaming checks on the configured account; Telegram WebView cookie/session behavior and physical vibration on a handset. Do not claim these are live-tested until evidence is collected.
- Production protection: no PR merge, Render branch change, or production deployment was performed in this change set. Existing `main-market` and Android/OCR `main` remain untouched.


## 2026-11-02 — Main Market v2 production promotion and Static Mini App sync

### Release source and CI
- PR #9 was marked ready and squash-merged into `main-market`.
- Merge commit: `eca36f92541e0dd38ec8a9a66e3e65afd46310b7`.
- Latest candidate CI before merge:
  - Main Market Checks run `41400652463`: **17/17 passed**, 0 failed, 0 npm vulnerabilities.
  - Main Market v2 Rewrite Checks run `41400652474`: **17/17 passed**, including syntax checks and cross-origin, 60/80 candle and haptic assertions.
- The prior v2 workflow failure was only a quoting defect in the CI credential-count grep. The workflow assertion was corrected and the latest run passed.

### Render deployment — verified
- Existing Node API service `srv-dbjls149v7es73ag0k4g` remains on branch `main-market`, Singapore, Free plan, Auto Deploy on commit.
- Deploy `dep-dbk2u62vcj2c73fitnj0` for merge commit `eca36f92541e0dd38ec8a9a66e3e65afd46310b7` reached **live**.
- Render events confirm build succeeded and deploy ended with `deployStatus=succeeded`.
- Render logs confirm the service ran `cd main-market && npm start` and printed `MAIN MARKET v2 listening on 10000`; Render then reported “Your service is live”.
- Render build logs show the install-time suite completed with **17 tests passed / 0 failed**, and npm reported **0 vulnerabilities**.

### Static Mini App UI — verified deploy
- Existing Static Site `srv-dbjhmeutlv9c73d8m9q0` remains on branch `main`, publish path `.`, URL `https://ai-universal-signal-radar.onrender.com`.
- Synced only the three root frontend assets from the merged `main-market/public/` directory to the existing Static Site branch `main`:
  - `index.html` commit `8e55f0207e91b372f2a52da7e29630cf15ad2465`
  - `app.js` commit `5ec029cecdfd5476ac7ee42e1bb7e2ced65bd171`
  - `styles.css` commit `8bbcaea811e7d7ea69204dca4a4882f92c2387f9`
- Final Static Site deploy `dep-dbk2uoeq1p3s73bbbn4g` for commit `8bbcaea811e7d7ea69204dca4a4882f92c2387f9` reached **live**; Render events show build and deploy succeeded.
- The Android/OCR project files were not edited. Only the Main Market root Mini App HTML/CSS/JS assets were replaced on `main`.

### Current runtime contract
- Minimum closed M1 candles: **60**.
- Twelve Data REST request: **80** bars.
- Internal buffer: 100 bars; one selected pair at a time; REST refresh 300 seconds.
- EMA 9/21/50, RSI14, MACD(12,26,9), ATR14/20 and recent range are calculable with 60 closed bars.
- CALL/PUT still requires a fresh Twelve Data Streaming tick no older than 25 seconds. REST-only, stale, malformed or unsupported feeds remain STANDBY. Previous legacy production logs showed EUR/USD Streaming available while several other pairs were REST-only; re-test current v2 account entitlement per pair.
- Telegram initData HMAC validation and session-cookie protection are enabled. Server reads `TELEGRAM_BOT_TOKEN` or legacy `BOT_TOKEN`. User confirmed an existing Render bot token; Render metadata does not expose secret names/values for independent inspection.

### Still awaiting real-user runtime confirmation
- The Render control plane confirms both services are live, but the assistant's web retrieval environment could not fetch the public Render URLs; do not claim independent external HTTP browser verification.
- No authenticated Telegram Mini App client has yet been observed connecting to the new API after promotion. The user must reopen the existing Telegram Mini App so the new static assets load, then test Start/Stop and the vibration test button.
- Physical vibration depends on Telegram/device haptics settings and Android WebView support; CI verifies code paths, not physical device response.
- Actual Twelve Data REST/Streaming responses for all six pairs have not yet been captured on v2. REST success alone does not authorize CALL/PUT.
- No backtest, paper-trading, or out-of-sample predictive edge has been established. Manual trading only; no broker orders.


### Indicator-history refinement after release — 2026-11-02
- Follow-up inspection found that the 80-bar REST response was fetched but the analyzer only retained the minimum 60 bars for calculation.
- Corrected `main-market/src/analyzer.js` to require 60 closed bars but retain up to `HISTORY_CANDLES=80` for EMA/MACD/ATR and range context. This preserves the shorter warmup while using the full requested history for better indicator initialization.
- Added a regression test proving both 60-bar minimum readiness and 80-bar context use.
- Commits: `3e035c3aece718e367dd6d1270fc155f50fd9f2c` (analyzer); `3a5b305145acc1da2748ff8799fd938541dc0060` and `6fcdae49880e1a2ab6c53001b8a70af14688c8af` (tests).
- Render deploy `dep-dbk2vs8gbm7c7386j8q0` for code commit `6fcdae49880e1a2ab6c53001b8a70af14688c8af` reached **live**. Render build logs confirm **18/18 tests passed**, 0 failed, 0 npm vulnerabilities, and the Node process started successfully. Static Site remains live on the already-verified v2 UI; no frontend change was required for this analyzer-only refinement. The latest handoff-only commit may trigger another same-code API redeploy.


## 2026-11-02 — Critical Mini App boot-order and pre-alert fixes

### Root cause found
- User correctly reported that a successful build/deploy did not mean the product worked end-to-end.
- Inspected the actual Static Site HTML and found the Telegram WebApp SDK was included with `async`. The app's bottom-of-page initialization could run before the asynchronous Telegram SDK, read `window.Telegram.WebApp.initData` as missing, disable Start/Stop and never attempt the API authentication request.
- This was a real launch-order defect, not a phone-model issue. Fixed by making Telegram SDK a synchronous script loaded before `app.js`, and bumped the client cache version to `20261102-v3`.
- Verified root Static Site `app.js` is byte-for-byte identical to the API-source `main-market/public/app.js`, and root HTML has the synchronous Telegram SDK script before app.js.

### Alert timing defect found
- Previous UI pre-candle alerts checked the currently displayed `feed.signal`. The signal is intentionally held for 40 seconds, while 10-second/3-second pre-candle alerts happen near the 60-second candle close; a valid signal could expire before the pre-alert window.
- Added server-side `preAlertSignal` scoped to the current closed-candle ID. It retains the validated CALL/PUT direction for that candle after the 40-second display hold, clears on candle change or invalidation, and is included in the public state.
- Client pre-alert logic now uses `preAlertSignal`, while the visible signal still respects the 40-second hold and per-candle dedupe. This preserves the original hold duration and makes 10s/3s warnings possible.
- Added a regression test for 10s/3s pre-alert behavior after the 40s display hold.

### Runtime diagnostics
- `/health` now reports safe booleans for Telegram token and Twelve Data key presence (never values), minimum/history candle counts, REST refresh cadence and whether Streaming is required for directional signals.
- Added sanitized logs for Telegram authentication rejection/success and scan-start requests; no initData, cookies, Telegram user IDs or secret values are logged.
- These logs allow checking whether the actual Telegram Mini App reaches the backend and whether auth succeeds, instead of relying on build status.

### Deployed
- Static Site branch `main`:
  - Telegram SDK load-order fix commit `4ca5ff0c0ba0fdad9ab8347df49005c035bcb72b`, deploy `dep-dbk32r15efls73ejgga0` succeeded.
  - Latest client sync with pre-alert fix commit `260f7fb0bdd2b157d822ebee4ab90b85426ceae4`, deploy `dep-dbk33mjm8hqs738cddr0` succeeded/live.
- API branch `main-market`:
  - Pre-alert direction persistence commit `d5c6241ce721f039e79dc4713ceef4727fc0ca8e`, deploy `dep-dbk33e2vcj2c73fj31kg` succeeded/live.
  - UI pre-alert client commit `493346f1336a92a2e5f6a7c0f12fb63d1d4ccf6c`, deploy `dep-dbk33gaqphnc73eduod0` succeeded/live.
  - Safe health/auth diagnostics commit `db8c1a5fb272120fcf2c72e376677cb0f8bccb68`, deploy `dep-dbk33uogbm7c7386m3ug` succeeded/live.
  - Latest health endpoint assertions commit `85a51cb6b3898c26f81554b4f08596bf74ca93d4`, deploy `dep-dbk3427dnq4s73edn69g` succeeded/live.
- Latest observed Render build executed `npm test`: **19 tests passed, 0 failed**; npm reported 0 vulnerabilities.
- The API server process starts successfully and Render reports the service live. Static Site and API now carry the same v3 client assets.

### What remains unproven (do not overclaim)
- Render's request-log/metrics query returned no request records/data for the new API after deployment, so an authenticated Telegram WebView session, successful live auth, actual REST call on the current deployment and live Streaming ticks are **not yet evidenced**.
- The Telegram Mini App URL configured in BotFather is an external setting not readable through the connected GitHub/Render interfaces. Do not assume it points to `https://ai-universal-signal-radar.onrender.com`; previous conversations referenced the older `https://my-ai-signal-bot-v2.onrender.com`. This mismatch may cause Telegram to keep opening an older app.
- The assistant's web/container runtime cannot directly fetch the public Render domains in this environment (DNS/network unavailable), so do not claim an external HTTP smoke test.
- Pair-level Twelve Data entitlement remains account-dependent. REST history and Streaming are separate capabilities. Only a pair with successful REST history and a fresh Streaming tick may issue CALL/PUT under the current safe rule; REST-only pairs remain STANDBY.
- Physical haptics remain dependent on Telegram and Android device support; the code path is present, but no handset vibration has been observed remotely.


### Preserve the previously used Telegram URL — 2026-11-02
- Prior conversation context indicated the Telegram bot had previously been configured to open `https://my-ai-signal-bot-v2.onrender.com`. The current project had moved its Static Site to `https://ai-universal-signal-radar.onrender.com`, creating a risk that Telegram would continue opening an old app.
- To avoid requiring the user to change BotFather settings, created a new Render Static Site alias named `my-ai-signal-bot-v2` in the confirmed Render workspace:
  - Service ID: `srv-dbk35e8ae00c73fmpi30`
  - Branch: `main`, publish path `.`, Auto Deploy on commit.
  - URL: `https://my-ai-signal-bot-v2.onrender.com`
  - Deploy: `dep-dbk35egae00c73fmpjhg` — **live/succeeded**.
- The alias serves the same root Main Market v3 HTML/JS/CSS as the primary Static Site. The client still calls the canonical API `https://ai-signal-radar-main-market.onrender.com`.
- This preserves the previously used Telegram URL without needing BotFather changes, if that remains the configured URL. The primary Static Site `https://ai-universal-signal-radar.onrender.com` also remains live.


### Latest environment audit — 2026-11-02
- Render startup audit for Node service `srv-dbjls149v7es73ag0k4g` confirmed:
  - `TWELVE_DATA_API_KEY` is present.
  - Minimum closed candles = 60; REST history = 80; refresh = 300 seconds.
  - **No environment variable name containing TELEGRAM, BOT or TOKEN exists in this service's process environment** (sanitized name-only audit; no secret values logged).
  - Therefore `TELEGRAM_BOT_TOKEN` / legacy `BOT_TOKEN` is genuinely missing from the current API service, despite prior assumption that a token existed in Render. It may have been configured on an older/different service; the current Node API cannot access it.
- This is now a hard blocker: `/api/auth` returns HTTP 503 without a Telegram bot token, so the new Mini App cannot create a session, start scanning or open the authenticated WebSocket. Do not ask the user to test the app until the token is added.
- Required Render variable name is exactly `TELEGRAM_BOT_TOKEN`; value must be the bot's existing BotFather token. Add it to Node service `srv-dbjls149v7es73ag0k4g` only. Do not place it in the public GitHub repository or share it in chat. After adding, Render will restart/redeploy the service; startup audit should report `telegramBotTokenConfigured: true`.
- The Twelve Data key is present but current-deploy 80-bar REST retrieval and pair-specific Streaming have not yet been exercised because Telegram authentication is blocked.
- Current API source includes sanitized token-variable-name audit commit `b28e2390ccf4227fa61227baf70196114875ea78`; Render deploy `dep-dbk36k7avr4c73clpp40` reached live.
- Legacy Telegram URL alias `https://my-ai-signal-bot-v2.onrender.com` is live at Static Site `srv-dbk35e8ae00c73fmpi30`, deploy `dep-dbk35egae00c73fmpjhg`. Both it and the primary Static Site serve the same Main Market v3 frontend.


## 2026-11-02 — Telegram Mini App API LOCKED / CORS fix
- User reported Mini App opened but showed API LOCKED, disabled Start button, blank market metrics, and a generic browser "Script error".
- Runtime logs confirm the Render Node service started and both TELEGRAM_BOT_TOKEN and TWELVE_DATA_API_KEY are present (presence booleans only; secret values are never logged).
- Root cause found in main-market/server.js: CORS allowlist omitted the legacy Static Site origin `https://my-ai-signal-bot-v2.onrender.com`, although this was the Mini App URL provided to the user. Browser cross-origin POST /api/auth preflight from that origin would be rejected with 403, preventing Telegram initData authentication and leaving the Start button disabled.
- Fix commit: 3c50d1d78e71aac668bbeb157c5b90d0b96d640c — added the legacy frontend origin to the explicit CORS allowlist. This also allows the same trusted origin for the authenticated WebSocket upgrade.
- Render auto-deploy started: dep-dbk3o5qvcj2c73fjm6f0, build_in_progress at 2026-11-02 07:30:32 UTC. Do not tell user to retest until deploy status becomes live/succeeded.
- Still not yet verified: successful OPTIONS preflight from device, /api/auth success, cookie persistence inside Telegram WebView, authenticated /api/state, start command, Twelve Data REST/streaming, and Android haptics.
- Next validation after deployment: user should fully close Telegram Mini App and reopen it (fresh initData), then verify API status changes from LOCKED to CONNECTING/ONLINE and Start is enabled. If still locked, inspect browser network/request logs and improve sanitized auth/CORS diagnostics without logging initData, user IDs, cookies, or tokens.


## 2026-11-02 — Main Market Mini App v4 rebuild (HTTP-first client)

- User reported the app authenticated but pressing Start did not load market data and requested a complete Mini App rebuild.
- Replaced the Main Market frontend on branch `main-market` only:
  - `main-market/public/index.html`: rebuilt compact dashboard, pair selector, feed diagnostics, signal panel, indicator cards, timers and device controls.
  - `main-market/public/styles.css`: replaced visual system with a responsive mobile-first layout.
  - `main-market/public/app.js`: removed the WebSocket-first client lifecycle and replaced it with authenticated HTTP control + 2-second state polling + 4-second lease heartbeat. This makes start failures and API errors visible in the UI and avoids the prior WebSocket/polling handoff complexity.
  - Retained Telegram initData authentication, server-side session cookie, manual pair selection, Start/Stop, sound/vibration toggles, device tests, signal alerts, and 10s/3s pre-alert logic.
  - Added explicit REST / STREAM / candle-count diagnostics and MACD histogram display.
- Frontend commits:
  - `0dd87e1b5b47b519700a8c21abc230023b15886e` — rebuilt index.
  - `01558f0801e1371f22a27012ea7a2098e1bfcb37` — rebuilt styling.
  - `ed89e43919d5a1d34fc9ece11e596162e1b68935` — replaced client runtime with HTTP polling.
- Backend was intentionally not weakened or rewritten in this pass. Existing Twelve Data REST requires 60 closed M1 candles; directional signals still require a fresh Streaming tick. If REST fails, the UI should now show the actual returned error; if REST works but Streaming is not entitled, it should show REST_ONLY and remain STANDBY.
- Current validation status at handoff update: GitHub files re-fetched from `main-market` and confirmed present with new content. Render auto-deploy, install-time tests / syntax checks, runtime REST fetch, and Android Telegram device test are pending. Do not tell the user the new Mini App is live or that market data is working until Render deploy is live and logs show `start requested` followed by `REST ready` (or a specific `REST error`).
- Keep the Android/OCR branch and the `main` frontend untouched.


### v4 validation correction
- First v4 deploy attempts failed during `npm test`, not due to server runtime: two legacy frontend assertions still expected the retired modal/WebSocket-era UI and a literal pre-alert expression.
- Updated the mobile UI regression test to assert the new v4 structure and HTTP polling flow; retained the pre-alert direction guard in the client.
- Additional safety fix: audio-unlock failure is no longer allowed to block the Start command; Telegram vibration now invokes both impact and notification haptics when supported.
- Commits: `23a096867d3842d0260552a7d6e826f06082f7dc` (client hardening), `012ea07d0da84b9f2459c35bd7382701aabc3564` (test contract update).
- Re-run Render build and verify all tests pass before user retest.


### v4 test contract follow-up
- Render exposed two remaining stale test expectations: the new feed section needed a stable `id="feed"`, and the pre-alert test expected the old inline expression instead of the new helper.
- Added the feed ID and updated the regression assertion to validate the helper-based CALL/PUT pre-alert gate.
- Commits: `6fb5de4073332e56c7b7a0efa8fa92711fe47248` (feed target), `b088a249c6d9f9467c5dc2da2a26cf1eadca0b8f` (test assertions).
- Next gate: Render must show all 19 tests passing and node --check succeeding; then deploy must reach live before Android retest.


- Final v4 alert-test compatibility fix: retained explicit `remaining <= 10 && remaining > 3` and `remaining <= 3 && remaining > 0` conditions in the rewritten countdown handler. Commit `4f1e557be7d997ad1938c7a84e435b40e1d79296`.


## 2026-11-02 — Fix Mini App cross-origin session / disabled controls
- Root cause identified: Telegram Mini App frontend is hosted on a separate Render Static Site origin from the Node API. Auth created a session cookie with `SameSite=Lax`; cross-site fetches can omit that cookie, causing the immediate `/api/state` call to fail and the client init catch to disable the Start button.
- Backend now accepts a short-lived session token via `Authorization: Bearer` (still validates against the in-memory session created only after Telegram initData HMAC verification). Auth returns the session token to the in-memory client; it is not written to localStorage. CORS explicitly allows Authorization. Cookie fallback changed to `SameSite=None; Secure`.
- Apply the same HTTP client fix to both `main-market/public/app.js` and root `app.js` because BotFather opens the root static frontend on `main`.
- Preserve Telegram initData validation, session expiry, rate limiting, and all signal logic. No API secret or bot token is exposed to the browser.
- Verification required after deploy: open the Mini App, confirm Start becomes enabled, check `/api/state` succeeds, tap Start, then confirm Render logs show `[radar] start requested`. Not device-verified until user confirms.


### Delivery update — API history warm start and selectable Forex pairs (2026-11-02)

- Frontend commit on `main`: `ced6fcd9546f199a9d5a2dab4e7b4d40a0917fe7`. Root `index.html` remains a single-file HTML/CSS/JS Mini App.
- Added manual Forex selector: EUR/USD, GBP/USD, AUD/USD, EUR/GBP, GBP/JPY, EUR/JPY. EUR/USD remains the default.
- Mini App selection is sent to the backend; it renders the selected market's own status, indicators, explanation, countdown and signal. The selector is disabled while scanning.
- UI explicitly explains that historical M1 candles are fetched from Twelve Data on Start; user does not need to wait for the app to accumulate 60 candles.
- Backend commit on `main-market`: `67d5fc9648d77e44fad190168cd297183519261c`. Backend allowlist now includes the same six Forex pairs; unsupported provider symbols/plan entitlements fail closed and display unsupported/data error rather than issuing signals.
- The backend already performs a forced REST history fetch on Start (`syncSelected({ force: true })`) using outputsize 80 and then starts Twelve Data Streaming. 60 closed candles remain the minimum analysis warm-up because the current analyzer uses EMA50, MACD signal line and ATR. This is fetched from API, not accumulated live. Five candles cannot provide the requested full indicator set.
- Build/test evidence for backend deploy `dep-dbk4jojm8hqs738dudlg`: Render logs show 19 tests passed, 0 failed, and Build successful. At time of writing deploy was transitioning from build to live; verify final deploy status separately.
- Frontend deploy `dep-dbk4jqrncjis73e7l870` reached `live` for commit `ced6fcd9546f199a9d5a2dab4e7b4d40a0917fe7`.
- Pair availability is not guaranteed merely because a pair appears in the selector: Twelve Data API key plan, market coverage, and quota determine support. Each selected pair is tested by REST fetch; failures display an explicit unsupported/error state. Do not claim all six are live-tested until each has returned valid candles and streaming data.
- No broker order execution was added. The Mini App continues to display manual CALL/PUT/STANDBY only.
- Remaining validation: check final backend deploy LIVE, verify /health reports six symbols, test each pair with the actual configured Twelve Data key, confirm REST history + live stream for each, and test selector/countdown/notifications inside Telegram on Android.


## 2026-11-05 — Directional threshold 53 update

- User requested lowering directional trigger threshold to 53 and reducing unnecessary STANDBY decisions.
- Audited the active `main-market` branch: its current analyzer did not contain a Future Simulation module or a separate Adverse Risk Score. It is a transparent rule-based EMA/RSI/MACD/momentum analyzer; do not describe this change as a calibrated forecast probability or completed future-price simulation.
- Added `DIRECTIONAL_THRESHOLD=53` in `main-market/src/config.js`.
- Analyzer now calculates transparent bullish/bearish evidence scores (0–100) from EMA alignment, price vs EMA9, 3/5-bar momentum, last-three-bar direction, MACD histogram and RSI zone. CALL/PUT is considered when the respective score reaches 53 and exceeds the opposing score.
- Removed soft regime/volatility/support-resistance/body-size vetoes from the final directional decision so strong directional evidence is not automatically blocked by HIGH_VOLATILITY, RANGING, REVERSAL or proximity to support/resistance. These metrics remain visible as context.
- Hard data-integrity protections remain: 60 closed M1 candles, valid/ordered OHLC, recent consecutive bars, fresh candle data and fresh live tick (or explicitly allowed fresh REST fallback). Stale/missing/API-failed data remains STANDBY.
- Added regression tests for bullish and bearish threshold decisions.
- This is an evidence score threshold, not a 53% measured win rate. Backtesting, paper-trading and out-of-sample validation are still required.
- Android APK build is not available from this Main Market branch: this branch contains the Telegram Mini App/Node service and no Android Gradle project or APK build configuration. Do not claim an APK was built.


## 2026-11-05 — Historical Analogue Simulation replaces the indicator decision engine

- Supersedes the prior 53-point EMA/RSI/MACD/momentum evidence-score implementation. The active decision path is now Historical Analogue Simulation only.
- Added `main-market/src/historical-analogue.js`: match the latest 8 closed M1 candles against earlier non-overlapping historical 8-candle patterns, rank matches by normalized shape distance, and simulate the next M1 candle using the immediately following candle after each analogue.
- Initial implementation defaults: nearest 20 matches, minimum 12 valid analogues, 53% directional-share threshold, 1-candle M1 horizon. These are transparent initial parameters, not a claim of measured predictive accuracy.
- CALL if upward analogue outcomes are at least 53%; PUT if downward analogue outcomes are at least 53%; otherwise STANDBY. The percentage is an analogue directional share, not a calibrated probability or verified win rate. Out-of-sample backtesting and paper trading remain necessary.
- `src/analyzer.js` now delegates directly to the simulation module. No EMA, RSI, MACD, momentum score or regime score drives decisions.
- Retained only data-quality/source checks: minimum 60 closed candles, valid positive OHLC, increasing timestamps, contiguous latest 8 M1 bars, latest-candle freshness, and a fresh Streaming tick or explicitly enabled fresh REST fallback.
- Removed EMA21/trend-regime signal invalidation in `server.js`. A live signal is held stable for 40 seconds and is cleared only when the price source fails the data freshness gate.
- Regression suite replaced old indicator expectations with analogue-engine, threshold semantics, malformed/stale data, legacy-code absence and HTTP smoke tests.
- Deployment is not considered complete until Render reports the new commit as Live/succeeded and build logs show passing tests. Xiaomi 11T/Telegram behavior still requires physical device confirmation.


## 2026-11-06 — Original AI restored as sole decision engine; Historical Analogue is advisory only

### Branch and recovery record
- Production baseline before this work: branch `main-market`, commit `8ed6d97d587bc3245a8fb5ef5e234b1096508446` (the latest Render Live commit observed before this change).
- Safety copy created before implementation: `backup/main-market-before-original-ai-20261106`. The existing `main-market` branch was not deleted or overwritten.
- Original AI source recovered from Git history at commit `d260d68368a91f07eb9ab65f2e305bb02f08a143`, branch `backup/symmetric-engine-stable`.
- A separate recovery workspace branch was created: `integration/original-ai-historical-assistant`. The Render-compatible implementation branch is `feature/original-ai-historical-assistant-main-market`, based on the production Main Market branch so the Render build command `cd main-market && npm install` remains valid.

### Exact Original AI source copy
- The recovered, unmodified Original AI modules are copied under `main-market/original-ai/`:
  - `engine/`: `analyze-market.js`, `decision-engine.js`, `strategy-router.js`, `signal-cache.js`.
  - `scanner/`: market context and regime/trend scanner.
  - `indicators/`: EMA, RSI, MACD, ADX, volatility, and support/resistance.
  - `strategies/`: UPTREND, DOWNTREND, SIDEWAY, REVERSAL, and shared trend-continuation evaluator.
  - `tests/`: original modular-engine regression tests.
  - `server-original.js`: archived source server for provenance/reference; it is not the active Render HTTP server.
  - `package.json`: marks this archived module subtree as CommonJS so the original source can be loaded safely from the active ESM Main Market app.
- Provenance: these source trees and the archived server are reused from the Git tree at `d260d68368a91f07eb9ab65f2e305bb02f08a143`; they are not a new rewrite of the Original AI.

### Active runtime wiring
- Active Render HTTP/data/UI entry point remains `main-market/server.js` (Twelve Data REST + Streaming, authenticated Mini App, signal hold and alert lifecycle).
- Active analyzer adapter is `main-market/src/analyzer.js`. It calls the recovered `main-market/original-ai/engine/analyze-market.js` for the final CALL/PUT/STANDBY decision.
- `main-market/src/historical-analogue.js` runs separately and its output is attached as `result.assistant` with role `ADVISORY_ONLY`, historical direction, directional share, match counts, similarity distance, evidence, and agreement/conflict with the Original AI.
- The assistant's CALL/PUT result is never copied into the top-level signal and never overrides the Original AI's decision. Historical directional share is explicitly not a calibrated win probability.
- The only permitted non-Original-AI downgrade is the existing hard data-source quality gate: if neither a fresh Streaming tick nor an explicitly permitted fresh REST fallback is available, top-level signal is forced to STANDBY.
- Historical analogue insufficient-match output is marked source-ready when the freshness/source checks passed; lack of analogue matches must not veto an otherwise valid Original AI decision.

### Data and operating scope
- Main Market only: EUR/USD, M1, Twelve Data. No OTC, OCR, 8xTrade, or broker auto-execution.
- Original scanner needs 200 completed M1 candles for EMA200/regime context. Config is therefore set to `MIN_CLOSED_CANDLES=200`, `HISTORY_CANDLES=200`, and `MAX_CANDLES=220` to retain room for the in-progress live candle.
- REST refresh cadence remains 180 seconds; increasing outputsize changes historical depth, not the polling cadence. Verify actual Twelve Data plan entitlement/quota before assuming the 200-bar request is available.
- Historical analogue uses the latest 8 closed M1 candles, up to 20 nearest historical patterns, at least 12 usable matches, and a one-candle historical outcome. Its share is advisory context only.

### Quality gates and delivery status
- Regression tests were rewritten to assert that the Original AI remains the only directional decision-maker, source failures fail closed, and the simulator is advisory only.
- This change is not considered delivered until the new branch passes `npm test` and syntax checks, then Render reports the deployment Live. The existing production service remains on `main-market` until those gates pass.
- No Xiaomi 11T physical-device test is implied by a successful server build. Validate API status, Mini App display, alert timing, sound, vibration, and 40-second signal hold on the handset after deployment.
- Any future change that lets historical analogue scores alter the Original AI decision must be separately backtested out-of-sample and documented; do not silently convert the assistant into a second decision engine.


### 2026-11-06 — True parallel execution for the Historical Assistant
- The active adapter now starts `src/historical-analogue-worker.js` in a Node Worker Thread, then evaluates the Original AI on the main thread while the assistant calculates independently.
- A SharedArrayBuffer/Atomics handoff returns the assistant result with a 5-second timeout. The assistant result is cached by closed-candle history signature and source mode, avoiding repeated worker creation for unchanged M1 history.
- Assistant metadata exposes `executionMode` (`PARALLEL_WORKER_THREAD`, `CACHED_WORKER_RESULT`, or a blocked/unavailable state) and measured worker time.
- Worker failure or insufficient analogue matches does not veto or replace the Original AI decision. Only the hard market-data freshness gate may force the top-level signal to STANDBY.
- The worker is computation-only: no network, API calls, broker actions, timers, or external side effects.


### 2026-11-06 — Data-quality gate hardening
- The active analyzer adapter validates at least 200 completed M1 candles, positive/consistent OHLC values, strictly increasing timestamps, latest-candle age <= 180 seconds, and either a fresh Streaming tick (<= 25 seconds) or an explicitly enabled fresh REST fallback.
- Any failed source/data-integrity gate forces top-level STANDBY before the Original AI decision can be exposed.
- A worker timeout or assistant calculation failure does not block a valid Original AI decision; it only marks the assistant unavailable. This keeps the assistant from becoming a second decision authority.


- CI rerun trigger after worker-thread/data-quality adapter update: 2026-11-06. Check latest GitHub Actions runs before merging or deploying.


### 2026-11-06 — Production deployment confirmation
- PR #23 was merged into `main-market`; merge commit: `014e4184d8debb844c5aef984ca11b86039f4ba9`.
- Render service `ai-signal-radar-main-market` deployed that commit successfully: deploy `dep-dbmh5e67bikc739u9330`, status `live`; Render build and deploy events both reported success.
- Startup log confirms the active process is listening on port 10000, Twelve Data API key is configured, and runtime config is `minimumClosedCandles: 200`, `historyCandles: 200`, REST refresh 180 seconds.
- GitHub Actions on the final implementation head `956b7696d852461d1a9bec16149677799ba9fc1a` passed both Main Market Checks and Main Market v2 Rewrite Checks. The test suite includes Original AI authority, worker-thread assistant, REST fallback, stale/malformed data, and signal enum checks.
- Existing Telegram Mini App/APK does not need a new binary for these backend changes. User-device validation is still pending: open the existing app, verify Twelve Data actually supplies fresh EUR/USD history/streaming, wait for 200 closed M1 candles to preload, and inspect CALL/PUT/STANDBY behavior plus alerts on the Xiaomi 11T.
- Important limitation: Historical Simulation currently reports advisory direction, sample share, match count and alignment. It does not alter the Original AI's CALL/PUT decision until a separate out-of-sample backtest justifies calibrated weighting. Do not describe the historical share as a win rate.


### 2026-11-06 — Decision Engine context injection and final deployment
- Follow-up PR #24 merged as `182a562c2ab20699971f06258192e1e774310473`.
- The active recovered `main-market/original-ai/engine/analyze-market.js` now separates `prepareMarket` (market context + strategy routing) and `finalizeMarket` (Original Decision Engine). The active `src/analyzer.js` starts the Historical Analogue worker, prepares Original AI context on the main thread while the worker runs, then passes the completed assistant summary into `finalizeMarket`.
- The active Original Decision Engine reads the advisory historical direction and exposes `assistantAlignment` / `assistantHistoricalDirection`. It does not change `MIN_SCORE`, strategy candidate scoring, volatility gates, S/R checks, or the final signal. The Original AI remains the sole CALL/PUT/STANDBY authority.
- Exact pre-integration source files are preserved as `main-market/original-ai/engine/analyze-market-original.js` and `decision-engine-original.js`; the rest of the recovered modular engine remains under `main-market/original-ai/`.
- PR #24 GitHub Actions passed both Main Market workflows. Render deployment `dep-dbmh6vvf3r2c73fqe440` for commit `182a562c2ab20699971f06258192e1e774310473` completed with status `live`; build and deploy events succeeded. Render build output recorded 27 tests passing and 0 failing.
- Runtime startup log confirms port 10000, Twelve Data API key configured, 200 closed candles required, 200 history candles loaded per REST request, and REST refresh interval 180 seconds.
- The app is deployed, but live EUR/USD tick/history reception and UI alerts still require an actual user session on the existing Telegram Mini App/APK. Do not claim handset validation until the user confirms it.
- Historical analogue remains advisory: its directional share is not a calibrated probability, and it does not alter the Original AI's decision score or direction. Any future weighting change requires out-of-sample backtesting first.


### 2026-11-06 — Pair scope consistency
- The Telegram Mini App pair selector is restricted to `EUR/USD`, matching `SYMBOLS=["EUR/USD"]` in server configuration. This prevents presenting unsupported pairs in a EUR/USD-only Main Market release.


### 2026-11-06 — Source-copy clarification and current code release
- Clarification to the initial recovery note: the recovered Original AI tree was first copied verbatim. During PR #24, the active `engine/analyze-market.js` and `engine/decision-engine.js` were extended only to prepare/finalize context and expose historical-assistant alignment diagnostics. Their exact pre-integration versions are retained as `analyze-market-original.js` and `decision-engine-original.js`. Scanner, indicators, strategy router, and strategy modules remain the recovered source.
- Regression parity compares the final signal against the exact original `decision-engine-original.js` under the same candle input; the historical assistant does not change score thresholds or signal rules.
- Current functional release commit `a72ac6fa2a9c2f90b4dfcae7367a7992ce7001d6` restricts the Mini App pair selector to EUR/USD and was deployed Live as `dep-dbmh7snf3r2c73fqf06g`; Render postinstall reported 27 tests passed, 0 failed.


## 2026-11-06 — Android APK direct-client architecture (supersedes older UI/auth notes)

- **Project usage: this project is used directly through the Android APK on the mobile phone only. Telegram is no longer used.** Any older historical notes in this handoff that describe a Telegram Mini App, bot menu, initData, or Telegram authentication are obsolete and must not be reintroduced.
- Active branch: `main-market`. Backend URL: `https://ai-signal-radar-main-market.onrender.com`.
- Architecture remains Original AI (the sole Decision Engine) working with Historical Simulation (separate advisory Worker Thread). The simulator never overrides Original AI decisions; data-quality gates remain fail-closed.
- Backend authentication is a dedicated Android client credential (`ANDROID_CLIENT_TOKEN`) exchanged at `POST /api/auth` for an expiring Bearer session. Never embed the server credential in the APK. Store it encrypted with Android Keystore; send it only over HTTPS. `/api/state` and `/api/control` require the expiring Bearer session.
- APK is a native Android WebView shell loading the same-origin HTTPS Main Market UI. This avoids cross-origin CORS for the APK and keeps the market engine server-side. Mobile UI polls authenticated state while the backend maintains its Twelve Data upstream stream.
- APK build workflow: `.github/workflows/android-apk.yml`; artifact path: `main-market/android/app/build/outputs/apk/debug/app-debug.apk`.
- Manual trading only; no broker order execution. Main Market EUR/USD M1, Twelve Data, non-OTC.
- Validate GitHub Actions, Render deployment, `/health`, authenticated device pairing, API state, real Twelve Data streaming and Xiaomi 11T installation separately. A successful APK build does not prove real-device or live-feed validation.


## 2026-11-06 — Twelve Data API Pool / Failover and Android package refresh

- Added `src/twelve-data-pool.js` for server-side API-key pool management. Configuration accepts `TWELVE_DATA_API_KEYS` as a JSON array or comma/semicolon/whitespace-separated list, individual `TWELVE_DATA_API_KEY_1` through `TWELVE_DATA_API_KEY_10`, and the legacy single `TWELVE_DATA_API_KEY` as a compatibility fallback.
- REST candle fetches now try available keys in rotation. Rate-limit/quota failures place the failing key into a 15-minute cooldown; auth/permission failures use a 60-minute cooldown; transient/provider failures use a 30-second cooldown. The next eligible key is tried automatically. Pair/plan/insufficient-history errors are not incorrectly treated as key failures.
- Streaming uses the current eligible key and rotates after provider auth/quota errors or connection errors. The first valid price tick marks that key healthy. No API key values are included in the health response, public state, or Android UI.
- `/health` and authenticated state now expose only safe pool metadata: configured count, available count, active key position, and rotation mode. The app displays API KEYS available/configured (for example, 10/10); it never displays the credentials themselves.
- Added tests for key-pool rotation, cooldown promotion, and REST quota failover. CI is the required verification gate; a commit is not considered deployed until the latest checks pass and Render is Live.
- Render configuration required: set `TWELVE_DATA_API_KEYS` to the 10 existing keys as a JSON array in the service's Environment (or use numbered variables). Keep `ANDROID_CLIENT_TOKEN` separate and preserve the existing token so paired devices do not need to be re-paired. Never place provider keys in source control or the APK.
- Android MainActivity already defaults to `https://ai-signal-radar-main-market.onrender.com/`. Bumped Android versionCode to 2 and versionName to 1.1.0 to produce a fresh package; this remains a WebView client that loads the live backend. The APK workflow must pass before providing an artifact link.
- Device authentication still requires the existing paired credential to be present in Android Keystore. A successful CI build does not prove physical Xiaomi 11T installation or live API streaming.


### Deployment verification — 2026-11-06
- Latest backend source commit: `7eb0180fb7d04813f988e9a2951d75b9cfa281c8`. GitHub Main Market Checks run #228 passed.
- Render successfully built and started the updated service after removing the last legacy single-key startup reference. Live `/health` now exposes `configuration.twelveDataApiPool`.
- Live health currently reports Android client auth configured, but API pool configuredCount=0 and availableCount=0. Therefore the failover code is deployed, but it is not yet operational against provider data until the 10 Twelve Data keys are entered in Render as `TWELVE_DATA_API_KEYS`.
- APK workflow run #50 succeeded for Android versionCode 2 / versionName 1.1.0. Artifact: `Kawasaki-Signal-Radar-APK`, SHA-256 of extracted APK: `613429cf6f6ca2244db2fe6d07244bf9167f57daac4ce3a2854d87ddcac226aa`. This is a CI-built debug APK; physical Xiaomi 11T installation remains unverified.
- Preserve the existing `ANDROID_CLIENT_TOKEN`; live health confirms it is already configured. The Android WebView default URL is the production Main Market URL. Existing device pairing token remains encrypted in app storage when the app is updated without clearing its data.


## 2026-11-06 — Append-only audit policy and Original AI branch inspection checkpoint

- Existing documentation and historical records are preserved; no existing report or project document is to be deleted as part of routine work.
- The repository contains dated historical notes that describe different architectures. In particular, older Telegram Mini App notes are superseded by later Android APK direct-client notes. Keep historical entries intact and append dated corrections instead of silently rewriting history.
- A detailed read-only source comparison and its limits are recorded in `ORIGINAL-AI-BRANCH-AUDIT-2026-11-06.md`.
- Mandatory for every future inspection/test/build/deploy/edit: record date/time and timezone, branch, commit SHA, scope, exact files/endpoints/workflows inspected, evidence, test results, and unresolved items. Classify each result as VERIFIED, FAILED, NOT TESTED, or INCONCLUSIVE.
- Before updating any existing document, fetch its latest content and SHA; preserve all content and append a dated entry. Never replace the complete handoff with a shortened summary. Do not delete any report, README, handoff, source, workflow, or branch unless the user explicitly names what to delete.
- After every material task, update this handoff and the audit record, commit the change, and report the commit SHA/URL plus what remains unverified.
- Next audit task: read-only runtime call-graph trace for Original AI vs Historical Assistant; resolve `MIN_SCORE=60` versus archived `THRESHOLD=64`; verify the advisory-only boundary and one-candle-on/one-candle-standby behavior. No source change is authorized by this note.


## 2026-11-06 — Original AI core simplified to two active engine files

- Branch: `main-market`. Scope: active Original AI engine only; Main Market data pipeline, source-quality gate, Historical Analogue worker, server, Android client, and deployment configuration were not intentionally changed.
- Replaced active `main-market/original-ai/engine/analyze-market.js` with a compatibility adapter that preserves the `prepareMarket` / `finalizeMarket` interface required by `src/analyzer.js`, while restoring the original prepare-context → route-strategy → decide flow.
- Replaced active `main-market/original-ai/engine/decision-engine.js` with the original standalone decision logic from `decision-engine-original.js` (MIN_SCORE=60; original volatility and support/resistance gates).
- Historical Analogue remains available as a separate advisory output. Its result is attached as `assistant` metadata with `role: ADVISORY_ONLY` and alignment information; it is not injected into the decision context and cannot influence CALL/PUT/STANDBY, score, or decision gates.
- The two `*-original.js` snapshots are retained for rollback/provenance; they are not active runtime modules. No scanner, indicator, strategy, Twelve Data, source gate, APK, or server files were deleted.
- VERIFIED by source review: active analyzer adapter still exports `prepareMarket` and `finalizeMarket`; active decision engine no longer contains assistant-dependent decision logic.
- NOT TESTED in this GitHub edit session: local `npm test`, build, CI workflows, Render deployment/live feed, APK build/install, and physical Xiaomi 11T behavior. Do not infer these from a successful source commit.


### Verification follow-up — 2026-11-06

- Compatibility follow-up commit: `3a05d984500cbbf3a1ba3022ff06653a9db69d01`. The analyzer adapter now retains legacy top-level `assistantAlignment` and `assistantHistoricalDirection` diagnostics for existing API/tests, while the Decision Engine remains independent of assistant input.
- GitHub Actions Main Market Checks run #233: `42164410306`, completed **success** for commit `3a05d984500cbbf3a1ba3022ff06653a9db69d01`. This supersedes the two immediately preceding failed runs (#231/#232), whose single failing assertion expected the legacy `assistantAlignment` diagnostic field.
- Scope of successful CI: Main Market Checks workflow. This is not proof of Render deployment, live Twelve Data streaming, APK build/install, or Xiaomi 11T behavior.
- Current source state: two active engine files carry the Original AI analysis/decision flow; Historical Analogue is metadata only. The `*-original.js` files remain as rollback copies.


## 2026-11-06 — Historical Analogue integrated as Original AI decision support

- Branch: `main-market`.
- User-approved behavior: the Historical Analogue model now supplies a validated secondary evidence check to the Original AI; Original AI remains the sole signal authority.
- Changed active runtime files:
  - `main-market/src/analyzer.js`: marks historical evidence decision-eligible only when live/fresh data is available, the directional share meets the 53% configured threshold, and at least 12 analogues were used.
  - `main-market/original-ai/engine/analyze-market.js`: passes only the validated direction/share/sample count into Original AI's market context.
  - `main-market/original-ai/engine/decision-engine.js`: uses the historical result as a conservative conflict check. A conflicting historical direction can hold a borderline Original AI candidate (score <80) at STANDBY; it cannot create a CALL/PUT or reverse the Original AI direction. Strong Original AI candidates (score >=80) retain authority and are marked as an override when conflicting. Existing volatility and support/resistance gates remain active.
- Assistant output role is now `ADVISORY_AND_SAFETY_CHECK`; `decisionReady` indicates whether historical evidence passed the minimum quality/sample gates. Historical directional share is not a calibrated win probability.
- Tests updated:
  - `main-market/test/analyzer.test.js` checks that historical evidence only blocks conflicting borderline candidates and never creates/flips a signal.
  - `main-market/test/rest-fallback.test.js` updated for the new assistant role.
- Commits:
  - `758193b3feb27bf1d21cd1ef73a68fc536ea4c0c` — decision engine safety check.
  - `3c7aa80080a956018c864050d87108ea22b007e2` — analyzer context bridge.
  - `8fda91959cc6db2f7d12cb45bdee152b7802c928` — validated historical readiness flag.
  - `48c82a7aff220ada7f648a4d10385e8a0b975444` — integration tests.
  - `929d3f3e7d2cd3d4dc8fc9f15a91c1439eb13200` — REST fallback test compatibility.
- CI run #237 (`42165434619`) failed because one existing REST fallback test still expected the old `ADVISORY_ONLY` label; the 2 new integration tests and all other tests passed. The assertion was updated in commit `929d3f3e7d2cd3d4dc8fc9f15a91c1439eb13200`; CI run #238 is the verification run and must be checked before claiming test success.
- NOT YET VERIFIED: CI run #238 outcome at time of this entry; Render deployment/live EUR/USD feed; APK build/install; physical Xiaomi 11T behavior; historical model's out-of-sample predictive value. The 53%/12-analogue eligibility and score-80 override are conservative engineering gates, not empirically optimized trading parameters.

### CI verification — historical assistant integration — 2026-11-06

- Main Market Checks run #238 (`42165482287`) completed **success** for commit `929d3f3e7d2cd3d4dc8fc9f15a91c1439eb13200`.
- Job `test` completed successfully: **33 tests passed, 0 failed**. This includes the new historical conflict/safety behavior and REST fallback compatibility.
- The handoff and audit append-only documentation were then updated in commits `97c6bfdc9929a9d1dffd14360d3b23b65bec0327` and `b906400bbe95931ea43bb3a17088787e8ecf6c4c`.
- CI verifies source/tests only. Render deployment, live EUR/USD streaming, APK build/install, and Xiaomi 11T runtime remain **NOT VERIFIED**.


## 2026-11-06 — Native Firebase Push and server-owned scanner implementation

- Timezone: Asia/Bangkok. Active branch: `main-market`. Source implementation through commit `9bc47b9617e31f539e18d372926af2eb0fca2360`.
- Firebase project/app already registered: project `ai-universal-signal-radar`, Android package `com.kawasaki.signalradar`, Firebase Android app ID `1:114251926094:android:e13a500afb0c7a8c6b511f`. The supplied client config is stored at `main-market/android/app/google-services.json`; it is not the Admin service-account credential.
- Android changes: Google Services plugin, Firebase Messaging SDK, versionCode 3 / versionName 1.2.0, notification permission/channel, topic subscription `main-market-signals`, and native CALL/PUT notification rendering with red/green accent and alert-ID deduplication.
- Backend changes: Firebase Admin sender in `main-market/src/push-notifications.js`; new CALL/PUT alert IDs dispatch a push to the shared topic. STANDBY is excluded. The Admin credential is read only from `FIREBASE_SERVICE_ACCOUNT_JSON`.
- Scanner lifecycle: removed automatic stop on WebSocket/HTTP client disconnect; server startup auto-starts EUR/USD monitoring unless `AUTO_START_MONITORING=false`. Explicit Stop remains available for the running process. This does not make a Free Render instance immune to platform sleep/suspension; keep-alive and live service health still require verification.
- Required Render configuration: set `FIREBASE_SERVICE_ACCOUNT_JSON` to the Firebase Admin service-account JSON as a secret. Never paste its private key into chat or commit it. Also confirm `TWELVE_DATA_API_KEYS` is populated; the prior health checkpoint reported zero configured keys.
- VERIFIED by source review: Android FCM code/config, server-side Admin sender, server-owned monitoring lifecycle, and syntax check command inclusion are committed.
- NOT YET VERIFIED: latest Render deployment terminal state, GitHub Actions APK artifact, Firebase Admin initialization, FCM delivery to a real device, Android 13+ notification permission, Xiaomi 11T background behavior, and live EUR/USD feed.


## 2026-11-06 — Render scanner startup fix and Android APK artifact verification

- Removed the final stale `httpLeaseUntil` assignment in `stop()`; before this fix the startup scanner failed with `httpLeaseUntil is not defined` despite Render showing the web service as Live.
- Fix commit: `e90a09a67ad2da626a3aaf521e8ef9c2004e1f06`.
- Render deploy `dep-dbmn9amc6qcc73ba6ha0` completed with status `live` on the configured Main Market service.
- Verified startup logs: `autoStartMonitoring: true`, 10 Twelve Data API keys configured, EUR/USD REST history loaded with 200 candles. Health endpoint returns `ok: true`, EUR/USD, 1min, pool configuredCount=10 / availableCount=10 / activeKeyNumber=1 / no last failure.
- Remaining runtime gap: logs confirm `firebaseAdminConfigured: false`; push sender correctly reports Firebase Admin is not configured. No real push can be delivered until Render secret `FIREBASE_SERVICE_ACCOUNT_JSON` is added.
- Android workflow run #60, run ID `42174756240`, commit `c1345adc1e4c83b092ecdd94d81b0d673d955117`: all steps succeeded including `Build debug APK` and `upload-artifact`. Artifact ID `13483311110`, artifact name `Kawasaki-Signal-Radar-APK`, 2,430,172-byte ZIP, expires 2026-12-06.
- Downloaded and inspected APK: `app-debug.apk`, 2,581,313 bytes, SHA-256 `b257826e634b5f3890cfe2cb33db8ddc380667e6b6f15f177ffa1795e3573d1d`; classes.dex set contains Firebase Messaging SDK, `MainActivity`, `RadarMessagingService`, topic `main-market-signals`, and channel `market_signals`. This is a debug build, not a production release-signed APK.
- Note: APK artifact commit predates the backend-only stale lease fix, but Android source was unchanged after that build. The server fix does not require a new APK build.
- Firebase Admin key was generated in a remote browser but could not be transferred securely to Render by browser automation. Do not treat it as configured. The user must create/download a key in their own browser and add its JSON as the Render secret; never paste the private key into chat.
- Not yet tested: actual device install, Android 13+ permission response, notification delivery, Xiaomi HyperOS background delivery, or long-running behavior on Render Free plan.


- Security cleanup: the one Firebase Admin key generated in the remote browser during the failed transfer attempt was revoked and verified absent from the service-account Keys page. No other key or IAM role was changed. The user should generate a fresh key locally only when ready to paste it directly into Render Environment.


## 2026-11-06 — Main Market Android candidate audit and fail-closed signal release

- Audit date: 2026-11-06. Main Market branch safety-gate source commit: `25053395c05797d4b07071323d4ab11c60e98b29`. The following handoff commit records verification only.
- Added `main-market/src/signal-release-gate.js` and `main-market/test/signal-release-gate.test.js`; updated `main-market/server.js`.
- The Main Market engine uses direct EUR/USD M1 OHLC data, the deterministic Original AI strategy/decision engine, and a historical-analogue worker. It is not a screenshot-vision model and has no configured visual perception adapter. The existing unit tests exercise rules and data gates but are not an independent out-of-sample predictive-performance evaluation.
- Added a hard server-side release gate. `SIGNAL_RELEASE_VALIDATED` is hard-coded false until an independent evaluation is completed and documented. While locked, every CALL/PUT candidate is converted to STANDBY, active/pre-alert state is cleared, push dispatch cannot receive a directional signal, and the health/snapshot metadata reports the lock. Do not unlock based on unit-test success alone.
- GitHub Actions Main Market Checks run `42177861681`, source commit `25053395c05797d4b07071323d4ab11c60e98b29`, job `127760404553`: completed successfully; 37 tests passed, 0 failed.
- Render service `ai-signal-radar-main-market` (free plan, branch `main-market`) deploy `dep-dbmnl8l494ic73a8lf1g` reached LIVE at `2026-11-06T07:00:00Z`, source commit `25053395c05797d4b07071323d4ab11c60e98b29`. Startup logs show `signalReleaseValidated: false`, Android client auth configured, 10 Twelve Data keys configured, auto-start enabled, and 200-candle history configured. The prior keep-alive workflow run `42176526544` received HTTP success and a health payload with `ok:true`, 200 history candles and 10 available keys; the new deploy's health route was not separately fetched through the browser tool.
- Render startup logs still show `firebaseAdminConfigured: false`; FCM background push delivery is not configured. No service-account private key is present in GitHub or APK.
- Current Main Market Android APK candidate: workflow `42174756240`, job `127750560760`, source commit `c1345adc1e4c83b092ecdd94d81b0d673d955117`, artifact `13483311110`. Artifact ZIP SHA-256 `78595be790fb8daeeeefd2295f9271e3f2edb3275c3a5cb597cb850112663b5e`; extracted `app-debug.apk` size 2,581,313 bytes; independently computed APK SHA-256 `b257826e634b5f3890cfe2cb33db8ddc380667e6b6f15f177ffa1795e3573d1d`.
- The Main Market APK is a native WebView shell for `https://ai-signal-radar-main-market.onrender.com/`, package `com.kawasaki.signalradar`, versionCode 3 / versionName 1.2.0. It stores the device credential encrypted with Android Keystore and uses `/api/auth`, `/api/state`, and `/api/control` with short-lived Bearer sessions. It includes FCM client code, but the server Admin credential is not configured. It does not use MediaProjection, ImageReader, JPEG encoding, or image upload; this is a direct market-data client, not the older OCR capture APK.
- Render request logs contained no observed `/api/auth`, `/api/state`, or `/api/control` calls in the checked interval. The 64-character device credential is configured server-side but is not embedded in the APK; the operator must provision it to the device through a secure channel. No credential value is copied into this repository or report.
- The older root `main` Android OCR APK workflow remains run `41786849036` on commit `386d0240bc13c83b9e45153a91557d0d75563cb9`; it sends OCR price JSON, not JPEG, and does not match the deployed Main Market API contract. Root `main` head at audit time was `c1da18900415fc6bd5e28e4e6c0ea8ba67540396`, whose latest commit adds a 10-minute Main Market health ping workflow.
- Delivery status: APK built and its bytes/hash verified; backend live and health/market-data startup observed; device authentication, physical Xiaomi 11T test, FCM delivery, and full device-to-backend validation remain unverified. No vision model or independent out-of-sample evaluation exists. Keep STANDBY. No paid service was created and no broker execution is enabled.


## 2026-11-06 — Android display name correction: Signal Radar PRO

- Timezone: Asia/Bangkok. Branch: `main-market`. Scope: Android launcher/app display name only; package identity and Firebase registration intentionally unchanged.
- User confirmed the correct installed product name is **Signal Radar PRO**, not “Kawasaki Signal Radar”.
- Updated `main-market/android/app/src/main/AndroidManifest.xml` application label to `Signal Radar PRO`.
- Updated `main-market/android/settings.gradle` Gradle root project display name to `SignalRadarPRO`.
- Intentionally preserved `applicationId` and Android `namespace` as `com.kawasaki.signalradar`, and preserved Firebase Android package registration in `google-services.json`. This stable package ID is the critical identity for installing an update over the existing app; changing it would create a separate app and prevent in-place update.
- Preserved versionCode 3 / versionName 1.2.0 pending a verified newer build. The old APK will not change its displayed name; the newly built APK must be installed as an update.
- Commits: manifest label `e69558fb7041fa622929ab0db5e0312488efe6d6`; Gradle project name `118237af40bc7008cbb9f04a0af29c363dca2835`.
- VERIFIED by source inspection/edit: display name changed; package/applicationId and Firebase package match remain unchanged.
- NOT YET VERIFIED: Android workflow triggered by these commits, fresh APK artifact, signature compatibility with the APK already installed on the user's phone, installation/update on Xiaomi 11T, and launcher label after install. A debug APK can update only an existing install signed with the same debug signing key.


## 2026-11-06 — Original AI candidate release and REST candle fallback correction

- Removed the hard-coded server-side CALL/PUT-to-STANDBY release lock. The validation flag now reports that out-of-sample validation is not complete; it no longer suppresses genuine Original AI candidates.
- Original AI remains the only signal authority. Existing decision thresholds, regime checks, momentum confirmation, support/resistance checks, historical-analogue conflict guard, closed-candle requirements, and freshness/data-quality checks remain active. No signal is fabricated or forced.
- Fixed REST fallback selection: when 200 closed M1 candles are loaded and the Streaming tick is absent/stale, the analyzer may use REST candles only while the latest closed candle remains within the configured 180-second freshness window. This avoids waiting for the Streaming status enum to become ERROR/TIMEOUT before evaluating valid REST history.
- UI now discloses that output is a rule-based manual candidate and has not completed independent out-of-sample validation. No profitability claim is made; broker execution remains disabled.
- Android version bumped to 1.3.0 / versionCode 4 to trigger a fresh APK build. APK build, test results, Render deployment, and device test remain pending until verified.


## 2026-11-06 — APK 1.3.0 and live Main Market verification

- APK: GitHub Actions Android APK Build #65, run `42184754823`, job `127782329688`, source commit `242c90893e9398486b084d2b699e641420cb4648`, artifact ID `13486902746` (`Kawasaki-Signal-Radar-APK`). Build completed successfully.
- Downloaded and extracted the artifact ZIP. Actual `app-debug.apk` size: 2,579,264 bytes. SHA-256: `23083d7f8b219028fe1f5b9d74025883f217e793f293c867918c77249cc2cb87`. Android version: 1.3.0 / versionCode 4; package `com.kawasaki.signalradar`.
- Android MainActivity opens `/signal`; this route was updated to a compact dark UI with green CALL, red PUT, gray STANDBY, price, market regime, closed-candle count, data age, next-candle/signal-expiry timers, reason/evidence and explicit rule-based/manual-only validation disclosure.
- Latest Render deploy at this checkpoint: `dep-dbmokrrfnrrc73a0fs30`, commit `548e0dd2f48e5395818a566721064dd0639d0c18`, status LIVE. Render postinstall: 36 tests passed, 0 failed; build successful.
- Live `/health` verified `ok:true`, 10/10 Twelve Data keys available, EUR/USD 1-minute, 200-candle history, Streaming not required for signal calculation, REST fallback enabled, `signalRuntimeLock:false`, and status `RULE_BASED_MANUAL_ONLY_NOT_OOS_VALIDATED`.
- Live `/api/public/signal` verified real streaming data and 200 closed candles. At the check time Original AI output was STANDBY, regime UNCLEAR, reason `Conflicting or weak market evidence`; this is a genuine market decision, not the removed technical release lock.
- Browser test of `/signal` confirmed API ONLINE, price 1.11836, 201/200 closed candles, regime UNCLEAR, and the gray STANDBY panel with the real analyzer reason. This is a server/browser test, not a physical Xiaomi 11T device test.
- Independent out-of-sample validation remains incomplete. Signals are transparent rule-based manual decision support, not a proven profitable strategy. No broker execution is enabled. Device installation and on-device alert behavior remain to be tested.


## 2026-11-06 — Colored background CALL/PUT push notification implementation

- Android app already had Firebase Messaging topic subscription (`main-market-signals`) and `RadarMessagingService`; backend already called `sendSignalPush` only when a new per-candle CALL/PUT alert ID is created. STANDBY is not pushed.
- Updated Android notification channel to `market_signal_alerts_v2` (new ID so Android does not retain the old channel's immutable settings), high importance, default sound and vibration.
- Added monochrome small status-bar notification icon `android/app/src/main/res/drawable/ic_stat_signal.xml`, set Firebase default notification channel/icon metadata, and included icon + green/red color in the FCM Android notification payload.
- Foreground message handler now creates a colored CALL/PUT notification and tapping it opens MainActivity. When app is backgrounded or closed normally, FCM notification payload is displayed by Android; no floating window, overlay permission, or open WebView is required.
- Bumped Android version to 1.4.0 / versionCode 5. GitHub Actions Android APK workflow triggers from Android path changes on branch main-market.
- Firebase Android project config exists in repository for package `com.kawasaki.signalradar`, project ID `ai-universal-signal-radar`. Backend sender still requires Render `FIREBASE_SERVICE_ACCOUNT_JSON`; no secret value was read or changed. Verify Render startup log says firebaseAdminConfigured=true and confirm `[push] signal notification sent` after a genuine new CALL/PUT.
- User must grant Android 13+ notification permission and ensure HyperOS allows notifications/background data and does not restrict the app's battery/autostart behavior. Android force-stop prevents FCM delivery until app is launched again; no app can guarantee delivery while force-stopped or offline.
- Build, live push delivery, background/closed-app delivery, and physical Xiaomi 11T testing are pending until verified. Do not claim a push has been delivered until an actual device test confirms it.
- No broker execution; only genuine Original AI CALL/PUT candidates are eligible for push. No STANDBY push and no fabricated signals.


### 2026-11-06 — Android APK 1.4.0 build and Firebase sender blocker

- Android APK workflow Build #71 succeeded: run `42192241783`, job `127806819439`, commit `209a2697aa8a7d7ddbb7fdf9133232ab9fd65445`. Gradle `assembleDebug` and `upload-artifact` both completed successfully.
- Artifact ID `13490287784`, name `Kawasaki-Signal-Radar-APK`, size 2,428,975 bytes (ZIP); extracted APK size 2,580,271 bytes. SHA-256 of extracted APK: `dd0269f6b4f82552dfee6c32dc5d2c66d3586df946bd6df45da27d21cea39e56`.
- Android version source: 1.4.0 / versionCode 5. The APK is available as `MainMarket-Radar-v1.4.0.apk` in the task's generated file output.
- Android source checks in Main Market Checks #278 (commit c218f41) and #277 (commit 209a269) completed successfully. Render deployment for push payload changes at commit `c218f411c964cd63d2850c9031b628500e64d5f0` reached LIVE as deploy `dep-dbmpg547j7js73bevf70`; a later docs-only handoff commit was updating at the last poll.
- CRITICAL blocker: Render startup log at 2026-11-06T09:05:36Z reports `firebaseAdminConfigured: false`; logs also previously showed `[push] Firebase Admin is not configured`. Therefore backend cannot yet send FCM, even though Android APK, Firebase client config, topic subscription and notification UI are built. Do not claim end-to-end push is live.
- Required external step: set Render environment variable `FIREBASE_SERVICE_ACCOUNT_JSON` to the Firebase Admin SDK service-account JSON in Render Dashboard (Environment) and redeploy. Do not commit or paste private key into GitHub. Once set, verify startup log `firebaseAdminConfigured: true` and a successful `[push] signal notification sent` log for a genuine new CALL/PUT.
- After setting server credentials, install APK 1.4.0, grant Android notification permission, open it once to subscribe to topic, then test background delivery. Xiaomi HyperOS battery/autostart restrictions may delay notifications; app force-stop/offline conditions prevent guaranteed delivery.
- Physical device notification delivery has not yet been tested. No floating window or screen-overlay permission is used.


## 2026-11-06 — APK 1.5.0 control dashboard implementation

- Added `/control` route and `public/control.html` to match the requested control-screen layout: per-slot API status list (no credential values), Future Projection panel explicitly marked as simulation-only/not market data, SYSTEM ON/OFF, sound and vibration toggles with test buttons, editable Render URL, and background-monitoring note.
- `src/twelve-data-pool.js` now exposes safe `keyStates` per configured slot: ACTIVE, READY or COOLDOWN, available flag, cooldown remaining and failure count. No API key material is exposed. Public signal response now includes sanitized `apiPool` state.
- Android MainActivity now opens `/control`, supports saved HTTPS server URL and saved device token via a JavaScript bridge, and exposes persisted sound/vibration preferences plus test sound/vibration actions.
- Added `RadarPushService` and registered it in AndroidManifest. It displays only CALL/PUT, deduplicates by alertId, colors notifications green/red, and selects one of four Android notification channels based on sound/vibration preferences.
- Added `src/push-notifications-v2.js` and switched server import to data-only high-priority FCM. This is required so Android service can respect the in-app sound/vibration toggles instead of the OS automatically displaying a fixed notification payload.
- Android app version bumped to 1.5.0 / versionCode 6. Workflow should run on `main-market` changes under `main-market/android/**`.
- Device control actions still require the configured `ANDROID_CLIENT_TOKEN`; first launch prompts once for this access token if none is saved. This avoids exposing an unauthenticated public start/stop endpoint.
- Future Projection card currently states that no verified projection is available; it does not fabricate OHLC values. Hooking up the existing Historical Simulation output remains separate work.
- Pending verification: Render deploy, unit tests, Android build artifact, install/device UI, notification permission and background CALL/PUT delivery. Do not claim these until verified.
- Firebase Admin backend still requires Render `FIREBASE_SERVICE_ACCOUNT_JSON`. Without it, push delivery is not available regardless of APK build.


### 2026-11-06 — APK 1.5.0 build and live deployment verification

- Android APK Build #75 succeeded: run `42193779490`, job `127811856045`, source commit `c5243dd8fc7e239172941436b07eecea93669054`. Gradle assembleDebug and artifact upload completed.
- Artifact ID `13491017215`, ZIP size 2,432,176 bytes; extracted `app-debug.apk` size 2,583,454 bytes. SHA-256: `0f03f26fe253fc0beddbec2eb624a1e19f1c043a9dcdeb47d4e45a6339d4701f`. Local verified copy: `/mnt/data/MainMarket-Radar-v1.5.0.apk`.
- Main Market Checks for source commit c5243dd completed successfully (run `42193779501`, npm install + npm test).
- Render latest deploy at checkpoint is LIVE: `dep-dbmplpd494ic73aa135g`, commit `d60ec9e179baf04104455f598bb9db4597638c69`.
- Live `/control` route responds with the requested dashboard structure. Live `/api/public/signal` returned API ONLINE, monitoring true, EUR/USD streaming supported, 201 closed candles, and safe per-slot statuses for 10/10 configured keys (Key #1 ACTIVE, #2–#10 READY); no API credential values are exposed.
- At the live API check, actual market state was PUT / DOWNTREND at price 1.11747. This is a time-specific live observation and not a guarantee or backtest result.
- Render logs continue to report `firebaseAdminConfigured: false`; end-to-end FCM background delivery is not yet available until `FIREBASE_SERVICE_ACCOUNT_JSON` is set securely in Render. Do not claim push delivery verified.
- Control page's Future Projection panel currently explicitly says no verified projection is available; it does not invent OHLC values. Connecting real Historical Simulation output is pending.
- No physical Xiaomi 11T installation/device test has been performed. Notification permission, app background delivery, and user toggle behavior need device verification.


## 2026-11-06 — Android zero-configuration polling APK 1.6.0

- Branch: `main-market`; implementation commit: `6404cc0d2700a5bef56b5d7cfe77fa6be696625d`.
- Replaced the Android control page with a compact zero-configuration dashboard. Render host is fixed in the app; no URL or device-token entry is shown. The dashboard reads `/api/public/signal`, displays the sanitized API pool states for up to ten configured slots, signal, price, timestamp and Original AI reason.
- Added `RadarPollingService`, an Android dataSync foreground service started at app launch, polling `/api/public/signal` every 15 seconds. It keeps running when the activity is dismissed (subject to Android/HyperOS limits), supports local SYSTEM ON/OFF and sound/vibration preferences, and emits deduplicated CALL/PUT notifications only. STANDBY is silent.
- Added INTERNET, ACCESS_NETWORK_STATE, VIBRATE, WAKE_LOCK, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC and POST_NOTIFICATIONS permissions. Existing FCM client subscription remains in place.
- Android APK Build #78 succeeded: GitHub Actions run `42202832053`, job `127842085312`, source commit above. Gradle Build debug APK and upload-artifact steps both completed successfully.
- Artifact ID `13495601608`, name `Kawasaki-Signal-Radar-APK`, ZIP size 2,435,641 bytes, expires 2026-12-06. Extracted `app-debug.apk` size 2,587,133 bytes; SHA-256 `bdcf6d22797a5ebfbf452e92ade6c4ffda45371f4e4219f24616990f3a3463c8`.
- Android version 1.6.0 / versionCode 8; package identity remains `com.kawasaki.signalradar` to preserve update compatibility (debug signing key compatibility still must be tested on device).
- Limitations: Android 15 limits dataSync foreground services to six cumulative hours per 24-hour period. This is not guaranteed perpetual polling. FCM remains the preferred always-on delivery path, but backend Firebase Admin was previously observed as unconfigured. Android 13+ notification permission and Xiaomi HyperOS autostart/battery settings are required. Force-stop/offline states prevent guaranteed delivery.
- Verified: source committed, CI build succeeded, artifact downloaded and extracted, APK SHA-256 computed. Not verified: physical Xiaomi 11T installation/update, notification permission behavior, live background polling, HyperOS long-running behavior, or actual CALL/PUT alert delivery. No profitability/OOS validation claim; manual decision support only, no broker execution.


## 2026-11-06 — Strategy threshold tuning and dynamic Android notification badges

- User explicitly approved implementation on branch `main-market`.
- Backend changes:
  - `main-market/original-ai/engine/decision-engine.js`: `MIN_SCORE` lowered from 60 to 40; strong-trend momentum ADX threshold aligned from 20 to 18.
  - `main-market/original-ai/strategies/trend-continuation.js`: candidate eligibility lowered from score 60 to 40; existing ADX evidence threshold remains 18.
  - `main-market/original-ai/scanner/trend-scanner.js`: UPTREND/DOWNTREND regime ADX threshold lowered from 20 to 18.
  - Historical conflict protection (opposing direction blocks candidates below 80), volatility blocks (>2.8 hard block; >2.2 without strong momentum), data freshness, 200-candle requirements, and other safety gates remain unchanged.
  - `main-market/src/push-notifications-v2.js`: FCM data payload now includes `signalBadge`, `signalColor`, and `notificationTag`; CALL green `#16A34A`, PUT red `#DC2626`. STANDBY remains intentionally silent and is not sent as a push alert.
- Android changes:
  - `RadarPollingService.java` now updates the ongoing foreground notification with CALL/PUT/STANDBY title, color and a generated colored large-icon badge (green up arrow, red down arrow, gray standby dash); signal alerts also use a stable dynamic notification tag and matching large icon.
  - `RadarPushService.java` reads backend badge/color/tag fields with safe color fallbacks and renders a matching large-icon badge; it continues to ignore STANDBY pushes.
  - Android package/application ID remains `com.kawasaki.signalradar`; version bumped from 1.6.0/versionCode 8 to 1.7.0/versionCode 9 to enable an in-place update where signing keys match.
- Commits in order: `996f4d6876025e8ae1bf310ea26a37ddb4da9cb1`, `ac9aff6aa1b17e4a085af8b2869356d4c8636151`, `66f10ff1f95b93e2bc1824ebd25e9eae29ff728a`, `6dc2c71f3e7e47c1d7bc2f366913a660b258f0db`, `1b8b327297998ca5bd3cd44d2069cc35a8fb3c84`, `18c17db80255e18ed52514e4e754766a82915d0b`, `8a12a3835f7581d185578c62ee2a3e3211a9413a`.
- Verification still required: Main Market unit tests, Android Gradle assembleDebug, artifact download and APK hash verification, Render deployment and live health check, physical Xiaomi/HyperOS notification rendering and background delivery. Do not claim any of these until observed.
- Android status-bar small icons remain subject to Android's monochrome system rendering; the colored large-icon badge and notification accent provide the distinct visual cue in the notification shade. The persistent foreground notification carries the live signal state.
- Existing operational blocker remains: Render previously reported `firebaseAdminConfigured:false`; server-side FCM delivery requires `FIREBASE_SERVICE_ACCOUNT_JSON` to be configured securely in Render. Local Android polling/foreground notification state is independent of FCM, subject to OS background execution limits.
- Strategy thresholds are rule tuning only, not evidence of predictive edge. Out-of-sample validation is incomplete; manual decision support only; no broker execution.


### Verification results — strategy tuning / APK 1.7.0

- Main Market Checks run `42206695040` on commit `de81bc401d623c6c1cf88674486eb24c244d2546`: success; `npm install` and `npm test` succeeded; 38 tests passed, 0 failed.
- Android APK Build run `42206545984` on commit `8a12a3835f7581d185578c62ee2a3e3211a9413a`: success; Gradle `assembleDebug` and artifact upload succeeded. Artifact ID `13496429257`, expires 2026-12-06; ZIP size 2,437,221 bytes; extracted `app-debug.apk` size 2,588,508 bytes; APK SHA-256 `c71d7833705abcdb0347b23e2f76eee21024c72da30600498fe9fea4cd5c84d1`; ZIP SHA-256 `1785804cd553620e607591e009e165a30b7ec777beac2b3484cb5c35c0b10fde`.
- Render deploy `dep-dbmr5knavr4c7392uogg` reached LIVE on commit `de81bc401d623c6c1cf88674486eb24c244d2546` at 2026-11-06T10:59:06Z. Live `/health` returned `ok:true`, runtime signal lock false, Android client auth configured, 10/10 Twelve Data keys available, 200-candle requirement, REST fallback enabled. Live `/api/public/signal` check at 2026-11-06T10:59:38Z showed API ONLINE, streaming, 200 closed candles, and a then-active PUT/DOWNTREND state; this is a momentary observation only.
- Render startup still reports `firebaseAdminConfigured:false` and `[push] Firebase Admin is not configured`. FCM server push delivery is therefore NOT operational until the service-account JSON is securely configured in Render. Android local foreground polling and colored persistent status notification are independent of FCM, subject to Android/HyperOS background limits.
- APK artifact downloaded and extracted in the build environment; SHA-256 independently calculated. Physical installation/update, debug signing-key compatibility, Xiaomi 11T visual rendering, and real background notification delivery remain unverified.
- Latest deliverable: Signal Radar PRO v1.7.0, versionCode 9, package `com.kawasaki.signalradar`. The Android small status-bar icon remains subject to Android monochrome rendering; green/red/gray large-icon badges and notification accent are shown in the notification shade.


## 2026-11-06 — Pure Original AI and Android notification channel V2 implementation

- User approved direct implementation on branch `main-market`; branch `main` remains untouched.
- Backend commits:
  - `a1a16faddd3fe6e4da5fd97c43d3e5c52b9eae1a`: replaced `main-market/src/analyzer.js` worker orchestration with source/data-quality validation followed by the Original AI prepare/finalize pipeline. No historical worker is imported, created, awaited, cached, or consulted.
  - `cd02af22aedc3cc88684ee89e7adb787b4f9cfc4`: removed historical assistant metadata/injection from `original-ai/engine/analyze-market.js`; legacy second argument is ignored.
  - `a3b817aace3a5599316530407d928a9dfcf97684`: removed historical-direction conflict blocking from the active decision engine. MIN_SCORE remains 40, ADX threshold remains 18, volatility ratio blocks remain >2.8 hard and >2.2 without strong momentum; support/resistance and UNCLEAR guards remain.
  - `dbee53dd5c2c9e87be0e460e37a72b220401b3ee`: rewrote analyzer tests for direct Original AI ownership, score/ADX/volatility gates, freshness and candle validation.
  - `2f5409a42cc1942675a2b358e24efad9cb6fe875`: health metadata reports ORIGINAL_AI_ONLY and historical worker BYPASSED.
- Android commits:
  - `fa851cb3b65c677aca3efe3951645de75b85383b`: polling notifications use versioned V2 sound/vibration channel IDs, color-coded CALL/PUT/standby ongoing badge, and non-auto-cancel signal tray notifications.
  - `43bc37d3528d96c4299196501f7d0a48c253d25a`: FCM handler uses the same V2 channels and persistent CALL/PUT notification presentation.
  - `ea01017eb37367ef280fc9fb31cc15fbb5bc675f`: creates all four V2 notification channels at HIGH importance with native sound/vibration settings.
  - `de7a6623608b1038302ea045d08759172602d151`: Firebase default channel metadata now points to `signal_sv_v2`.
  - `84ce896d5c562b4d2c2857b2458c181b8ea53e30`: APK version 1.8.0 / versionCode 10; package ID unchanged.
- Important platform behavior: Android controls the exact Heads-up banner duration; app code cannot guarantee a banner remains expanded for 10 seconds. Signal notifications are non-auto-cancel and remain in the notification tray until dismissed. Channel sound/vibration may still be overridden by user OS settings, DND, notification permission, or HyperOS restrictions.
- FCM server credentials remain unconfigured in the last verified checkpoint. Do not add service-account JSON to Git. Set `FIREBASE_SERVICE_ACCOUNT_JSON` through the Render service's Environment secret interface only; user must supply/import the private service-account JSON through that secure UI. No private key is present in this handoff.
- Build/test/deploy/device verification is pending for the commits above. Record exact CI run, APK artifact/hash, Render deploy result, and device test separately after verification.


### Final verification — Signal Radar PRO v1.8.0

- Final branch HEAD for this batch: `d7b92db4f5858235bc60f245cf82fac4c2d719db`.
- GitHub Main Market Checks run `42211234170`: SUCCESS; `npm install` and `npm test` both passed. Render build logs for the successful backend deploy show 38 tests passed / 0 failed.
- Render deploy `dep-dbmrmplfbbac73bjdgs0`: LIVE on branch `main-market`, source commit `d7b92db4f5858235bc60f245cf82fac4c2d719db`; application startup confirmed at port 10000.
- GitHub Actions APK run `42211333061`: SUCCESS. Workflow `.github/workflows/android-main-market.yml`, job `127870411956`; Gradle ` :app:assembleDebug `, APK existence check, SHA-256 generation, and artifact upload all succeeded.
- APK: Signal Radar PRO v1.8.0, versionCode 10, applicationId `com.kawasaki.signalradar`.
- Artifact ID `13498384695`, artifact name `signal-radar-pro-main-market-debug-apk`, expires 2026-11-20.
- Extracted APK size: 2,588,462 bytes. APK SHA-256: `be66208d3f0b66147f0205e8ce57f883bb5736beb5b5c89b137b075a55cc3f6a`. Build ZIP SHA-256: `372eb686226b82ee3b039d6ed1f3568956f3b23745e80a8f5b903f3883974bf4`.
- The downloaded build artifact was extracted and its APK checksum independently matched the SHA256SUMS.txt included in the artifact.
- Render startup log at 2026-11-06T11:36:00Z still reports `firebaseAdminConfigured: false`. FCM server push is not enabled. Configure `FIREBASE_SERVICE_ACCOUNT_JSON` as a Render Environment secret using the Firebase service-account JSON; do not commit it or paste the private key into chat. After setting, redeploy and verify startup reports true and a genuine new CALL/PUT logs successful push delivery.
- Android channel V2 code and APK are built, but actual Xiaomi 11T install, update-signature compatibility, notification permission, native sound/vibration, tray persistence, heads-up presentation and background FCM delivery have not been device-tested. Android controls exact heads-up display duration; app keeps signal notifications in the tray until dismissed but cannot force a 10-second expanded banner.
- No out-of-sample predictive validation, profitability claim, or broker execution is implied. Manual signal decision support only.


## 2026-11-06 — First-step relaxation of Original AI market regime scanner

- User approved a cautious first reduction in the minimum trend-classification threshold, prioritizing more usable opportunities without turning weak/conflicting evidence into directional signals.
- Updated `main-market/original-ai/scanner/trend-scanner.js`:
  - Trend ADX minimum lowered from 18 to 16 (exported as `MIN_TREND_ADX`).
  - Trend regime now requires at least 2 of 3 EMA relationships (EMA9/21, EMA21/50, EMA50/200) to align, plus matching directional DI. The prior scanner required all 3 EMA relationships.
  - Reversal classification still requires the prior full EMA alignment plus structure break and momentum shift.
  - Sideway classification remains ADX below 18 with compressed EMA spread.
  - 200 closed-candle minimum, finite-indicator validation, DI direction confirmation, volatility gates in the decision engine, strategy entry evidence, freshness/API gates and STANDBY fail-closed behavior remain unchanged.
  - Scanner reports the actual EMA alignment count in indicator output and its regime reason.
- Added boundary coverage to `main-market/test/original-ai-thresholds.test.js`: ADX 16 + 2/3 EMA alignment + matching DI accepts trend; ADX below 16, only 1/3 alignment, or opposing DI remains unclassified.
- Commits:
  - `7545e18eb691e4ca8e2081da546a860b31d330b7` — scanner adjustment.
  - `77acb5691d193cd6e9273a8cff05a771fc80ca53` — threshold boundary tests.
- This is a rule-classification relaxation, not proof of accuracy or profitability. Existing 40-point candidate threshold and entry confirmations are unchanged. OOS validation remains outstanding; manual decision support only.
- Verification at 2026-11-06T12:23Z: GitHub Actions check `test` for test commit `77acb5691d193cd6e9273a8cff05a771fc80ca53` completed SUCCESS. Render scanner commit `7545e18eb691e4ca8e2081da546a860b31d330b7` reached LIVE. Live `/health` returned ok=true, signalRuntimeLock=false, Firebase Admin configured=true, Twelve Data pool 10/10 available, and 200-candle requirement. Live `/api/public/signal` returned API ONLINE / STREAMING, 201 closed candles, and regime SIDEWAY with STANDBY because no confirmed range-boundary entry existed. The later test commit deploy was still update_in_progress and the handoff-doc commit was queued at the last Render poll; verify final auto-deploy status separately. This live observation demonstrates the scanner now classifies the current market as SIDEWAY instead of UNCLEAR; it does not establish predictive accuracy or guarantee CALL/PUT.


## 2026-11-06 — Second-stage signal threshold tuning (user-approved)

- User requested minimum decision score 35 (from 40) and trend-regime ADX threshold 14 (from 16), while retaining trend confirmation and volatility protections.
- Updated:
  - `main-market/original-ai/engine/decision-engine.js`: `MIN_SCORE = 35`.
  - `main-market/original-ai/scanner/trend-scanner.js`: `MIN_TREND_ADX = 14`; trend classification still requires at least 2/3 EMA relationships and matching DI direction.
  - `main-market/test/original-ai-thresholds.test.js`: boundary tests for score 35/34 and ADX 14 / below 14 in both directions.
  - `main-market/test/analyzer.test.js`: decision threshold test updated to score 35; strong-trend momentum still requires ADX 18.
- Deliberately unchanged:
  - `analyze-market.js` remains a thin orchestration wrapper; the actual thresholds are owned by decision-engine and trend-scanner, so no unrelated rewrite was made there.
  - Strong trend momentum confirmation remains ADX 18 with matching DI, MACD and RSI.
  - Trend-continuation entry evidence and candle/pullback confirmation remain unchanged; the trend strategy still requires its independent confirmation condition.
  - Sideway entries still require a confirmed support bounce or resistance rejection. A weak sideway candidate (score 32) remains below MIN_SCORE 35 and therefore STANDBY.
  - Volatility blocks remain >2.8 hard block and >2.2 without strong momentum; 200 closed-candle, source freshness, indicator completeness and fail-closed gates remain.
- Important interpretation: MIN_SCORE 35 relaxes the final decision gate, but current strategy scores are discrete and not every strategy produces a 35-point candidate. This change does not manufacture entries or make an unconfirmed range boundary tradable.
- Commits:
  - `2d22749e3442e754d009fffd05ecd31109b0e1de` — decision score threshold.
  - `22f1a3174d58fe13955e7d486da546c70f61c378` — trend scanner ADX threshold.
  - `6cb1c5dd5815f8f3f02a371e2f8531fc67b1d56e` — threshold test updates.
  - `b1c96628958e5905e775bd078c4ed5e40fcff949` — analyzer safety tests.
  - `6562eb44559dbd346b43ac5b0cbe441f93523d33` — exact ADX 14 boundary fixtures.
- GitHub Actions test for latest source commit was queued at the last check; Render auto-deploy status and live health/streaming verification are pending. Record only confirmed outcomes after polling.
- This remains rule-based manual decision support, not validated predictive accuracy or profitability. No broker execution.


### Verification checkpoint — second-stage tuning (2026-11-06 12:31 UTC)

- GitHub Actions Main Market `test` check for commit `6562eb44559dbd346b43ac5b0cbe441f93523d33`: completed SUCCESS.
- Render deploy for source/test commit `b1c96628958e5905e775bd078c4ed5e40fcff949`: status LIVE (`dep-dbmsgkkq5q8c7399afd0`). This deploy includes the score 35 decision engine, ADX 14 scanner and updated threshold tests.
- Live `/health`: `ok:true`; service main-market; EUR/USD / 1min; Original AI only; signal runtime lock false; Firebase Admin configured; Twelve Data API pool 10/10 available; 200 closed-candle requirement retained.
- Live `/api/public/signal`: `ok:true`; API ONLINE; dataMode STREAMING; tickAgeSeconds 1 at the latest check; 200 closed candles; monitoring true. A currently held PUT/DOWNTREND signal was being retained within its configured 40-second hold window. This is a momentary runtime observation, not evidence that the new thresholds alone generated it.
- Render log lines were not directly inspected in this checkpoint; streaming was verified from the live signal endpoint fields. Do not claim direct log inspection.
- Documentation-only handoff commit `715748c47a0fd66764180ed3279ddeae34fb76f2` was queued for auto-deploy at the last poll; it does not alter runtime code. Source code deploy above is LIVE.
- Threshold tuning is rule-based only; no OOS predictive accuracy or profitability claim. Manual decision support only; no broker execution.


## Android Signal Radar PRO alert UX and notification update — 2026-11-06

- Scope: Android APK source under `main-market/android`, branch `main-market`; backend signal logic and Main branch are not changed.
- APK version set to 1.9.0 / versionCode 11 in commit `1d4f94766cd0b44acef011b792b005606dd7099f`.
- Commit `7e7311a7b02371a377f5f7b8b8b8eede47bc05f9`: MainActivity now registers its visible foreground instance and can show a custom in-app CALL/PUT dialog. CALL uses a green upward motif; PUT uses a red downward motif. The card has a dark glass-style gradient, large direction text, animated fade/scale entrance, and a pulsing colored border. Animation is confined to the dialog card and is cancelled on dismissal.
- Commit `ebe1ec0ebe7e0affb505b5a11d7f2d9e531ed354`: the 15-second polling receiver dispatches the same dialog while the Activity is visible and continues to publish a high-importance notification for background delivery.
- Commit `756826c15309b7c380c583fb241e07c5960ac07b`: FCM data messages dispatch the same in-app dialog when the Activity is visible and retain the native notification path when backgrounded.
- Commit `f85ec784db588d96e2fe9bc3089b6177fc3157b8`: manifest default FCM channel moved to `signal_sv_v3`.
- Alert channels were versioned from `*_v2` to `*_v3` because Android notification-channel sound/vibration settings are immutable after channel creation. New channels use IMPORTANCE_HIGH, default notification sound, public lock-screen visibility and the CALL/PUT vibration pattern `[0,180,70,180,70,320]`. The app cannot force volume above the user's system notification volume or bypass Do Not Disturb; channel-level user settings and Xiaomi HyperOS policies remain authoritative.
- Important delivery boundary: custom animated dialog appears only while Signal Radar PRO is foreground/visible. Android background-activity launch restrictions prohibit silently opening this dialog over another app. In the background the app relies on high-priority heads-up/system notifications; heads-up display depends on Android channel settings, notification permission, DND, and Xiaomi HyperOS policy. No overlay permission or DND bypass is requested or silently enabled.
- Xiaomi 11T device validation is still pending. User may need to allow notifications, enable the new Signal Radar PRO v3 channel sound/vibration, permit Autostart/background operation, and set battery mode to unrestricted. Do not claim physical-device playback, haptics, or overlay testing without a real device test.
- GitHub Actions APK build was triggered by source pushes; at documentation update time, the Main Market APK workflow was still running. Record the final run conclusion, artifact ID/download URL, and SHA-256 only after confirming the workflow completed successfully. No APK is claimed built or device-tested yet.


### Android 1.9.0 build verification — 2026-11-06 12:54 UTC

- Latest APK source commit used for build: `1d4f94766cd0b44acef011b792b005606dd7099f` (versionCode 11 / versionName 1.9.0).
- Main Market APK workflow run `42221069740` completed SUCCESS. JDK 17, Gradle setup, Android SDK installation, `:app:assembleDebug`, APK existence check, SHA-256 generation, and artifact upload all completed successfully.
- Artifact ID: `13504205689`; name: `signal-radar-pro-main-market-debug-apk`; expires 2026-11-20.
- Downloaded and inspected the uploaded ZIP in the assistant runtime. It contains `app-debug.apk` (2,592,892 bytes) and `SHA256SUMS.txt`.
- APK SHA-256: `281d724aa52e7004455b909b4e17e824a867ad8e98b22381c23213019dbc35d1`.
- The independent Main Market Checks workflow for commit `1d4f94766cd0b44acef011b792b005606dd7099f` also completed SUCCESS.
- Build success confirms compilation and artifact generation, not successful real FCM delivery, sound output, vibration, heads-up presentation, or animated popup behavior on Xiaomi 11T. Those require a physical-device test with notification permission and channel settings enabled.


### FCM Android channel alignment — 2026-11-06

- Audit found the backend FCM payload still named the old Android channel `market_signal_alerts_v2`, while the APK now creates `signal_sv_v3`. Corrected `main-market/src/push-notifications.js` to send Android notifications on `signal_sv_v3` in commit `09534a088da50436d36db5829ca499e56d7336f9`.
- This alignment is required for FCM background notifications to use the newly created high-importance channel and its sound/vibration settings. Main Market Checks for this commit completed SUCCESS.
- Render auto-deploy for this backend channel-alignment commit was queued/building at the time of this note; re-check its final state before claiming LIVE.
- APK artifact remains the successful build from commit `1d4f94766cd0b44acef011b792b005606dd7099f`; this backend-only change does not require another APK build.


## Android Master ON/OFF switch — 2026-11-06

- APK version bumped to 1.10.0 / versionCode 12 in commit d3cac870c7a38699992675ad26b997e868be103b.
- MainActivity now reads persisted systemEnabled on app launch. ON starts the Android polling Foreground Service and subscribes to main-market-signals; OFF unsubscribes from the FCM topic and stops the service. Preference is committed synchronously before teardown/restart.
- RadarPollingService no longer starts its executor or acquires a WakeLock in onCreate. It starts those only after onStartCommand confirms Master ON. It now returns START_NOT_STICKY; OFF or process recreation cannot silently restart the worker when preference is false.
- Service teardown shuts down the scheduled executor, disconnects any active HttpURLConnection, releases WakeLock, removes the foreground notification, and cancels the status notification. The Activity cancels app notifications on OFF.
- RadarPushService drops any CALL/PUT FCM message received while the persisted Master preference is OFF, including messages already in flight while topic unsubscription completes.
- public/control.html already contains the prominent master button; it now renders ON/OFF/PAUSED state, stops its refresh timer and aborts an in-flight dashboard fetch on OFF, and restarts refresh on ON. This is the APK's /control dashboard.
- Local-device OFF behavior is implemented. Important architectural boundary: Render hosts one shared Main Market engine, whose Twelve Data REST/streaming and Original AI analysis are started by server startup configuration. The Android master switch is device-local and does not yet stop that shared Render engine. Existing /api/control start/stop actions require an authenticated device session; /control WebView does not currently have that session/token. Do NOT add an unauthenticated public global stop endpoint. A global backend OFF switch would affect every device using this shared backend and requires an explicit product decision plus secure authorization/session wiring.
- Android workflow for commit d3cac870c7a38699992675ad26b997e868be103b started; final build artifact and SHA-256 must be recorded after checking workflow completion. GitHub Actions build success is not a physical Xiaomi 11T lifecycle test.
- Remaining device validation: install v1.10.0; test OFF while service is active; verify foreground notification disappears, no new polling/FCM alerts arrive, and battery usage settles; turn ON and verify service and push topic restart. Confirm behavior after force-stop/reopen and device reboot.


### Master switch APK build verification — 2026-11-06

- Final Android source commit: 88f3a791a5a2d0f0552171f7ba3476aa906e7b9d. The enabled service returns START_STICKY so Android may recreate it after process pressure; every recreation checks the persisted systemEnabled value first, and OFF returns START_NOT_STICKY and tears down.
- Main Market APK workflow run 42222945917 completed SUCCESS. Gradle assembleDebug, APK existence check, SHA-256 generation, and artifact upload all passed. Main Market Checks run 42222945854 completed SUCCESS for the same source commit.
- Artifact ID 13504716536; artifact name signal-radar-pro-main-market-debug-apk; expires 2026-11-20. Extracted app-debug.apk size 2,593,987 bytes.
- APK SHA-256: 2f98d81da23dd300f9b6a821c3050a9e0065cccd4f0f6aa179397dc1378d90a8.
- Render deploy for control.html change commit 61f95a70f3e17526a3e6d6aeeb97587aaa27d3b4 reached LIVE. Documentation-only deploy commit 4e880a3c972401e6e6a844b7cd0ea9526e4b379e also reached LIVE. The final 88f3a791 commit only changes Android service restart policy; it does not change backend runtime logic.
- No Xiaomi 11T physical-device verification has been performed. Do not claim measured zero battery/network usage; source lifecycle and CI build are verified only.


## 2026-11-06 — Signal Radar PRO Android v1.11.0 overlay upgrade

### Source baseline and isolation
- Confirmed the correct v1.10.0 Android source is on `main-market`, not the legacy OCR project and not the experimental Kotlin background-alert branch.
- Baseline app package: `com.kawasaki.signalradar`; `versionCode=12`, `versionName=1.10.0`; Firebase Messaging dependency and `google-services.json` are present.
- Created isolated implementation branch `feat/signal-radar-pro-v1.11.0` and PR #27 targeting `main-market`: https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/pull/27
- The Android/OCR `main` branch was not changed.

### v1.11.0 implementation
- Version is now `versionCode=13`, `versionName=1.11.0`.
- Added `SYSTEM_ALERT_WINDOW` permission and a dashboard control that checks permission and opens Android's Display over other apps settings.
- Added `SignalOverlayController`: large neon green CALL / neon red PUT banner, directional glyph, animated border/glow, auto-dismiss, and a tap-to-dismiss control. It uses `TYPE_APPLICATION_OVERLAY` on Android 8+ and the legacy overlay window type on earlier supported Android versions.
- Enhanced the in-app signal dialog with saturated direction-specific color backgrounds and large text.
- Added `SignalAlertDispatcher` to deduplicate by the shared alert ID across FCM and polling, then play direction-specific notification tones and distinct CALL/PUT vibration waveforms according to the user's local sound/vibration toggles.
- FCM and polling show the in-app dialog when the activity is visible; otherwise they use the floating overlay when permission is granted. A silent high-importance notification is retained only as a fallback when the app is backgrounded and overlay permission is unavailable.
- STANDBY is ignored by the signal dispatcher and does not create a signal banner, sound, haptic, or fallback signal notification.
- Existing Firebase Messaging dependency, FCM push service, Twelve Data-backed Main Market server feed, background notification channel and dashboard Master ON/OFF bridge are preserved.
- Master OFF persists locally, unsubscribes the `main-market-signals` FCM topic, dismisses any overlay, stops the polling foreground service, aborts the active HTTP connection, shuts down its executor, releases the wake lock and removes its foreground notification. FCM messages received after OFF are discarded.
- The local Android v1.10.0 client uses a 15-second HTTP poll plus FCM; it does not own a Twelve Data WebSocket. The Twelve Data Streaming connection is on the shared Render backend. Master OFF stops this device's monitoring and FCM subscription, but does not stop the shared backend stream for other clients. Do not claim otherwise without a per-device backend control API.
- Android does not allow an app to override the user's Do Not Disturb / notification policy without special access. The custom audio/haptic path respects the app toggles and device audio/haptic availability.

### Build and integrity verification
- APK workflow run `42227500665` completed successfully on application code commit `535b9069deff33a46d9115b2c011a828a3d7b93b`.
- Gradle reported `BUILD SUCCESSFUL`; `apksigner verify --verbose` passed (JAR and APK Signature Scheme v2 true).
- SHA-256: `10c307118d755abec6aa96cd3fd970e4801399d79623ec510e7af7d41880a923`.
- GitHub artifact ID `13506447052`, artifact name `Signal-Radar-PRO-v1.11.0-APK`; artifact expires 2026-12-06.
- The built APK was retrieved and the extracted APK's SHA-256 was independently recomputed in the working container and matched the workflow checksum.
- Main Market Checks run `42227500636` passed. Main Market v2 Rewrite Checks initially failed only because its workflow still searched for the removed `PARALLEL_WORKER_THREAD` string while current `server.js` explicitly reports `historicalAnalogueWorker: "BYPASSED"`. Updated the workflow assertion to match the current server architecture in commit `bd3fafb8dde18b7d20f329062dc44607abd70ad5`; wait for its rerun before treating all CI as green.
- PR #27 is open and not yet merged. Render production has not yet been redeployed from this branch.

### Device validation still required
- On the Xiaomi 11T / Android 14, install the APK, open the Floating Signal Overlay section and grant Display over other apps.
- Verify CALL/PUT while the app is foregrounded and while a separate trading app is foregrounded; verify sound and haptics with both toggles enabled and disabled.
- Verify Master OFF stops the local polling service, foreground notification, wake lock and FCM topic subscription; verify Master ON restarts monitoring.
- CI build/signature verification does not prove real-device overlay permission behavior, physical sound/haptics, or battery usage. Do not describe those as device-tested until the handset test is performed.


### v1.11.0 install/update signing compatibility note — 2026-11-06
- The v1.10.0 APK from Android APK Build run #95 (artifact 13504057943) is debug-signed with certificate SHA-256 fingerprint `4D60BB75F60F002947A4CB51B0099883EB9B1BF062D4CAD84BA81A8D06F0EA00`.
- The v1.11.0 APK from Android APK Build run #97 (artifact 13506447052) is debug-signed with a different auto-generated certificate SHA-256 fingerprint `AA691E303987C3B0038137AB9622B5560331AEBEDBE7E59CD72FF8BD7A76610B`.
- These are different signing identities. Android will not install v1.11.0 as an in-place update over an app signed by the v1.10.0 run #95 key. The user must uninstall the older debug APK before installing v1.11.0 unless the original v1.10 signing keystore is recovered and used. Uninstalling clears local app preferences; the current app defaults Master ON and re-subscribes to the FCM topic on launch.
- The previous GitHub Actions debug keystore is not included in the APK artifact or repository, and its private key cannot be reconstructed from the APK certificate. Do not claim seamless update compatibility. For future releases, configure a stable protected signing keystore after the user chooses the signing-key migration path.


### Post-merge production-branch APK build — 2026-11-06
- Android APK Build run #102 (run ID `42228132365`) completed successfully against merged production commit `f880694ee2e2e6c2df464704755e99be457e9f87`.
- Official merged-branch artifact ID: `13507235829`; artifact name `Signal-Radar-PRO-v1.11.0-APK`.
- APK SHA-256: `7dad18d1a82f60fb51f615aaf7db8590103b8d2a3c29c5c200e3e22915040a5c`.
- Merged-branch APK signing certificate SHA-256 fingerprint: `8A3CFA C5764FAF693E240FA0E846E55CF4CF53E82B5E6085CFFFD4B34803DD22` (spaces omitted in the certificate's raw fingerprint: `8A:3C:FA:C5:76:4F:AF:69:3E:24:0F:A0:E8:46:E5:5C:F4:CF:53:E8:2B:5E:60:85:CF:FF:D4:B3:48:03:DD:22`).
- This official merged-branch certificate also differs from the v1.10.0 run #95 certificate. The uninstall/reinstall warning above therefore still applies.


## 2026-11-06 — Signal Radar PRO v1.11.0 balanced calibration / Android notification build

- Branch: `main-market`; repository: `0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-`.
- Backend decision floor: `MIN_SCORE = 45`.
- Trend ADX thresholds aligned at 18 across decision engine, trend scanner, and trend-continuation strategy. Trend-continuation now uses a weighted 100-point directional evidence score with a 45-point strategy floor; ADX >= 18 remains an independent hard gate.
- Strict fail-closed protections retained: SIDEWAY/RANGING candidates are blocked; directional entries require M5 agreement; DI/MACD/RSI momentum, volatility, support/resistance and source-freshness checks remain active.
- Android persistent monitoring notification: header uses `Live` only when API is ONLINE, support status is SUPPORTED, and tick age is <=25s; body displays symbol, latest price, and M1/M5 countdown. Notification text line breaks corrected.
- Existing Master ON/OFF lifecycle, anti-duplicate alert dispatcher, CALL/PUT overlay colors, sound and vibration paths were preserved; source inspected, not physically device-tested in this run.
- Render service `ai-signal-radar-main-market`: deployment of backend changes was triggered; latest commit at this checkpoint: `7f190cf02cef2d0500cd3bec1090987139c313f9`. Check Render deployment status before further edits.
- GitHub Main Market Checks: latest run `42242224606` completed successfully; Render test log showed `41/41` tests passing on the preceding strategy implementation commit.
- Android build source commit: `936ba41f1d4bc3c0b0a8c0c49e40bc796cb3389c`. Build workflow `42241924890` succeeded; `apksigner verify` returned `Verifies`.
- APK artifact: [Signal-Radar-PRO-v1.11.0-APK](https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/actions/runs/42241924890/artifacts/13517331037) (artifact ID `13517331037`, expires 2026-12-06).
- APK SHA-256: `2ee1392ae5c0beb813623b5a569d61cb8b6f9065d6223b227ba48af09038130d`.
- Important versioning note: `app/build.gradle` already had `versionName 1.11.0` and `versionCode 15` before this run. Do not downgrade to requested Build 14/versionCode 14; keep monotonic versionCode for Android upgrades. This CI workflow produces a debug-signed APK (signature verified), not a release-key-signed APK.
- Live API verification at 2026-11-06 15:20 UTC: `/health` returned `ok:true`, Firebase Admin configured, Android client auth configured, and 10 Twelve Data keys configured. `/api/public/signal` returned API ONLINE with tick age 3s and 201 closed candles; signal was STANDBY because M5 direction was UNCLEAR. `signalReleaseValidated=false` / `RULE_BASED_MANUAL_ONLY_NOT_OOS_VALIDATED` remains explicit; do not represent signals as out-of-sample validated.


## 2026-11-06 — Backend bidirectional M1/M5 calibration (no APK build)

- User requested backend-only balanced CALL/PUT calibration on `main-market`; no Android source or APK workflow was touched or invoked.
- Preserved `MIN_SCORE = 45`, trend `ADX >= 18`, and hard SIDEWAY/RANGING => STANDBY behavior.
- Trend regime classification now uses closed-M1 EMA alignment, ADX and DI to identify UPTREND/DOWNTREND even while M5 is transitional/UNCLEAR. M5 remains calculated from existing M1 history without extra market-data requests.
- Decision engine now treats M5 UNCLEAR/missing as transitional context rather than an automatic veto, while requiring M1 directional ADX/DI/MACD/RSI confirmation. A clearly opposing M5 trend still requires exceptional M1 evidence (ADX >= 25, candidate score >= 65, and volume ratio >= 1 when volume is available).
- CALL and PUT continuation use mirrored candle-flow, DI, MACD, RSI and pullback/reclaim rules. Added optional tick/real volume ratio evidence symmetrically; missing FX volume is not fabricated or used as an automatic veto, while observed weak volume (<0.75 ratio) blocks strong-momentum override.
- Retained volatility guard: ratio > 2.8 always blocks; ratio > 2.0 requires strong directional momentum. Sideways/ranging hard block remains ahead of candidate evaluation.
- Added/updated tests for CALL and PUT acceptance during M5 transition, countertrend M5 exception thresholds, symmetric continuation scoring, and M1-led regime classification.
- Source commits:
  - `5ed6f18c2e5de345d9e9b51d579a2d380601291a` — decision engine
  - `c4dd46006bbb79f40dd71b48b32d2ab58b6434bc` — trend continuation
  - `15839899be31dcc0d73bc1da11184c9bdd1163b9` — trend scanner / optional volume ratio
  - `10227bf5bedbfefc1ddc3512761a320d36be9194` — threshold tests
  - `641e11a50c5eb8050ce452b1b66f2ff155f954c9` — analyzer tests
  - `fcfbba87183f74c32975f7719fc92197199f9cdb` — modular-engine tests
- Verification and Render deployment must be recorded after the latest source commit. Do not claim all tests or production deployment succeeded until the corresponding CI run and Render deploy are confirmed.
- This is rule-based signal calibration, not proof of predictive edge; `signalReleaseValidated=false` / out-of-sample validation limitations remain unchanged.


### Verification result — 2026-11-06 15:48 UTC

- Final Main Market Checks workflow run `42246355884` on commit `2b1a6e64fea210a7802cfa32fc6091e55bf9e388` completed successfully; both dependency installation/postinstall checks and the full `npm test` step passed.
- Render deployment `dep-dbmvd7puqbhc73b7dg50` for the same commit reached `live` at `2026-11-06T15:48:23Z`.
- Live `/health` returned `ok:true`; Android client auth and Firebase Admin were configured; Twelve Data pool reported 10 configured/available keys.
- Live `/api/public/signal` snapshot at `2026-11-06T15:48:22.714Z` returned an active `PUT` / `DOWNTREND` candidate with score 90, ADX 37.27, -DI 22.54 > +DI 10.26, MACD histogram negative, RSI 28.15, M5 `UNCLEAR`, API ONLINE, and tick age 1s. This is direct evidence that a bearish M1 setup can be retained while M5 is transitioning; it is a live snapshot, not a performance validation.
- The snapshot explicitly retained `signalReleaseValidated=false` / `RULE_BASED_MANUAL_ONLY_NOT_OOS_VALIDATED`. Manual-only use remains required; no claim of predictive edge or OOS validation.
- No APK build workflow was invoked for this backend-only request. Android sources and APK artifacts were not changed.


## 2026-11-06 — Signal timing, compact overlay, anti-duplicate, Build 16

### Backend timing and dispatch
- Added `src/signal-timing.js` with a strict M1 pre-close window: dispatch eligibility only from 5.0 to 3.0 seconds before the current live candle closes.
- Server runs a 250ms timing check while monitoring. A candidate must still pass the existing Original AI/data-quality pipeline and have a Streaming tick no older than 5 seconds; if the feed is stale or no tick arrives in the window, it skips the signal rather than sending late.
- FCM dispatch is claimed once per candle and guarded by a 55-second server cooldown. The data-only FCM message remains Android high priority. FCM network delivery latency is external and cannot be guaranteed to arrive at an exact millisecond.
- Public signal API now exposes `signalTimingWindowSeconds: [5, 3]`.
- Added tests for the 5s/3s boundaries, tick freshness, per-candle dedupe, and cooldown.

### Android UI and duplicate suppression
- Replaced the large full-screen floating overlay with a compact top-edge banner showing only arrow/direction, pair, and price. System overlay uses `FLAG_NOT_TOUCHABLE` so chart touches pass through; when overlay permission is unavailable while the app is foreground, a compact in-app top banner is used instead.
- Android fallback polling tightened from 15s to 5s; FCM remains the primary near-real-time delivery path.
- `SignalAlertDispatcher` now persists a cross-channel 55-second cooldown plus a 10-minute same-alert-ID dedupe window. This prevents the same FCM and polling event from producing duplicate feedback/popups.
- Master ON/OFF and existing CALL/PUT sound/vibration preferences are preserved.

### Build and verification
- Android `versionCode=16`, `versionName=1.11.0`.
- Build workflow run `42250062010` succeeded on source commit `cf5a847da49a0dcb13249d5925b4613519c4be85`; Gradle build, APK existence, apksigner verification, SHA-256 generation, and artifact upload all passed.
- Artifact ID: `13520700204`; artifact link: https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/actions/runs/42250062010/artifacts/13520700204
- APK SHA-256: `df62e84d04f104374169f97b22706a87da2eb0d6cf9f31cb9794c76fd2fcd589`.
- Main Market Checks run `42250051197` passed 45/45 tests for timing helper and related backend changes; run `42249799349` passed the full suite on the Android UI source commit. A final Main Market Checks run was also queued for the 55s Android cooldown source commit.
- Render deployment `dep-dbmvoe7rkulc73eqa8vg` reached `live` on commit `cf5a847da49a0dcb13249d5925b4613519c4be85`. Live `/health` returned `ok:true`, Firebase Admin configured, and Twelve Data pool 10/10 available. Live public signal was STANDBY due incomplete DOWNTREND confirmation (score 35); this is not a signal-timing failure.
- The APK is **debug-signed**, not signed with a persistent production keystore. Compared with the prior Build 15 debug APK artifact, the debug certificate SHA-256 differs; Android may reject an in-place update over that prior APK. For upgrade-in-place continuity, configure a persistent release keystore through protected GitHub Actions secrets and build a release-signed APK. Do not commit a keystore or passwords to the repository.
- No physical Xiaomi/Android device test has been performed. Signal timing is gated on fresh Streaming ticks and FCM transport; end-to-end on-device receipt timing remains to be verified.
- Signal release remains rule-based/manual-only; `signalReleaseValidated=false` and out-of-sample validation remains outstanding.


## 2026-11-06 — Backend 10-Engine Multi-Strategy Architecture

### Implementation
- Added `main-market/original-ai/engine/multi-engine-dispatcher.js` as the production orchestration layer. It evaluates ten independent engines concurrently with `Promise.allSettled()`; a rejected strategy is recorded as NO_SIGNAL/invalid and does not abort the other engines.
- Each engine returns the common contract: `engine`, `direction` (CALL/PUT/NO_SIGNAL), `score` (0–100), `confidence` (0–100), `reason`, and `validity`. Missing required history or volume is represented as invalid/NO_SIGNAL; no synthetic volume is created.
- Engines:
  1. Trend Breakout — 20-candle high/low breakout with close-strength confirmation.
  2. Trend Continuation — ADX/DI/MACD/RSI and candle-flow confirmation.
  3. Pin Bar Reversal — rejection wick with support/resistance or RSI context.
  4. Candlestick Pattern — bullish/bearish engulfing and morning/evening star patterns.
  5. Range-Bound Swing — only active in SIDEWAY/RANGING; requires support/resistance rejection, RSI boundary and subdued volatility.
  6. Compression Squeeze — measured range contraction followed by directional expansion.
  7. Momentum Divergence — price/derived-RSI divergence; requires sufficient candle history.
  8. Volume Order Flow — requires actual volume/tick-volume observations; absent FX volume returns NO_SIGNAL rather than fabricated data.
  9. Pullback Retest — EMA 9/21/50 structure with retest and reclaim/rejection.
  10. Safety Noise Guard — vetoes missing/invalid 200-candle history, stale source, M1 gaps, extreme volatility and abnormal noise spikes.
- Central Dispatcher applies per-engine weights, supporting-vs-conflicting directional votes, a minimum two-engine consensus, aggregate score floor 55 and conflict-margin floor 22%. SIDEWAY/RANGING candidates additionally require a Range-Bound Swing vote and pass the Original AI range safety gate. Safety Noise Guard has unconditional VETO authority.
- Integrated into the live path: source/data-quality gate → shared Original AI market context → ten engines → Central Dispatcher → Original AI final safety/decision gate. The legacy synchronous helpers remain for diagnostics; the backend uses the asynchronous multi-engine analyzer.
- Public `/api/public/signal` and WebSocket market state expose per-engine diagnostics and engine summary. `/health` reports TEN_ENGINE_MULTI_STRATEGY, Promise.allSettled, and Safety Noise Guard VETO.
- Async backend evaluation is awaited by the M1 timing loop and REST/watchdog paths; stream event paths safely handle the returned promise.

### Preserved behavior / scope
- M1 dispatch eligibility remains 3–5 seconds before candle close; 250ms timing cadence and <=5-second tick freshness are unchanged.
- Server and Android anti-duplicate cooldown remains 55 seconds; Android same-alert-ID dedupe remains 10 minutes.
- High-priority data-only FCM dispatch path is unchanged.
- Android source, compact top-pinned Build 16 banner, `FLAG_NOT_TOUCHABLE`, Master ON/OFF, audio/haptics, APK version/signature and Build 16 artifact were not modified or rebuilt in this backend-only change.
- Render service and environment secrets were not edited; auto-deploy is expected from the main-market branch push. Verify the resulting deploy and live engine diagnostics before treating this implementation as deployed.
- Signal release remains rule-based/manual-only; `signalReleaseValidated=false` and out-of-sample validation remains outstanding. The 10 engines are heuristic strategy modules, not evidence of predictive edge.


### Final verification — 2026-11-06 17:12 UTC
- Final backend/test source commit: `7784e987452ea1bb4c267a47ade399f3a3cb8c1d`.
- Render deploy `dep-dbn0kcvbf4ts738dfi7g` for the final source commit reached `live`; service auto-deploy remains enabled on branch `main-market`.
- Render build ran `npm test`: 52 tests passed, 0 failed. The suite includes the common ten-engine contract, SIDEWAY Range-Bound Swing consensus, Safety Noise Guard stale-data VETO, missing-volume behavior, Promise.allSettled failure isolation, and the guarded Original AI SIDEWAY decision gate.
- Live `/health` independently returned `ok:true`, version `2026-11-06-multi-engine-v1`, `decisionEngine=TEN_ENGINE_MULTI_STRATEGY`, `engines=10`, `dispatcher=PROMISE_ALL_SETTLED`, and `safetyNoiseGuardVeto=true`. Android client authentication and Firebase Admin were configured; Twelve Data key pool was 10/10 available.
- Live `/api/public/signal` returned 10 per-engine result records and `engineSummary={total:10,fulfilled:10,failed:0,safetyVeto:false}`. The sampled state was EUR/USD STANDBY / UPTREND, reason `No directional engine consensus`, score 0, ADX 24.55, RSI 39.81, MACD histogram -0.00003359, tick age 1s, API ONLINE/STREAMING, and 200 closed M1 candles. No engine had a qualified directional setup in that snapshot; this is expected fail-closed behavior, not a deployment failure.
- The sampled snapshot did not produce CALL/PUT, so it does not verify an actual FCM send or on-device banner arrival. The FCM pipeline is source-preserved; physical Android/FCM end-to-end validation remains outstanding.
- Android Build 16 source/artifact was not modified or rebuilt. Compact top-pinned overlay, `FLAG_NOT_TOUCHABLE`, Master ON/OFF, FCM high-priority data-only delivery, 55-second Android cooldown and same-alert-ID dedupe remain unchanged.
- Server timing remains 3–5 seconds before M1 close with 250ms checks, <=5-second tick freshness, and 55-second dispatch cooldown. This was verified by source preservation and the timing regression tests; exact handset delivery latency is not guaranteed.
- The system remains rule-based/manual-only: `signalReleaseValidated=false`; no out-of-sample or profitability validation is implied by the multi-engine architecture or unit tests.

## 2026-11-07 — AI-10 CORE naming and architecture registration

### Official architecture identity
- Codename: **AI-10 CORE**.
- Full name: **AI-10 CORE — Ten-Engine Multi-Strategy Architecture**.
- Canonical scope: the ten strategy modules and Central AI Dispatcher running inside the Main Market Node.js backend on branch `main-market`.
- This name identifies the current modular architecture; it does **not** mean ten separately deployed Render microservices.

### Registered configuration and runtime identity
- `main-market/package.json` now registers `radarArchitecture.name=AI-10 CORE`, `engineCount=10`, `deploymentModel=SINGLE_RENDER_SERVICE`, `executionModel=PROMISE_ALL_SETTLED`, and `decisionAuthority=CENTRAL_AI_DISPATCHER`.
- `main-market/server.js` exposes the identity through response headers:
  - `X-System-Name: AI-10 CORE`
  - `X-System-Architecture: AI-10-CORE`
  - `X-System-Version: 2026-11-07-ai-10-core-v1`
- `GET /health` reports `systemName`, architecture name/id, `deploymentModel=SINGLE_RENDER_SERVICE`, ten engines, Promise.allSettled dispatch, and Central AI Dispatcher authority.
- Startup log is prefixed with `[AI-10 CORE]`.

### Verified architecture boundaries and source references
- Deployment boundary: one Node.js Render Web Service, `ai-signal-radar-main-market`, attached to branch `main-market`; all ten engines execute in that service/process. They are independent strategy modules, **not** independent Render services or independently deployed microservices.
- Parallel execution and failure isolation: `main-market/original-ai/engine/multi-engine-dispatcher.js` evaluates the engine list using `Promise.allSettled()`; a rejected engine becomes an invalid `NO_SIGNAL` result while other results are retained.
- Ten strategy modules in `multi-engine-dispatcher.js`:
  1. Trend Breakout
  2. Trend Continuation
  3. Pin Bar Reversal
  4. Candlestick Pattern
  5. Range-Bound Swing
  6. Compression Squeeze
  7. Momentum Divergence
  8. Volume Order Flow
  9. Pullback Retest
  10. Safety Noise Guard
- Central Dispatcher rules in `multi-engine-dispatcher.js`: Safety Noise Guard has VETO authority; a directional candidate requires at least two supporting engines, aggregate score >=55, and conflict margin >=22%; SIDEWAY/RANGING additionally requires a Range-Bound Swing vote.
- Production analysis path:
  - `main-market/src/analyzer.js`: source/data-quality gate, then invokes the asynchronous Original AI analyzer.
  - `main-market/original-ai/engine/analyze-market.js`: builds shared market context, evaluates all ten engines, and passes the candidate to the final decision gate.
  - `main-market/original-ai/engine/decision-engine.js`: applies the final Original AI regime, trend, volatility, and higher-timeframe safety checks.
  - `main-market/server.js`: exposes the health and public signal diagnostics and retains the existing FCM dispatch integration.
- This remains one central decision path. The Android APK receives the final approved event; it does not independently aggregate the ten engine votes.

### Integrity-check outcome
- Source inspection confirms the registered package metadata, runtime constants/headers, health payload, ten-engine list, Promise.allSettled execution, dispatcher thresholds/VETO rule, and analyzer integration describe the same architecture.
- Runtime identity version is now `2026-11-07-ai-10-core-v1`; this source change is expected to trigger the existing Render auto-deploy on `main-market`.
- Backend-only identity/documentation change. Android source and Build 16 APK were not changed or rebuilt.
- Deployment and live runtime identity must be rechecked after Render completes the auto-deploy. Do not claim the new response headers or health fields are live until that check succeeds.
- Existing limitations remain: rule-based/manual-only signal release; no OOS or profitability validation is implied by the architecture name or software tests.


## 2026-11-09 — Telegram Mini App migration and 50+4 M1 analysis

- User explicitly cancelled further Android APK builds and requested signal display inside the Telegram Mini App. Do not generate, package, or request installation of an APK for this project.
- Implementation branch: `feature/telegram-mini-app-50plus4`; intended target: `main-market`. Keep the existing Main Market repository and branch lineage.
- Analysis window: 50 fully closed M1 context candles plus the latest 4 fully closed M1 entry candles (54 total). The 50 context candles feed regime/EMA/RSI/MACD/ADX/DI/volatility/support-resistance context. The latest 4 candles are the entry pattern window. In-progress candle is excluded.
- The nine directional engines vote; System 10 aggregates weighted CALL/PUT scores. Safety Noise Guard independently vetoes invalid/stale/gapped/noisy data. No random direction on tie/no-vote.
- Telegram Mini App page: `/signal`; bot menu URL target: `https://ai-signal-radar-main-market.onrender.com/signal`. Mini App authentication validates Telegram `initData` server-side using `TELEGRAM_BOT_TOKEN`; never expose that token to frontend code.
- Optional access restriction: set `TELEGRAM_ALLOWED_USER_IDS` to comma-separated Telegram numeric user IDs. Init data freshness is controlled by `TELEGRAM_INIT_DATA_MAX_AGE_SECONDS` (default 86400).
- The Mini App reads state via authenticated `GET /api/telegram/signal` polling. It does not send CALL/PUT messages to Telegram chats/groups. No FCM push or APK notification delivery is part of this Mini App path. While the Mini App is closed, its screen cannot update; the app polls while open.
- Required Render environment variable before Telegram launch: a newly rotated `TELEGRAM_BOT_TOKEN`. Any previously pasted/exposed token must be revoked with BotFather and replaced; do not reuse the exposed token.
- Configure the bot's Main Mini App / menu button in BotFather (or Bot API) to open the URL above after deployment. Do not send chat messages as a signal transport.
- Existing Android authentication routes and old dashboard files are retained as dormant legacy compatibility only; they are not the product delivery path and no APK build is requested.
- Validation gates before production: unit tests, JS syntax checks, Render deploy health, `/health` reporting 54 history candles and Telegram auth configured, then authenticated Mini App session + signal polling. Do not claim production-ready until verified.


## 2026-11-09 — Next-M1 Forecast V2 (isolated validation branch)
- Branch: `feature/next-m1-forecast-v2`, based on `main-market`; production branch and Render service have not been changed.
- Audit finding: `analyze-market.js` previously built market regime/indicators from the older 50-candle context slice while nine engines inspected the latest four candles. This made regime/EMA/RSI/MACD/ADX/ATR context lag the entry candles by up to four minutes. V2 calculates shared context from the full latest 54 closed M1 candles.
- System 10 audit finding: `MIN_ENGINE_SUPPORT=1`, `MIN_DISPATCH_SCORE=0`, and `MIN_CONFLICT_MARGIN=0` were not enforced. A single directional vote could dominate; confidence was a CALL-vs-PUT margin that could show 100 with only one voter. V2 now requires two independent analyst groups by default, minimum weighted-average score 60, minimum conflict margin 0.12, and independent regime/M5/volatility/support-resistance/RSI guards. A single analyst may pass only with score >=70 and at least five separate technical confirmations. Confidence is explicitly labeled evidence strength, not win probability.
- Timing finding: signals were released 3–5 seconds before the current live candle closed while analysis excluded that forming candle. V2 instead uses the latest fully closed candle and attempts release in the first five seconds of the newly opened target M1 candle, only with a Streaming tick <=5 seconds old. Late signals are discarded. Signal hold is 65 seconds and an old signal is cleared when the target candle changes.
- Outcome audit: server records the target candle's entry tick price and compares it with that target candle's close; per-pair rolling 100-result stats and structured Render logs are exposed. This measures entry-to-close direction, not guaranteed broker payout.
- No change to symbols, Twelve Data provider, API key pool, Mini App identity/UI, Telegram chat messaging, OCR, APK, or broker execution.
- Validation status: unit/CI checks must pass; no historical tick replay, out-of-sample test, paper-trading sample, or verified predictive edge exists yet. Do not describe V2 as accurate or production-validated until those tests are completed. Do not merge/deploy solely on synthetic unit tests.
- CI verification update (2026-11-09): after correcting the System 10 tied-vote assertion wording, both GitHub Actions checks passed on commit `621149deace42d1fa398eb8141fbb86dbaa35fdf`: Main Market Checks run `42591836217` and Main Market Telegram Mini App Checks run `42591836213`. The tests, 50+4 wiring check, and application syntax checks all completed successfully. This is code/CI validation only; it is not evidence of predictive accuracy and does not authorize a production rollout without a paper-trading/OOS review.


## 2026-11-09 — Per-candle directional output update
- Production branch: `main-market`; Render service: `ai-signal-radar-main-market` (`srv-dbjls149v7es73ag0k4g`), Singapore, auto-deploy enabled.
- Updated `main-market/src/analyzer.js`: every valid, sufficiently populated closed M1 candle now receives a deterministic CALL/PUT directional vote. Weighted evidence uses HMA 7/21/50 (SMA-50 proxy during HMA-50 warm-up), RSI14, close-vs-HMA, 5-bar slope and candle direction. Neutral exact ties use a documented deterministic CALL tie-break and LOW evidence label; this is not a win probability.
- Source/data-quality failures remain fail-closed as STANDBY. No fabricated price, missing-data direction, or API-error direction is emitted. This is an explicit safety boundary, not a market-condition standby filter.
- Expanded target-candle dispatch eligibility to the full 60-second M1 candle, retaining <=5-second Streaming tick freshness and per-candle dedupe. Removed the global 55-second cooldown so a late signal in one candle cannot suppress the next candle's signal. Server timing loop now evaluates for the full target M1 candle.
- Added regression tests for CALL/PUT output during HMA-50 warm-up, deterministic neutral tie-break, full-candle timing and per-candle dedupe.
- Initial test attempts exposed a neutral-market floating-point comparison issue; added a price-relative epsilon. Latest successful Render build on commit `2b4398609c5b49e61cabe3509a565367b74d5fb9` ran 67 tests, 67 passed / 0 failed. This intermediate deploy was live before the timing-window follow-up commits.
- Follow-up timing-window changes are committed in `3419789dfad99f2d08d8a654eb016b40633d3707`, `1dcb1a2ffe64552bc2f272b2e2b251daa572f2e0`, and `714cb5d5ebc8f1abc7944e80444ccbf3a2341084`; Render auto-deploy and full tests for the final commit must be rechecked.
- Live health at the intermediate deploy: `ok=true`, EUR/USD M1, monitoring=true, Twelve Data pool 10/10 available, Android client auth configured. Public signal snapshot was still STANDBY because the former 5-second entry gate had elapsed; this motivated the timing-window follow-up.
- Signal remains manual-only and unvalidated out-of-sample. Deterministic direction on weak/neutral data is an instruction-following output mode, not evidence of predictive accuracy. No broker orders are placed.


### Final production verification — 2026-11-09
- Final functional source commit: `1f710e5931cbfe59fd93c8da91a4615b0ef81e6f`; Render deploy `dep-dborosefephs73c8u4n0` reached `live`.
- Render build completed successfully; full Node test suite: 67 passed / 0 failed. JavaScript syntax-check chain completed as part of postinstall.
- Live `/health`: `ok=true`, Main Market, EUR/USD M1, monitoring enabled, Twelve Data key pool 10/10 available, Android client auth configured, REST fallback enabled.
- Live `/api/public/signal` snapshot at 2026-11-09T12:29:34Z: EUR/USD `PUT`, DOWNTREND, weighted directional score -8, RSI 44.33, HMA 7/21/50 aligned down, candle body ratio 60%, API ONLINE/SUPPORTED, Streaming tick age 1 second, 54 closed candles, signal held through target M1 window. This is a single live state observation, not a performance or accuracy validation.
- Signal output is now allowed throughout the full target M1 candle (0–60 seconds), with <=5-second Streaming tick freshness and per-candle dedupe; global cooldown removed so one late candle does not suppress the next candle.
- STANDBY is still intentionally retained for invalid/missing/stale market data, insufficient history, API lock, or unavailable fresh source. The system does not fabricate prices or directional outputs during a data-quality failure.
- No APK, UI, auth/session, Telegram chat-message, OCR, or broker execution changes were made. Manual trading only. OOS/backtest/paper-trading validation remains outstanding; no predictive edge is claimed.


## 2026-11-09 — M1 PREPARE T-10 / Signal T-5 / 30-second hold

- Production branch: `main-market`; Render service: `ai-signal-radar-main-market`.
- Server timing helpers in `main-market/src/signal-timing.js` define PREPARE at elapsed 50,000–54,999 ms of the current M1 candle and direction finalization at 55,000–59,999 ms.
- During PREPARE, the API exposes `preAlertStatus=PREPARE_ALERT`; the Telegram Mini App displays the non-directional amber state “PREPARE / เฝ้าระวัง” and does not show CALL/PUT.
- At T-5, the server finalizes the analyzer's CALL/PUT candidate for the next M1 candle, subject to the existing fresh-data and per-candle deduplication gates. It assigns the next candle epoch as the target.
- The signal expiry is anchored to target-candle open + 30,000 ms. The Mini App alert toast and signal panel use the server's `signalExpiresAt` so they clear at the same expiry rather than starting an unrelated 30-second timer.
- Forecast entry price is captured from the first Streaming tick of the target candle, not from the pre-close candle.
- Updated `main-market/public/signal.html` and `main-market/test/signal-timing.test.js` / `main-market/test/mini-app-ui.test.js`. Regression coverage includes PREPARE boundaries, T-5 boundaries, tick freshness, per-candle dedupe, exact target +30s expiry, Mini App UI text and inline-script parsing.
- Final code/UI commit: `a505d1b94275040efb316b573c3969586b86384a`; Render deploy `dep-dbos65ivcj2c739okm1g` reached `live`.
- Live verification: `/health` returned `ok:true`; `/signal` served the updated T-10/T-5/30-second instructions. This verifies deployment and page delivery, not actual handset sound/haptic timing or signal profitability.
- No broker execution, auto-order, OCR, APK, or Telegram chat-message delivery was added. Existing analyzer decision logic was not modified. Data-quality/freshness gates remain active.


## 2026-11-09 — Gemini Primary Analyzer + System Guard (isolated implementation branch)

- User approved Option 2: Gemini is the sole directional analyst; the existing application remains responsible for Twelve Data transport, source quality, streaming freshness, M1 timing, Mini App delivery, and manual-only use.
- Implementation branch: feature/gemini-primary-analyzer, created from production branch main-market. No production branch or Render service was changed in this implementation checkpoint.
- Replaced the live src/analyzer.js decision route with a source-quality gate followed by one Gemini decision. The old HMA/RSI deterministic CALL/PUT rule is no longer called by the production analyzer. The legacy ten-engine modules remain dormant and are not imported by the production decision path.
- Added src/gemini-analyzer.js: server-side Gemini REST generateContent, JSON response schema, explicit GEMINI_MODEL (default gemini-3.6-flash), one in-flight/cached request per symbol and latest closed-candle epoch, and strict response validation. No local directional fallback is allowed.
- Gemini receives the latest 54 closed M1 candles (50 context + 4 entry) and deterministic technical descriptors (EMA 9/21/50, RSI14, MACD, ATR14, support/resistance, candle body and recent closes). These are inputs only; no technical rule or other AI votes on the direction.
- Fail-closed behavior: absent GEMINI_API_KEY, Gemini API failure, malformed JSON, or invalid schema => STANDBY. System guards remain responsible for valid OHLC, sufficient history, candle freshness, streaming freshness, T-10 PREPARE, T-5 finalization, per-candle dedupe, and target candle +30s expiry.
- Render secret requirement before production merge/deploy: set GEMINI_API_KEY in the existing service environment. Optional GEMINI_MODEL defaults to gemini-3.6-flash. Do not place the key in GitHub, Mini App JavaScript, or chat.
- Health metadata now reports Gemini provider/model/configured status and declares Gemini as the sole analyzer. Mini App branding and analyzer validation note were updated; timing UI and Telegram session/API transport were not changed.
- Automated tests were rewritten to cover indicator inputs, JSON schema request, CALL/PUT output from mocked Gemini responses, per-candle request caching, malformed response fail-closed behavior, missing-key STANDBY, and preserved source guards.
- CI verification (2026-11-09): final code commit 85b1bd1155f0a1e373b4435814fe8c2a1457bc68 passed Main Market Checks run 42624874661 and Main Market Telegram Mini App Checks run 42624874644. Both ran 67 tests, 67 passed / 0 failed; npm install/postinstall syntax checks and the 50+4 Telegram Mini App wiring check passed.
- Production branch main-market and Render service remain unchanged. PR #39 is open and ready for review. Before merge, verify GEMINI_API_KEY is configured in Render without exposing its value; after merge/deploy, verify health metadata, a real Gemini API response, and authenticated Mini App polling. No live Gemini API call or market-performance/OOS validation has yet been performed.


## Sideway Trading Mode update (feature branch; pending PR validation)
- Branch: `feature/sideway-trading-mode`.
- Scope is limited to the Main Market Gemini analyzer prompt and its indicator payload. The existing source-quality/timing gate in `main-market/src/analyzer.js` remains unchanged; stale/missing candles or stale streaming data still return STANDBY before Gemini is called.
- SIDEWAY/UNCLEAR classification alone is no longer a reason for Gemini to choose STANDBY. The prompt now permits CALL/PUT only for evidence-backed range-edge setups: micro support/resistance over the latest 8 closed candles, short-term candle momentum/rejection, and RSI direction/change; at least two independent clues are required.
- EMA9/EMA21 are contextual rather than a mandatory veto for a confirmed range-edge reversal. RSI 45–55 can be considered with aligned short-term momentum; mid-range, indecisive candles, false breaks, insufficient room, or conflicting evidence remain STANDBY.
- Added indicator fields: EMA spread %, previous RSI and RSI change, 8-candle micro support/resistance and micro range. Existing EMA/RSI/MACD/ATR calculations and decision schema are retained.
- Gemini model, one-request-per-closed-M1-candle cache/single-shot behavior, T-5 scheduler, quota monitor, Twelve Data source, authentication and Mini App UI are not intentionally changed.
- Unit coverage added for the new indicator fields and a valid SIDEWAY CALL response. CI must pass before merge; production deploy occurs only after owner approval of the PR.


## 2026-11-10 — Lowered directional evidence threshold (isolated PR)
- Branch: `feature/sideway-one-plus-one-evidence`, based on the verified production baseline after SIDEWAY Trading Mode PR #48; production branch and Render service are unchanged.
- User-confirmed threshold: **one clear primary directional signal + one independent confirming signal** for CALL/PUT decisions. This replaces the prior requirement for at least two independent supporting clues in SIDEWAY/range setups.
- The prompt requires the confirming clue to come from a different evidence family; multiple descriptions of the same candle move cannot be double-counted. A support/resistance touch alone is not confirmation. Example: bullish rejection/short-term momentum at a range edge as primary, plus RSI14 slope/change or distinct follow-through as confirmation.
- Existing fail-closed source/data-quality and Streaming freshness gates, mid-range/indecisive/conflicting-evidence safeguards, Gemini model, single-shot-per-candle behavior, T-5 timing, Twelve Data, Mini App UI/auth, and quota monitor remain unchanged.
- Updated only `main-market/src/gemini-analyzer.js` prompt and `main-market/test/analyzer.test.js` prompt regression assertions. No merge or production deploy has been performed; CI and review are pending. The lower evidence threshold may increase signal frequency but does not establish accuracy or profitability.


## 2026-11-10 — Local EMA technical analyzer migration (PR pending)

- User supplied a Python/pandas EMA 3/8/50 crossover algorithm and explicitly limited the requested change to the analysis system; all other application behavior must remain unchanged.
- Implemented the same calculation in native JavaScript because the production service is Node.js (no pandas dependency):
  - EMA 3 fast, EMA 8 slow, EMA 50 trend filter.
  - CALL only when EMA 3 crosses above EMA 8 and latest closed price is above EMA 50.
  - PUT only when EMA 3 crosses below EMA 8 and latest closed price is below EMA 50.
  - Otherwise STANDBY.
- Replaced analyzeMarket Gemini request with the local deterministic calculation. Existing source-quality checks, closed-candle selection, streaming/REST freshness gates, T-5 scheduling, signal release gate, deduplication, notification path, Mini App UI, authentication, Twelve Data feed and Render service configuration were intentionally not changed.
- The Python volume column is not used by this EMA strategy; the JavaScript engine consumes the existing OHLC candles.
- The engine requires at least 51 closed candles for EMA 50; the current 54-candle guard already exceeds this.
- No Gemini HTTP request is made by the new analyzeMarket decision path. Legacy Gemini helper/quota modules and server health metadata have not been removed or relabeled in this isolated analysis-only change to avoid modifying unrelated server behavior; they should not be interpreted as the active signal decision engine after this change.
- This is not evidence of predictive accuracy. EMA crossover can still produce false signals; backtest, out-of-sample and paper-trading validation remain outstanding.
- Branch: feature/pure-technical-ema-3-8-50. Await CI and review before merge/deploy.


## 2026-11-10 — M1 entry timing and continuation strategy change (PR pending)

- User confirmed the broker chart is EUR/USD 1-minute (M1).
- Screenshot review identified the strategy's prior limitation: direction was emitted only on a fresh EMA 3/8 crossover with EMA 50 price-side confirmation. A mature multi-candle move could therefore remain STANDBY until a late crossover.
- New isolated branch: `feature/m1-trend-continuation-entry`.
- Updated `main-market/src/analyzer.js` to evaluate two symmetric entry families using closed M1 candles:
  - Trend continuation: EMA 3/8/50 aligned, last two closed candles agree directionally, latest close advances in that direction, minimum candle body confirmation, and price is not more than 1.25 ATR away from EMA 3.
  - Reversal confirmation: EMA 3/8 crossover, latest candle closes in the new direction, close is on the confirming side of EMA 50, and the same ATR extension guard passes.
  - Both CALL and PUT use mirrored conditions. No direction is inferred from the live/in-progress candle.
  - Overextended or weak-body moves remain STANDBY to avoid chasing price.
- Existing source-quality checks and server timing/stream freshness gates were not changed in this patch. T-5 finalization and fresh Streaming tick requirement remain; this strategy update does not yet remove that timing limitation.
- Added tests for bullish and bearish continuation symmetry in `main-market/test/analyzer.test.js`.
- Validation pending: GitHub Actions CI and Render deploy. No live trade performance, accuracy, or profitability claim is made. No broker auto-ordering is added.


## 2026-11-10 — EMA5-only Trend Flow (user-approved production change; validation pending)
- User explicitly approved replacing EMA5/EMA20 directional gating with EMA5-only position logic for Main Market M1.
- Implementation branch: `feature/ema5-only-trend-flow`, based on current production `main-market`.
- CALL: latest closed M1 close above EMA5, EMA5 rising, and bullish candle/close momentum.
- PUT: latest closed M1 close below EMA5, EMA5 falling, and bearish candle/close momentum.
- EMA20 is retained only as an informational metric; it does not gate or veto CALL/PUT.
- Removed the EMA5 ATR-proximity requirement, exact touch/wick requirements, and all EMA20 direction/slope gates.
- Existing source-quality/freshness guards, closed-candle analysis, T-10 PREPARE, T-5 finalization, per-candle deduplication, 30-second signal hold, Twelve Data pool, Telegram Mini App authentication and manual-only operation remain unchanged.
- Added regression tests proving CALL/PUT can pass when EMA20 is on the opposite side, and that ATR proximity/touch/wick checks are not required.
- Pending: run full CI, review PR, merge to `main-market`, verify Render deploy and live endpoints. No claim of predictive accuracy or profitability; OOS/backtest/paper-trading validation remains outstanding.


### EMA5-only rollout verification — 2026-11-10
- PR #64 merged to `main-market`; merge commit: `dec4dc0fcedcdb2704ee6d98093cf4bc2d36297a`.
- GitHub Actions: Main Market Checks and Main Market Telegram Mini App Checks both passed after fixes; 83 tests passed, 0 failed.
- Render service `ai-signal-radar-main-market` deployed merge commit `dec4dc0fcedcdb2704ee6d98093cf4bc2d36297a` to `live`; deployment ID `dep-dbpb97942hec73dakfng`.
- Render build logs confirm 83/83 tests passed, build successful, and process started with `[EMA5 ONLY TREND FLOW ANALYZER] MAIN MARKET v2 listening on 10000`.
- Live `/health` returned `ok:true`, version `2026-11-10-ema5-only-trend-flow-v1`, Twelve Data pool 10/10 available, and `emaTrendRole=INFORMATIONAL_ONLY`; Mini App branding also showed EMA5 ONLY TREND FLOW.
- Live `/api/public/signal` returned `strategy=EMA5_ONLY_TREND_FLOW`, EMA5 position/slope/momentum metrics, and a fresh streaming feed. At the observation time, the candidate was awaiting the T-5 finalization window as designed.
- Follow-up commit `31ba306378674644167f399b170744922c3c09e0` corrected both health architecture fields to `EMA5_ONLY_TREND_FLOW` and `SOURCE_GATE_TO_EMA5_ONLY_TREND_FLOW_TO_TIMING_GUARD`; Render deploy `dep-dbpb9u67bikc73dcmjrg` reached `live`. Final documentation commit `427406fc250967e7d49c6cb0e22713cb04d1a17b` also reached `live` as deploy `dep-dbpb9vbnv7mc73bhr830`.
- No external broker orders are placed. OOS/backtest/paper-trading validation remains outstanding.


## 2026-11-10 — Multi-Stage Reversal Detection (isolated feature branch; PR validation pending)

- User approved Dual-Stage Warning & Confirmation (three visible states): TREND, REVERSAL_WARNING, REVERSAL_CONFIRMED for EUR/USD M1 Main Market.
- Feature branch: feature/multi-stage-reversal-detection, created from production main-market. No production branch or Render service was changed.
- Important baseline reconciliation: the current production main-market after PR #64 is EMA5-only local analysis; the Gemini helper exists but was not active in the live decision route. The user explicitly requested Gemini for this feature, so this branch reactivates Gemini as the sole directional analyst, with EMA5 and reversal detection as deterministic system guards. The production branch remains untouched.
- Added main-market/src/reversal-detection.js:
  - TREND uses closed M1 price position and EMA5 slope.
  - REVERSAL_WARNING is an early non-directional caution based on RSI divergence, rejection wick, or fading short-term momentum; it suppresses continuation signals and does not issue an opposite-side order signal.
  - REVERSAL_CONFIRMED requires a closed M1 close beyond the previous six-candle micro swing high/low.
- Updated main-market/src/analyzer.js to retain the existing source-quality/freshness gate, pass the 54 closed M1 candles and technical context to Gemini, require Gemini agreement with EMA5 during TREND, suppress directional output during REVERSAL_WARNING, and require Gemini to agree with the confirmed reversal direction during REVERSAL_CONFIRMED. EMA20 is not a directional filter.
- Updated the Gemini prompt with EMA5 and reversal-stage semantics; updated health architecture metadata to report Gemini + multi-stage reversal; added syntax check for the new module.
- Added unit tests for Gemini integration, early warning before EMA5 cross, confirmed swing break, insufficient history, and existing data guards. GitHub Actions results are pending; no test pass is claimed until CI completes.
- No Telegram chat messages, APK, OCR, OTC, broker execution, or Render deployment changes are included. Manual trading only. No predictive accuracy or profitability is claimed; backtest/OOS/paper validation remains required.

- PR #65 is open and marked ready for review: https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/pull/65. It has not been merged; no Render deployment or production change has occurred.


## 2026-11-10 — EMA5 Slope Reversal, S/R Fakeout & Strict Sideway Standby

- Extended the existing isolated feature/multi-stage-reversal-detection branch / PR #65; production main-market is unchanged.
- EMA5 Slope Reversal:
  - Detects a closed-candle EMA5 slope sign shift from negative/flat to positive or positive/flat to negative.
  - Requires matching price position/candle momentum and an independent Gemini decision in the same direction before CALL/PUT can pass.
- Support/Resistance Fakeout:
  - BEAR_TRAP: price sweeps below the prior six-candle Swing Low, closes back above it with a lower-wick rejection, and EMA5 turns positive; candidate direction CALL.
  - BULL_TRAP: price sweeps above the prior six-candle Swing High, closes back below it with an upper-wick rejection, and EMA5 turns negative; candidate direction PUT.
  - Gemini must agree with the candidate direction; wick sweeps alone cannot trigger a signal.
- Strict market-clarity guard:
  - Flat/tight EMA5 conditions and weak mid-range conditions return SIDEWAY_STANDBY before Gemini is called.
  - SIDEWAY/UNCLEAR and REVERSAL_WARNING states cannot emit directional signals.
  - Gemini prompt explicitly forbids range-edge trading while the deterministic guard says SIDEWAY.
- Mini App displays EMA5 SLOPE REVERSAL, BEAR TRAP → CALL, BULL TRAP → PUT, and SIDEWAY STANDBY states.
- Updated package architecture metadata and /health architecture identifiers to describe Gemini-primary + EMA5 slope/fakeout + strict standby.
- Added tests for both slope-shift directions, both fakeout directions, Gemini agreement/disagreement, and no-Gemini-call sideway blocking. Existing source freshness, 54-candle analysis window, T-10/T-5 timing, 30-second signal hold, API pool, Telegram Mini App, and manual-only constraints remain intended to be unchanged.
- Validation status: awaiting GitHub Actions for the final feature-branch commit. PR #65 is not merged; no Render deployment or Production change has occurred. Obtain explicit workspace confirmation before accessing the Render account. Backtest/OOS/paper-trading validation remains outstanding; no profitability or accuracy claim.


### Validation update — 2026-11-10
- Final feature head before this handoff note: 62b0c341f0d05eba16814998e46110d4d56e8c34.
- GitHub Actions Main Market Checks run 598 passed: 93 tests, 0 failures.
- GitHub Actions Main Market Telegram Mini App Checks run 266 passed: 93 tests, 0 failures; 50+4 wiring and syntax checks passed.
- PR #65 remains open, mergeable, and targets main-market. It is not merged.
- Render workspace discovery returned one workspace, “กินนอน's workspace”; user confirmation is still required before reading or mutating Render resources. Production service remains srv-dbjls149v7es73ag0k4g on main-market.
- No production deployment has occurred. Merge/deploy must wait until Render workspace is confirmed and the service's current configuration/deploy state is checked.


## 2026-11-10 — API pool / 100-candle upgrade
- Implemented on isolated branch experiment/main-market-100cand-ws5s-20261110; production branch is unchanged until PR merge.
- Twelve Data REST requests now rotate round-robin across healthy configured API keys, with existing cooldown/failover preserved. WebSocket continues to use one active key for the one selected pair and reconnects/fails over on errors.
- REST history outputsize increased to 100 closed M1 candles; candle buffer increased to 110 to retain a live candle. Minimum decision window remains 54 closed candles (50 context + 4 entry).
- Local live-feed watchdog now checks every 5 seconds; it does not poll REST. REST resync remains every 180 seconds, estimated 480 one-symbol time_series credits/day.
- Ten API keys do not imply 10x account quota; confirm actual key count and entitlements from /health and Twelve Data account usage after deploy.
- No Mini App frontend/UI/auth/session/connection/control/timing/alert files changed. Scoring threshold 65/45 and signal timing remain unchanged.
- Changelog: main-market/API-POOL-100-CANDLE-UPGRADE-2026-11-10.md. Tests updated for 100-candle retrieval, round-robin REST rotation, and quota-safe cadence.
- Pending: PR checks, merge authorization already given by user for this task, Render deploy, /health and live feed verification, then user-side Mini App retest.

## 2026-11-10 — API pool / 100-candle upgrade deployed and verified
- PR #73 merged as commit f6e1f287bc1a8a1bf7b046cb8bb20ad1a8e0b565. Its first Render build correctly caught one stale test assertion still expecting HISTORY_CANDLES=54; production remained on the previous live deploy.
- PR #74 updated only the analyzer test expectation to HISTORY_CANDLES=100 and MAX_CANDLES=110 while preserving MIN_CLOSED_CANDLES=54. Merged commit: 3c17ece5c92f9d0b15219c6e3aa07cfa5ad28469.
- Successful Render deploy: dep-dbpgqpgae00c73ebp7c0, status live, service ai-signal-radar-main-market.
- Render build-time tests: 100 tests, 96 passed, 0 failed, 4 skipped; postinstall JavaScript syntax-check chain completed and Render reported Build successful.
- Live /health verified version 2026-11-10-api-pool-100-history-v1; Twelve Data keys configured 10/10 and available 10/10; historyCandles=100; minimumClosedCandles=54; livePriceCheckSeconds=5; restRefreshSeconds=180; estimatedRestCreditsPerDay=480; restRotation=ROUND_ROBIN.
- Live /api/public/signal verified EUR/USD, API ONLINE, dataMode STREAMING, tickAgeSeconds=2, requiredCandles=54, and monitoring=true. Render startup log also confirmed REST returned 100 candles.
- First failed deploy dep-dbpgpvdg1s2s73ce7dt0 is superseded by the successful live deploy; do not treat it as the final state.
- No Mini App frontend/UI/auth/session/connection/control/alert files changed. User-side Telegram Mini App visual/interaction retest remains pending; no claim of device verification.

## 2026-11-10 — Loss Recovery shadow-mode implementation (isolated feature branch)

- Branch: `feature/main-market-loss-recovery-shadow-20261110`, based on production `main-market`.
- Backend-only: no files under `main-market/public/` changed; Mini App UI, authentication/session, WebSocket transport, Start/Stop, countdown, alerts and displayed signal flow remain untouched.
- Forecast outcomes now use the target M1 candle OPEN against CLOSE: CALL/PUT become WIN/LOSS, equal prices become FLAT, and invalid/incomplete OHLC becomes UNKNOWN. The previous first-tick entry-price dependency was removed.
- Added `main-market/src/recovery.js`: a normal LOSS arms a bounded shadow window; the next fresh signal that independently passes the existing score threshold 65, data-quality, kill-switch and T-5 timing gates is tagged internally as the single shadow recovery attempt. It waits at most three M1 signal windows.
- A shadow attempt is settled once after its one-minute target candle closes. WIN/LOSS/FLAT/UNKNOWN all close the attempt; a recovery LOSS never arms another recovery. No Martingale, stake changes, forced reverse direction, lowered threshold, broker execution, or additional signal is introduced.
- Shadow mode only classifies an already-existing qualifying signal in backend forecast history; it does not add or alter any Mini App signal. This is measurement-only and not yet an active recovery alert.
- Recovery state and forecast history are in-memory per pair and reset on process restart; no persistence service is introduced in this phase.
- Added unit tests for open/close outcomes, invalid data, loss arming, expiry, one-attempt enforcement and no re-arming after recovery.
- CI/PR review required before any merge. This implementation step does not merge or deploy; production remains unchanged.

- CI follow-up: the first PR run passed all 106 tests (102 passed, 4 skipped) and Main Market Checks, but the Telegram Mini App workflow failed on its stale `HISTORY_CANDLES = MIN_CLOSED_CANDLES` assertion. The live Main Market config intentionally retains 100 history candles while the analyzer decision window is 54. The isolated PR updates only that workflow assertion to 100 and adds a syntax check for the recovery module; no Mini App source or behavior is changed.


## 2026-11-10 — Recovery shadow health metadata

- Follow-up branch `fix/main-market-recovery-health-metadata-20261110` adds explicit `/health.recovery` status and updates the service version string to `2026-11-10-api-pool-100-history-recovery-shadow-v1`.
- This is observability-only: it does not change recovery state transitions, scoring, signals, API behavior, or any Mini App files.
- Reports SHADOW_ONLY, M1 open-to-close grading, 65-point existing threshold, one attempt per normal LOSS, three-candle wait limit, no Martingale, no additional signals, and in-memory per-pair state reset on process restart.


## 2026-11-10 — Loss Recovery activated (existing signal pipeline)

- Branch: `feature/main-market-recovery-live-20261110`, based on current production `main-market`.
- Promotes the Recovery state machine from SHADOW_ONLY to ACTIVE. A normal forecast LOSS arms one bounded recovery window; the next independently qualifying existing CALL/PUT signal (same 65 threshold, source-quality, kill-switch and T-5 timing guards) is tagged RECOVERY_ACTIVE and settled from the target M1 candle OPEN to CLOSE.
- Recovery can be attempted once per normal LOSS, waits at most three M1 windows, and never re-arms after a recovery attempt (whether WIN/LOSS/FLAT/UNKNOWN). No Martingale, stake change, forced reverse, lowered threshold, broker execution, or additional signal.
- The recovery attempt uses the same existing signal pipeline and signal delivery; no new alert channel or Mini App UI is added. Backend API and /health expose recovery mode/status only.
- Mini App assets, UI, Telegram auth/session, transport, Start/Stop, countdown and alert behavior are unchanged.
- Outcome is a market-price proxy using Twelve Data target-candle open/close, not proof of the user's broker fill or realized P&L. State/history remain in-memory per pair and reset on process restart.
- Requires CI and PR review before merge/deploy.


## 2026-11-13 — Main Market price-action analyzer enhancement (isolated feature branch)

- User approved adding three supporting evidence families to the current Main Market analyzer: Market Structure BOS/CHOCH, Candle Confirmation (body/wicks/close location), and Momentum Exhaustion. No single family may independently force CALL or PUT.
- Branch: `feature/main-market-structure-candle-exhaustion-20261113`, based on the currently deployed `main-market` branch commit tree.
- Added `main-market/src/price-action-confirmation.js`, using only the supplied closed M1 OHLC candles. BOS/CHOCH compares the latest close with the preceding six-candle swing and labels the break relative to the prior short-term trend. Candle confirmation scores directional body, close location and rejection wicks. Momentum exhaustion scores EMA5-to-ATR extension, body contraction, same-direction run length and opposing wick.
- Blended the evidence inside existing score components only: Trend Context 20 now blends its existing trend evidence with BOS/CHOCH; Proximity/Momentum 20 blends the existing proximity/momentum evidence with candle confirmation and exhaustion-aware freshness. Original component budgets remain 30/30/20/20, total 100; CALL/PUT 65 and PREPARE 45 unchanged. Existing S/R fakeout and EMA5 slope components remain.
- No independent signal output, no new direction override, and no single indicator hard-block. Existing Choppy/ATR kill switches remain the only scoring kill switches.
- Source-quality gate, 50+4 closed-candle window, 100-candle history, Twelve Data, streaming freshness, T-10 PREPARE, T-5 finalization, 30-second hold, signal dedupe, Telegram Mini App UI/auth/session, notification sound/vibration and manual-only broker behavior are preserved. No files under `main-market/public/` were changed.
- Updated health/architecture metadata and analyzer validation note to describe the added evidence. Added deterministic tests for BOS, CHOCH, candle confirmation, exhaustion, invalid data and unchanged component budgets/thresholds.
- Pending: CI and PR review; only after both Main Market and Telegram Mini App checks pass should this merge and trigger Render deploy. Then verify `/health`, `/api/public/signal`, `/signal`, fresh streaming feed and unchanged T-10/T-5/30s behavior. Predictive accuracy and profitability remain unvalidated; user-side Telegram device testing is still required.


## 2026-11-16 — V1 + BB Pure Scalper cooperative analyzer (in progress)

- Preserve the original V1 implementation and commit `a333a1dd4a33e70ddb5e2418c17927d0fc57363e`; work is isolated on branch `feature/v1-bb-cooperative-analysis` created from `main-market`.
- Additive module `main-market/src/bb-pure-scalper.js`: Bollinger Bands SMA(20), 2 population standard deviations; closed M1 candle only; reversal candidate requires outer-band touch/pierce, close back inside, wick ratio >= 0.35, and directional candle confirmation.
- V1 Partial Scoring remains the primary decision authority and retains original 30/30/20/20 component weights and 65/45 thresholds.
- BB Pure Scalper is supplementary only: may add up to 10 confirmation points when a strong BB rejection (score >= 65) agrees with V1; cannot create CALL/PUT by itself. A strong opposite BB rejection forces STANDBY. Choppy/ATR/data/timing guards remain in force.
- Mini App displays BB(20,2) state, score, and bonus in the scoring breakdown; no chat messages and no broker execution.
- New tests: `main-market/test/bb-pure-scalper.test.js` covering no-touch neutrality, touch without confirmation, upper-band PUT rejection, lower-band CALL rejection, and insufficient history.
- New branch commits include module, integration, package architecture metadata, health metadata, Mini App display and tests. Automated test/build, PR review, Render deployment, live endpoint and Android Telegram device verification are still pending. Do not claim deployed or production validated until each gate is verified.


## 2026-11-16 — V1 + BB cooperative deployment checkpoint

- Merged cooperative implementation via PR #125; fixed the two stale Mini App header assertions via PR #126.
- Live Main Market deployment: Render deploy `dep-dbt9hsijnfac73d4a69g`, commit `69955a6866ed970ffad93705b13a97818f705853`, status `live`.
- Render build/install passed: `npm test` reports 123 tests, 119 passed, 0 failed, 4 skipped; subsequent JavaScript syntax checks and build completed successfully.
- Live `/health` verified version `2026-11-16-v1-bb-cooperative-v1`; architecture reports two cooperative analyzers, V1 primary, BB(20,2) supplementary, maximum +10 confirmation points, no standalone BB direction, conflict policy STANDBY.
- Live `/signal` serves the updated Telegram Mini App HTML and labels V1 + BB Pure Scalper.
- Live `/api/public/signal` verified EUR/USD, M1, Streaming, 54/54 closed candles, API ONLINE, Twelve Data pool 10/10 ready. Current snapshot was STANDBY with V1 PUT score 61.7 and BB TOUCH_WITHOUT_CONFIRMATION (bonus +0), correctly withholding a signal until confirmation and score/timing requirements are met.
- Not yet verified: actual Telegram Android device session, sound permission, vibration, and end-to-end alert delivery. User must open the Mini App in Telegram and tap Start / enable sound to complete device acceptance.
- Signal release remains manual-only and not out-of-sample validated. Do not claim predictive accuracy or Production-Ready.


## 2026-11-16 — Independent V1 + BB Pure Scalper revision (implementation branch)

- User requested V1 and BB Pure Scalper to analyze and emit signals independently because the prior BB confirmation rules were too strict and missed entries.
- Root cause found in the previous deployed source: `main-market/src/advanced-scoring.js` imported BB into V1 scoring, added up to 10 BB bonus points, and forced V1 to STANDBY on strong BB/V1 disagreement. This did not satisfy the requested independent-engine architecture.
- Created isolated implementation branch: `feature/v1-bb-independent-20261116`; production branch `main-market` has not yet been changed by this revision.
- V1 scorer decoupled: its original four component scores (30/30/20/20), thresholds (65/45), Choppy and ATR kill switches remain internal to V1; no BB bonus, BB veto, or BB dependency remains in `advanced-scoring.js`.
- BB Pure Scalper changed to an independent BB(20,2) early-touch reversal engine. A band touch plus one soft cue (close reclaim, wick ratio >= 0.18, or first directional momentum turn) can produce its own CALL/PUT candidate. A touch without any cue remains WATCH/STANDBY. BB no longer needs V1 agreement and can run with its own 21-closed-candle source gate.
- Server evaluates V1 and BB separately, maintains independent T-5 signal states and alert IDs, and exposes `engineResults` and `activeSignals` in the Mini App API. If directions conflict, both engine results remain visible separately; the aggregate top-level signal stays STANDBY rather than concealing either engine.
- Shared safety remains: validated Twelve Data source freshness/quality, closed M1 candle inputs, T-5 live Streaming freshness, and 30-second signal hold. No Telegram chat messages and no broker order execution.
- Mini App UI now has separate V1 Original and BB Pure Scalper cards, per-engine WATCH/CALL/PUT status, and per-engine sound/vibration alert deduplication.
- Added tests for V1/BB score isolation, BB early touch with a small wick, and a touch without a reversal cue. Tests/build/deploy/device behavior are not yet verified at this checkpoint.
- Next: inspect diff, run all `main-market` tests and syntax checks, create/validate PR into `main-market`, merge only after checks pass, verify Render deploy and live `/health`, `/api/public/signal`, and Mini App payload. Then ask user to open the Telegram Mini App for the final Android sound/vibration test.
- Do not label this release validated or Production-Ready until real Telegram device testing and chronological paper-trading/out-of-sample validation are complete.


## 2026-11-16 — Independent V1 + BB build-failure corrections

- PR #127 was merged to `main-market` as commit `65d77fe969ddff0a19637b9e1006ff2ef33a006e`, but Render Build failed and the prior live deployment remained active.
- Build logs show the full test suite ran 126 tests: 115 passed, 7 failed, 4 skipped. Failures were test expectation/fixture mismatches after changing BB from strict confirmation to independent early-touch behavior, plus one strict floating-point equality assertion. The source syntax checks did not run because `npm test` exited non-zero.
- Created correction branch `feature/fix-independent-bb-tests-20261116` from the merged `main-market` commit.
- BB strong rejection cases retain status `REJECTION_CONFIRMED`; relaxed one-cue entries use `EARLY_REVERSAL_CANDIDATE`.
- Updated legacy BB tests to expect the new one-cue behavior and to use a true no-reversal-cue fixture. Updated the V1 isolation assertion to use a floating-point tolerance.
- Updated Mini App UI tests to verify separate V1/BB engine cards and the independent `engineResults` / `activeSignals` payload rather than the old cooperative BB property.
- Next: merge only after checking correction diff; let Render run all tests and syntax checks. If successful, verify live `/health`, `/api/public/signal`, and `/signal` page and confirm the new version/engine metadata. The actual Android Telegram alert and vibration test still requires the user to open the Mini App.


## 2026-11-16 — Independent engine deployment verified

- PR #128 merged as `224e720fc3a6e6b20e660c4b87b8da4a9d16e28c`.
- Render deployment `dep-dbt9sj95efls73fjocag` is LIVE for service `ai-signal-radar-main-market`.
- Build/test result: 126 tests, 122 passed, 0 failed, 4 skipped. The build command then completed syntax checks and uploaded successfully.
- Live `/health` returned `ok:true`, version `2026-11-16-v1-bb-independent-v2`, architecture `V1_AND_BB_PURE_SCALPER_INDEPENDENT`, 2 engines, BB may create its own signal, and Twelve Data pool 10/10 available.
- Live `/api/public/signal` returned EUR/USD, M1, API ONLINE, Streaming fresh, 54/54 required closed candles, and separate `engineResults.V1` / `engineResults.BB` fields. Snapshot showed a V1-held CALL while the latest V1 scan had moved to a PUT PREPARE candidate; the 30-second hold was correct but the per-engine reason/score could be confusing.
- Created `feature/active-signal-clarity-20261116` to label active held signal separately from latest candidate and to retain the score/reason that produced the held signal. This clarification is not yet deployed.
- `/signal` HTML is served and contains the new independent engine cards. Actual JavaScript session initialization, Telegram Android sound/vibration, and end-to-end T-5 alert delivery still require a real Mini App session on the user's device.
- Keep the current live build active until the clarity patch passes build and deploy. Do not claim out-of-sample validation or trading accuracy.


## 2026-11-16 — V1 PREPARE must not become a T-5 release

- Live API inspection after the independent-engine deployment exposed a release-gate bug: a V1 `PREPARE` candidate with a 45–64 score could be promoted at T-5 because the server treated its `prepareSignal` as a final directional signal.
- Created branch `fix/v1-prepare-not-final-signal-20261116`.
- Server now distinguishes `finalSignal` (only V1/BB candidate `CALL` or `PUT`) from `candidateSignal` (which may include V1 PREPARE for watch display). T-5 finalization uses only `finalSignal`.
- V1 remains CALL/PUT only at >=65; 45–64 remains PREPARE/watch and cannot be dispatched. BB remains independently eligible under its BB touch/reversal rule.
- Version bumped to `2026-11-16-v1-bb-independent-v3`; added a regression test ensuring PREPARE cannot be promoted.
- This fix is not yet deployed. Merge and verify Render tests/build before treating the new V1 threshold guard as live.


## 2026-11-16 — V1 Entry Timing Quality Guard (validation pending)

- User reported that V1 sometimes waits a long time, then enters at visibly poor/late moments while apparently better opportunities are missed.
- Audited the current independent V1/BB source. V1 already blends BOS/CHOCH, candle confirmation and momentum exhaustion into the original 30/30/20/20 score, but those remain supporting score evidence and did not independently stop late continuation entries.
- Created isolated branch feature/v1-entry-timing-quality-20261116 from the deployed main-market baseline commit 98cfb17bd8df5591d02a16375e728b9482c9aa27.
- Added main-market/src/entry-timing.js and integrated a V1-only late-entry guard. It preserves direction scores and 65/45 thresholds; when extension from EMA5 is at least 1.25 ATR with mature-run / exhaustion evidence, V1 is held at PREPARE until a better pullback/reversal setup. Extreme extension >=1.8 ATR with a same-direction run >=2 also waits.
- BB remains independent and unchanged. Twelve Data, source-quality guard, Mini App UI, T-10/T-5 timing, 30-second hold, sound/vibration and broker-manual-only behavior are untouched.
- Added tests for late continuation suppression, fresh pullback eligibility, opposite-direction movement, invalid inputs and score-to-entry gating. Package postinstall now syntax-checks the new module. Health metadata version: 2026-11-16-v1-bb-independent-v4-entry-timing.
- Pending: PR CI test results, code review, merge/deploy, Render live health/API/UI verification, and user-side Telegram Mini App sound/vibration test. Do not claim win-rate improvement or out-of-sample validation from this guard.


## 2026-11-16 — V1 Strong Pressure Early Entry (validation pending)

- User requested V1 alone enter earlier when buying or selling pressure is strong; BB must remain independent.
- Created isolated branch feature/v1-strong-pressure-early-entry-20261116 from current main-market.
- Added src/strong-pressure.js: closed-candle OHLC proxy based on directional body ratio, close location, body/ATR and EMA slope or BOS/CHOCH alignment. It does not claim to measure actual volume/order flow.
- V1 can now use a conditional early-entry threshold of 58 (normal remains 65) only when strong pressure passes, direction score gap >=8, and choppy, ATR-spike, and late-extension guards all pass. The existing wait-for-pullback protection is never bypassed. PREPARE remains 45.
- BB, shared source quality, T-10/T-5 timing, 30-second hold, alerts, sound/vibration and Mini App UI remain unchanged.
- Added unit tests and health metadata version 2026-11-16-v1-bb-independent-v5-strong-pressure.
- Pending CI, PR review/merge, Render deployment, live endpoint and Telegram Mini App verification. This change has not demonstrated better win rate; use demo/paper testing.


## 2026-11-17 — Two-second live M1 candle reassessment (validation pending)

- User confirmed the desired behavior: the four Main Market analyzers should reassess the live EUR/USD M1 direction every two seconds while the current candle is forming.
- Isolated implementation branch: `feature/live-m1-2s-reassessment-20261117`, based on production `main-market` commit `1a6e5733eda88d1467534078880d4f79c7e9b0d0`. Production branch and Render service remain unchanged.
- Root cause: Twelve Data price Streaming already updates the in-memory forming M1 OHLC on every tick, and the old local timer ran every 250ms; however V1, BB, Trend Rider and Engine 4 were all passed closed candles only. Repeating the same closed-candle calculation faster did not let the engines react to intrabar price movement.
- New design: each fresh WebSocket tick updates the in-memory candle; a local two-second timer creates a validated, non-mutating provisional snapshot of the current M1 candle and supplies the same 54 closed candles plus that preview to all four analyzers. Stale, malformed, or wrong-minute previews are rejected.
- No Twelve Data REST polling increase: `REST_SYNC_SECONDS=180` remains unchanged; WebSocket remains event-driven; the five-second live-price watchdog and ten-second WebSocket heartbeat remain unchanged. No new external AI/Gemini API calls are introduced; the four engines remain local deterministic analyzers.
- Existing T-10 PREPARE, T-5 finalization, fresh-tick guard, per-candle dedupe, manual-only behavior, and 30-second hold are intended to remain unchanged. Engine 4 UI dedupe/hold handling was adjusted so intrabar direction changes cannot cause repeated alerts and its hold survives the target-candle boundary.
- Added tests for live preview freshness/OHLC validation, V1 preview gating, BB/Trend Rider preview input, and Engine 4 target timing. Render CI/build, PR review, live endpoint verification, and Telegram Android device testing are still pending.
- Do not merge or deploy until CI passes and the resulting preview/T-5 behavior is reviewed. Do not claim improved win rate or predictive accuracy without chronological paper-trading/out-of-sample evidence.


### Validation checkpoint — PR #152

- PR: https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/pull/152
- Initial CI exposed one stale UI test that still expected Engine 4 to receive closed candles only and asserted that Engine 4 had no sound/vibration. The test was corrected to match the already-approved Engine 4 sound/vibration behavior and the new live-preview input.
- Latest successful CI before this documentation checkpoint: commit `07e5600d874dca7d6f04a4a7b90da44407461d59`; Main Market Node Tests passed 174 tests (170 passed, 0 failed, 4 skipped); Main Market Checks passed; Telegram Mini App Checks and syntax checks passed.
- PR remains open and unmerged. Production `main-market` still points to base commit `1a6e5733eda88d1467534078880d4f79c7e9b0d0`; no Render deployment has been triggered.
- Next: rerun checks against the final PR head, then request/confirm production merge and deploy. After deployment, verify `/health` reports a two-second live analysis interval, `/api/public/signal` reports `LIVE_M1_PREVIEW` when fresh ticks arrive, and perform Telegram Android T-10/T-5/sound/vibration tests.


## 2026-11-19 — Engine 4 first-23-second evidence-only live verification

- PR #181 merged to `main-market`; production commit: `dff5f134e3622aaeef7218c865a9871b4ba90e51`.
- PR #182 merged to `main-market` to align the architecture test assertions; current deployed commit: `0cefa7f694d0ea1a80ec9f331e23590c40577678`.
- Render service `ai-signal-radar-main-market` deployment `dep-dbvas3ui0phs73cg6n5g` reached `live`.
- Render build ran the complete Node test suite: 196 tests, 192 passed, 0 failed (4 skipped); build successful.
- Live `/health` returned version `2026-11-19-engine4-first23s-evidence-only-v2`; Engine 4 metadata confirms a first-23-second collection window `[0,23)`, decision at 23s, and dispatch cutoff before 30s.
- Live `/api/public/signal` returned a current Engine 4 PUT sample. Render logs recorded Engine 4 candidate finalization at `2026-11-19T08:07:23.204Z` and Mini App polling availability at `08:07:23.205Z`, about 23.2 seconds after the candle opened. This verifies one live example, not every candle or predictive accuracy.
- The sampled signal had low heuristic evidence strength (score 10); do not interpret score as a win probability.
- No broker order is executed; Mini App displays manual-entry signals only.
- V1, BB, Trend Rider, sound/vibration, and existing UI behavior were not intentionally changed.
- Remaining validation: observe multiple consecutive M1 candles and record entry-to-close outcomes before drawing conclusions about accuracy or reliability.


## 2026-11-19 — Engine 4 previous closed M1 context addition

- User approved adding the immediately preceding closed EUR/USD M1 candle as supporting context for Engine 4.
- Implementation scope: production `main-market` branch only; no edits to V1, BB, Trend Rider, Mini App UI, alerts, sound/vibration, signal hold, Twelve Data cadence, other projects, or broker execution.
- Engine 4 continues to derive CALL/PUT direction exclusively from the current forming M1 candle's first-23-second evidence (price displacement 40%, tick imbalance 35%, body 15%, close location 10%).
- The immediately previous fully closed and adjacent M1 candle is used only to adjust heuristic evidence strength by up to ±10 points: alignment adds support; conflict reduces strength. It cannot change the direction or create a CALL/PUT when the current candle has no directional edge.
- Stale, malformed, non-adjacent or still-forming prior candles are ignored. No older candle history is used for this contextual feature.
- Implementation branch: `feature/engine4-previous-closed-m1-context-20261119`. Validation and Render deployment status must be appended only after verified.


### Validation and deployment — PR #184

- PR #184 merged to `main-market`; runtime commit: `6ed7da5cbbf3916f728eaf0625209812ae4a1d58`.
- GitHub Actions checks passed: Main Market Checks, Main Market Node Tests, Main Market Recovery Tests, and Telegram Mini App Checks.
- Render deploy `dep-dbvbigivcj2c73cbomf0` reached `live`; build log reports 199 tests, 195 passed, 0 failed, 4 skipped; build successful.
- Live `/health` returned version `2026-11-19-engine4-first23s-plus-previous-m1-context-v3` and the new adjacent closed-M1 context metadata.
- Live `/api/public/signal` later showed Engine 4 at elapsed second 24 with CALL, the prior closed candle marked as opposing context, and a context adjustment of -10 points. The live direction remained CALL, confirming the previous candle adjusted evidence strength without reversing the current-candle direction in this sample.
- This is a deployment/integration smoke test only, not proof of improved predictive accuracy. Continue paper/demo observation over consecutive M1 candles and compare entry-to-close outcomes.


## 2026-11-23 — Engine 4 next-candle forecast change (PR #202)

- Isolated implementation branch: `feature/engine4-next-candle-close-forecast`.
- Engine 4 now waits for a new M1 candle to begin (confirming the prior candle has closed), then analyzes the three latest completed M1 OHLC bodies only.
- Direction is based on aggregate upward vs downward candle-body movement. A tie, missing candle history, misaligned candles, stale stream, or a decision arriving after the first 5 seconds of the target candle produces no signal.
- CALL/PUT is forecast for the newly opened M1 candle and held until 30 seconds after that candle's open.
- Removed the old Engine 4 intrabar tick-path accumulation. Engine 1–3 analyzers, shared alert pipeline, sound/vibration, and manual-only/no-broker behavior are intended to remain unchanged.
- Updated Mini App copy, health metadata, package architecture label, and Engine 4 unit tests.
- Pull request: https://github.com/0953922631n5566-ctrl/AI-UNIVERSAL-SIGNAL-RADAR-/pull/202
- Status: PR open and not merged; no GitHub Actions workflow runs were returned for the head commit. Tests are added but not independently executed in this task. Render production service remains on its existing deployed version; no production deployment performed.


## 2026-11-23 — Engine 4 live-momentum next-M1 entry (new request)

- User explicitly changed the requirement: Engine 4 must not wait for three fully closed M1 candles. It should detect a clear opportunity from the currently forming M1 candle and prepare CALL/PUT for the next M1 candle as soon as it begins.
- Isolated branch: `feature/engine4-live-momentum-next-m1-20261123`.
- New Engine 4 direction source: current forming M1 OHLC body direction, body/range strength, and close location. No historical three-candle lookback is required.
- Initial quality gate: wait at least 5 seconds into the source candle; body >= 0.4 EUR/USD pips; body/range >= 0.55; directional close location >= 0.72; heuristic score >= 65. Weak or ambiguous candles produce no signal.
- Once qualified, latch one direction for the immediately following M1 candle. Dispatch only in the target candle's first 5 seconds, require a fresh Streaming tick, and hold the signal for 30 seconds from target candle open.
- The pending Engine 4 forecast survives the minute rollover and is consumed at target open. Sound/vibration/shared alert pipeline/manual-only/no-broker behavior are retained. Engine 1–3 analyzers and T-5 timing are not intentionally changed.
- Important: a directional heuristic is not a guarantee of profit. Verify with live demo/paper observations and consecutive entry-to-close outcomes before using real funds.
- Validation/deployment status: implementation and tests are being prepared on the isolated feature branch; do not test production until CI/build pass, PR is merged, and Render `/health` confirms `2026-11-23-engine4-live-momentum-next-m1-v1`.


## 2026-11-23 — Engine 4 target-boundary dispatch reliability follow-up

- Production smoke testing showed a newly restarted Render instance can receive its first Streaming tick more than 5 seconds after the minute boundary.
- Follow-up branch: `feature/engine4-live-m1-boundary-dispatch-20261123`.
- The Engine 4 pending forecast is now keyed to its target wall-clock M1 epoch. The local 250ms safety timer can evaluate and dispatch it during the target candle's first 5 seconds even if the candle-rollover tick has not arrived yet.
- Dispatch still requires a genuinely fresh Twelve Data Streaming quote (<=5 seconds old); stale prices are never used. Pending forecasts expire after the 5-second target window instead of remaining displayed as a stale WATCH.
- This is a reliability fix for Engine 4 only; Engines 1–3 T-5 behavior remains unchanged. CI and Render deployment verification are pending.


## 2026-11-23 — Engine 4 corrected to one completed M1 candle → next M1 entry

- User clarified the exact desired behavior: analyze the OHLC of the M1 candle only after it has fully closed, then issue CALL/PUT for the immediately following M1 candle.
- Branch: `feature/engine4-closed-m1-next-entry-20261123`.
- Engine 4 no longer reads the forming candle's body for direction. It evaluates exactly the latest completed candle's body/range ratio and close location.
- If the completed candle passes the strength filters, latch the direction for the current/new M1 candle and dispatch on its first fresh Streaming tick, within the first five seconds. Signal hold remains 30 seconds.
- If the first fresh tick arrives after the five-second entry window or the candle fails filters, do not send a late/stale signal.
- Engines 1–3, their T-5 decision timing, shared sound/vibration pipeline, and manual-only/no-broker behavior remain unchanged.
- Thresholds retained from the live-momentum version pending paper-trading calibration: body >= 0.4 EUR/USD pips, body/range >= 0.55, directional close location >= 0.72, score >= 65.
- CI and live Render verification pending; do not call the corrected behavior production-ready until `/health` and the public signal endpoint confirm it.


## 2026-11-23 — Engine 4 EMA 5 close-only rule (user confirmed)

- User confirmed Engine 4 must use EMA 5 only; remove all score thresholds/scoring, EMA 20, body/wick confirmation, and candle-body direction checks.
- Rule: after the latest M1 candle fully closes, compare that candle's Close with EMA 5 calculated from consecutive completed M1 closes. Close above EMA 5 => CALL; close below EMA 5 => PUT; exact equality => no signal.
- Target the immediately following M1 candle; dispatch only in its first five seconds with a fresh Twelve Data Streaming tick. Keep one signal per candle, 30-second hold, existing shared sound/vibration, and manual-only/no-broker behavior.
- Engine 1–3, their thresholds/timing, Twelve Data polling cadence, and all other projects remain unchanged.
- Implementation branch: feature/engine4-ema5-only-no-score-20261123. CI, Render deploy, health metadata, and live Engine 4 signal behavior must be verified before calling this production-ready.


### Follow-up — Engine 4 public API score fields removed

- The generic engine-result serializer was still adding zero-valued `score`, `confidence`, `candidateScore`, and `activeSignalScore` fields to Engine 4 even though the analyzer no longer calculates a score.
- Updated both enabled and disabled Engine 4 API result paths to omit those fields entirely. Other engines retain their existing score fields and behavior.
- Added a Mini App/server contract assertion. Pending CI, merge, and Render verification.


### 2026-11-23 — Engine 4 signal color mapping (user confirmed)

- Engine 4 only: latest completed M1 Close above EMA 5 => CALL with GREEN indicator; below EMA 5 => PUT with RED indicator; equal => no signal.
- This changes only Engine 4's color presentation and its health metadata. The Mini App labels the fixed mapping and removes Engine 4's manual color-inversion control so the requested mapping cannot be accidentally reversed.
- EMA 5 close-only decision, no scoring, next-M1 first-five-second dispatch, 30-second hold, sound/vibration, and Engine 1–3 behavior remain unchanged.
- Branch: fix/engine4-green-above-red-below-ema5. CI and Render deployment verification pending.


## 2026-11-23 — Engine 4 wick-only decision and shared T-5 timing (user confirmed)

- User confirmed replacing Engine 4 EMA5 close-only with a wick-only rule and aligning its alert/entry timing with Engines 1–3.
- Direction rule uses only the validated live M1 candle's wick lengths: lower wick longer than upper wick => CALL (GREEN); upper wick longer than lower wick => PUT (RED); equal lengths => no signal. No EMA, candle-body direction, historical lookback, or score threshold is used by Engine 4.
- Engine 4 evaluates the current live M1 preview and uses the same T-5 finalization window, fresh Streaming tick guard, one-signal-per-source-candle dedupe, next-M1 target, shared sound/vibration alert pipeline, and 30-second hold as Engines 1–3.
- No broker order is executed; the Mini App displays a manual-entry signal. Engines 1–3 and other projects must remain unchanged.
- Implementation branch: feature/engine4-wick-only-t5-timing-20261123. CI, Render deployment, live health/API/UI verification, and Android Telegram sound/vibration verification are pending. Do not call this production-ready until those checks pass.


## 2026-11-23 — Engine 4 wick-only T-5 production verification

- PR #213 merged to `main-market` as commit `5c92a85fe87473bdfcbefb2e012b6588ba6ffb46`.
- Render service `ai-signal-radar-main-market` deployment `dep-dc1spvu1egvs738o745g` reached `live` at 2026-11-23T05:20:33Z.
- CI passed all four required workflows: Main Market Telegram Mini App Checks, Main Market Node Tests, Main Market Checks, and Main Market Recovery Tests. Node test run reported 192 passed, 0 failed, 4 skipped; syntax checks passed.
- Live `/health` returned `ok:true`, Engine 4 strategy `LIVE_M1_WICK_ONLY_T5_NEXT_M1`, direction mapping lower wick longer => CALL/GREEN, upper wick longer => PUT/RED, equal => no signal, score disabled, 30-second hold, sound/vibration enabled; Twelve Data pool reported 10/10 available.
- Live `/signal` displays the WICK ONLY · T-5 Engine 4 card and the wick-color legend. Live `/api/public/signal` showed Engine 4 using the new wick-only strategy; the sampled live candle had equal zero-length wicks, so it correctly returned no Engine 4 signal at that moment.
- On-device Telegram sound/vibration and a full live T-5 directional dispatch still require a user-side market-cycle test. No broker execution is performed.


## 2026-11-23 — Engine 4 Awesome Oscillator 5/34 (implementation branch)

- User requested replacing Engine 4's adaptive Trend/Sideway indicators with Awesome Oscillator only, using the standard 5/34 periods, and adding the same light-color toggle button used by Engines 1–3.
- Implementation branch: feature/engine4-awesome-oscillator-5-34-toggle-20261123, based on the verified production main-market branch after PR #213.
- Engine 4 direction rule: AO = SMA5(median price) − SMA34(median price), where median price = (high + low) / 2. AO above zero => CALL; below zero => PUT; exactly zero => no directional signal. No EMA, MACD, RSI, Bollinger, trend/sideway regime filter, candle-pattern filter, or score is used by Engine 4.
- Existing shared data-quality/fresh-live-price guard, T-5 finalization, next-M1 target, one-signal-per-candle dedupe, 30-second hold, sound/vibration, and manual-only/no-broker behavior are retained.
- Engine 4 card receives a functional data-light-toggle button. Its default mapping remains CALL=green / PUT=red; the button toggles the color mapping like Engines 1–3. The existing card on/off toggle remains independent.
- Completed: PR #216 merged; all four GitHub Actions workflows passed; Node suite 193 total / 189 passed / 0 failed / 4 skipped; Render service ai-signal-radar-main-market deployed and live; /health returned ok=true with Engine 4 AO 5/34 metadata and Twelve Data pool 10/10; /api/public/signal returned streaming data and an active Engine 4 CALL with positive AO and 30-second hold. Telegram-device tap verification remains a user-side check.


## 2026-11-23 — Post-deploy timing metadata correction

- Production logs confirmed Engine 4 uses the shared T-5 finalization window and targets the next M1 candle. This timing was intentionally preserved by the AO replacement.
- Corrected Engine 4 metadata, Mini App explanatory copy, alert ID suffix, and strategy identifier to accurately report T-5 finalization for the next M1 candle.
- Engine 4 computes AO from 33 closed M1 candles plus the current live M1 preview (34 median-price samples total).


## Final production verification — 2026-11-23

- Live Render commit: 97eb59fa1c8e63afccd2c88957c7f6e72cb5e040 (service: ai-signal-radar-main-market).
- Health: ok=true; Main Market EUR/USD M1; Engine 4 Awesome Oscillator fast=5 / slow=34; 33 closed M1 candles plus the live preview; AO-only direction; score disabled; other indicators NONE; T-5 dispatch to the next M1 candle; 30-second hold; Twelve Data pool 10/10 available.
- Live public signal API confirmed an active Engine 4 CALL while AO was positive; signal hold 30 seconds. No broker execution is performed.
- Mini App route /signal serves the Engine 4 Awesome Oscillator card and the new data-light-toggle control; UI contract tests cover its behavior. User should refresh/reopen Telegram Mini App to load the deployed page.
- Interpretation of the user's “Awesome Oscillator 34.5”: standard AO parameters fast=5, slow=34.


## 2026-11-23 — Engine 4 strong-momentum gate and percentage removal

- User requested removal of the newly added momentum percentage and stricter Engine 4 entry criteria.
- Scope: only Engine 4 in main-market; Engines 1–3, shared T-5 timing, 30-second signal hold, sound/vibration and manual-only operation remain unchanged.
- Removed the momentum percentage calculation, related API metrics, card gauge, progress bar and explanatory text.
- Engine 4 still uses AO 5/34 (median price). A directional signal is allowed only when the latest three AO readings stay on the same side of zero, absolute AO expands twice in succession, and absolute AO is at least 0.12 × ATR(14). ATR is used only as a scale normalizer.
- Any failed condition returns STANDBY; this is a stricter filter, not a guarantee of profitable trades. No percentage, score or confidence output is used.
- Added/updated tests for strong CALL/PUT expansion, weak/non-expanding momentum rejection, and removal of percentage UI. Build, CI, Render deploy and live endpoint checks must be recorded after merge/deploy.


## 2026-11-23 — Engine 4 switched to MACD-only

- User requested replacing Engine 4's AO strong-momentum filter with MACD only, with no score.
- Scope: only Engine 4 on `main-market`; Engines 1–3 remain unchanged.
- Engine 4 now uses close-based standard MACD: EMA(12) minus EMA(26), with EMA(9) signal line.
- CALL on MACD crossing above Signal; PUT on MACD crossing below Signal; otherwise STANDBY.
- No score, confidence, percentage, AO, ATR, or additional confirmation filter is used by Engine 4.
- The existing live M1 preview, T-5 finalization for the next M1 candle, one-signal-per-candle behavior, 30-second signal hold, sound/vibration, and manual-only operation remain in place.
- MACD needs 35 total M1 samples including the live preview (34 prior candles plus current preview) to have two valid MACD/Signal observations for crossover detection.
- This is a signal-rule change, not evidence of improved win rate. Run tests and verify live Render deployment before reporting complete.


## 2026-11-23 — Engine 4 adaptive MACD historical proximity

- User requested Engine 4 to signal when MACD and Signal lines are close; a crossover is no longer required. The distance threshold must adapt from historical MACD statistics.
- Scope: only Engine 4 on `main-market`; Engines 1–3 and shared guards remain unchanged.
- MACD remains close-based EMA(12) − EMA(26), with EMA(9) Signal. The engine samples the prior 40 valid absolute MACD-to-Signal gaps and uses their 25th percentile as the live proximity threshold; this is a rolling, symbol-specific MACD-derived threshold, not a fixed pip/price distance.
- When MACD is below Signal and its gap is within the historical threshold, signal CALL. When MACD is above Signal and its gap is within the historical threshold, signal PUT. A true crossover remains an immediate signal. Outside the threshold, return STANDBY.
- No score, confidence, percentage, AO, ATR, or additional indicators. No separate momentum/slope confirmation is added; the historical distance percentile alone defines closeness.
- Minimum warmup is 73 closed M1 candles plus the current live preview, yielding 40 valid historical gap samples after MACD/Signal initialization. The current live preview is evaluated continuously; shared T-5 dispatch, next-M1 target, per-candle dedupe, 30-second hold, sound/vibration and manual-only behavior remain unchanged.
- This change increases warmup compared with crossover-only mode and may create earlier but noisier signals. Run full tests/build and verify Render health + Mini App after merge before claiming live readiness.


## 2026-11-23 — Adaptive MACD proximity deployed and verified

- PR #221 merged to `main-market`; merge commit: `b7365289078a9783d980571989efdf72bf87b266`.
- Render deployment `dep-dc212t3bc2fs73etcj6g` reached `live`; build passed with 196 tests total, 192 passed, 0 failed, 4 skipped. The follow-up validation-note correction commit `696e5a5a67b184b874ba8e6d12a99570ea66fa66` also built successfully and started the service.
- Live `/health`: `ok=true`, version `2026-11-23-engine4-macd-historical-proximity-v1`; Engine 4 reports MACD 12/26/9, historical gap window 40, percentile 25, 40 minimum samples, 73 closed M1 context candles, no other indicators, and scoring disabled. Twelve Data pool reported 10/10 available.
- Live `/signal` cache-busted fetch shows the updated Thai explanatory copy: MACD below Signal and historically close = CALL; MACD above Signal and historically close = PUT; no proximity = STANDBY; T-5 and 30-second hold preserved.
- Live `/api/public/signal` returned API ONLINE / STREAMING and Engine 4 produced a CALL candidate from MACD 12/26/9 (the API snapshot was outside the T-5 dispatch window, so it correctly remained WATCH/STANDBY at aggregate level). Another snapshot after restart showed a real crossover candidate. This confirms the analyzer is receiving the live feed and exposing candidate reasons/threshold metrics.
- Engines 1–3 retain their prior 54-candle inputs; Engine 4 receives its own isolated 80-closed-candle rolling history so the 40 historical MACD-gap samples are available. This is intentionally isolated from the other engines.
- Not yet verified on the user's physical Telegram device, and no win-rate/backtest evidence exists. The proximity trigger is earlier and may produce more false positives; use manual/paper testing first. Broker execution remains disabled.


## 2026-11-23 — Engine 4 Twelve Data EMA5 pullback/rebound (implementation in progress)

- User approved replacing only Engine 4 with Twelve Data's native `/ema` endpoint, `time_period=5`, `series_type=close`, `interval=1min`. No locally calculated EMA and no MACD, RSI, AO, EMA20, score, or other Engine 4 indicator.
- Direction comes from the two latest consecutive completed EMA5 values returned by Twelve Data. Rising EMA5: price first trades above the EMA trend side, pulls back into a 0.5-pip proximity zone, then reclaims above EMA5 by at least 0.2 pip for CALL. Falling EMA5: mirror logic for PUT.
- EMA5 is refreshed once per M1 minute (one API credit per selected symbol per request); the live Twelve Data Streaming price is evaluated locally between refreshes. Engine 4 fires immediately in the current M1 candle after the rebound confirms, captures the live trigger price, holds for 30 seconds, and is limited to one signal per candle.
- Engines 1–3, their analysis/timing/thresholds, Mini App controls, shared sound/vibration, manual-only/no-broker behavior, and other projects are not intended to change.
- Isolated branch: `feature/engine4-twelvedata-ema5-pullback-20261123`. CI, full test/build, PR review, Render deployment, health/API and Telegram Mini App verification remain pending. Do not call this production-ready until the PR is merged and the new Render version is live.


## 2026-11-23 — Engine 4 native Twelve Data EMA5 + Momentum9
- User confirmed Engine 4 uses only native Twelve Data EMA 5 and Momentum 9; no locally calculated indicators.
- Implementation branch: `feature/engine4-twelvedata-ema5-momentum9-20261123`, based on production `main-market`.
- EMA5: Twelve Data `/ema`, period 5, close, 1min. Momentum9: Twelve Data `/mom`, period 9, close, 1min; response field `mom`.
- CALL when live Twelve Data Streaming price is above EMA5 and native MOM9 is positive; PUT when below EMA5 and MOM9 is negative; otherwise STANDBY.
- Both indicators refresh once per selected M1 minute (2 indicator credits/minute); streaming alignment is evaluated on live ticks. One signal per candle, 30-second hold, shared sound/vibration and manual-only/no-broker behavior retained.
- Only Engine 4 code, UI label, metadata and tests are intended to change. Engines 1–3 remain unchanged.
- CI, Render deployment, health, public signal endpoint and Telegram Mini App verification pending. Paper-test first; no profitability claim.


## 2026-11-23 — Engine 3 only / Twelve Data-native indicators / manual light switch (approved scope)

- User approved retaining only Engine 3 (TREND_RIDER) as the sole signal-analysis engine in Main Market. Remove V1, BB Pure Scalper, and Engine 4 from the active signal path and Mini App engine selector/cards; do not delete their historical source files until dependency and rollback review is complete.
- Engine 3's strategy formula remains our own: EMA5/EMA20 alignment and slope, swing-structure confirmation, pullback or breakout, momentum/body confirmation, sideways guard, late-extension guard, and abnormal-volatility guard.
- Provider rule: all market prices/candles and technical-indicator values must come directly from Twelve Data native REST endpoints/streaming. Do not locally calculate EMA, ATR, Momentum, RSI, MACD, or other technical indicators. For the current Trend Rider formula, replace local EMA5/EMA20 and ATR14 calculations with native Twelve Data EMA(5), EMA(20), and ATR(14) data. Price-action structure (swing highs/lows, candle body/range) may be derived from Twelve Data OHLC candles because those are raw market observations, not locally calculated technical indicators.
- Use the existing 10-key Twelve Data pool with round-robin/failover; expose each indicator's source, freshness, API state, last value, and failure reason in the Mini App. Any stale, missing, conflicting, or failed indicator must fail closed to STANDBY and show the API/indicator status.
- Mini App must show Engine 3 analysis only, including indicator values and the formula's evidence/reasons. No parallel engine aggregation, recovery borrowing from other engines, or Engine 4 EMA/MOM signal path.
- Add a separate manual lamp switch controlled by the user: toggle RED <-> GREEN; display current manual lamp color and state. This manual lamp is strictly separate from the real Engine 3 signal lamp and must never alter, invert, or fabricate CALL/PUT signals. Real signal lamp follows Engine 3 output and its normal expiry/clear rules.
- Keep the existing Start/Stop monitoring and manual-only/no-broker-execution policy. Preserve Main Market repository/branch/service separation; do not modify VISUAL-SIGNAL-AI, OTC/OCR, APK, or other projects.
- Implementation status at approval: scope approved and documented; code changes, tests, deployment, live endpoint checks, and Telegram-device verification are pending. Do not claim implemented or deployed until verified.


### Implementation progress — 2026-11-23

- Feature branch contains the first implementation pass for Engine 3-only operation.
- Trend Rider now accepts EMA5, EMA20, and ATR14 values supplied by Twelve Data native endpoints; its own EMA/ATR calculations have been removed. Raw OHLC swing structure and candle-body confirmation remain part of our own decision formula.
- Added native endpoint wrappers for /ema period 5, /ema period 20, and /atr period 14 with 10-key pool failover, consecutive closed-M1 validation, and per-indicator status exposure.
- Main Market server defaults to only TREND_RIDER enabled; its dispatch/recovery engine key list is restricted to TREND_RIDER. Twelve Data indicator refresh is once per minute (3 indicator requests/minute; estimated 4,320 indicator credits/day for one selected pair, plus existing candle REST usage).
- Mini App hides V1, BB, and Engine 4 cards, shows Engine 3 plus native EMA5/EMA20/ATR14 values/status, and adds a separate manual RED/GREEN lamp switch persisted on the client. Manual lamp is isolated from the real CALL/PUT signal lamp.
- Updated Trend Rider and Twelve Data endpoint tests. Full CI/test execution, deeper dead-code pruning, PR review, Render deployment, health/API verification, and Telegram-client verification are still pending.
- Do not merge/deploy until the tests pass and the server is verified to have no references that can re-enable the other engines. Keep production main-market branch unchanged until then.

- CI: added `.github/workflows/main-market-engine3-tests.yml` to run Node 20 tests and syntax checks for the single-engine branch.

- Runtime isolation pass: the Main Market server no longer imports the V1, BB, Engine 4 analyzers or the old signal-release gate. ENGINE_KEYS is restricted to TREND_RIDER and the API toggle route cannot re-enable the other engines. Legacy source/test files are still present in the repository for now; remove them only after a successful full test run confirms no remaining dependencies.
- A new ATR14 failover test was added. GitHub workflow/status queries still return no runs, so no claim of passing tests is made.


### Latest continuation — Engine 3 / Telegram Mini App only (2026-11-23)

- Feature branch remains `feature/engine3-twelvedata-only-single-engine-20261123`; PR #227 remains separate from production `main-market`. Production Render service `ai-signal-radar-main-market` has not been changed by this work.
- Server execution path was refactored to a single Trend Rider evaluation/dispatch path. V1, BB, Engine 4, Momentum 9, multi-engine aggregation, cross-engine recovery, historical analogue, Gemini analyzer/quota modules, unused push/entry helpers, and the old original-ai multi-engine subtree were removed from the Main Market feature branch.
- Native Twelve Data indicator path remains EMA5, EMA20, and ATR14 only. Indicator values are refreshed once per minute through the existing 10-key pool; the Trend Rider uses those provider values plus raw M1 OHLC structure. Missing/stale/misaligned values fail closed.
- Telegram Mini App is now the only client surface in the active runtime. Android auth/control routes, the old control dashboard assets, and APK build workflows were removed from this branch.
- Added a real Mini App Start/Stop control backed by `POST /api/telegram/control`. Monitoring no longer auto-starts on server boot; the user must tap Start in the Mini App. Stop shuts down the stream/timers and clears the active signal.
- Mini App retains T-10 PREPARE, T-5 final signal, 30-second display, sound/vibration, EMA5/EMA20/ATR14 and analysis evidence, API pool status, and the independent manual RED/GREEN lamp.
- Test contracts were rewritten for the single-engine architecture. A prior run on an intermediate commit reported the full Node test suite passing but failed a syntax-check step because CI still referenced deleted Android modules; CI workflow references were corrected. New end-to-end CI runs for the latest commits are pending.
- Do not merge or deploy until all relevant GitHub Actions jobs pass, the server and inline Mini App scripts pass syntax checks, and the deployed endpoints are verified. Do not invite the user to test the production Mini App before deployment and health/API checks.
- Signal quality/profitability remains unvalidated out-of-sample; this is a functional implementation/test task, not a profitability guarantee.


### Final verification — deployed Main Market Engine 3 (2026-11-23)

- PR #227 was merged into `main-market`; Render service `ai-signal-radar-main-market` deployed the Engine 3 runtime.
- Final live health check returned `ok=true`, `decisionEngine=ENGINE_3_TREND_RIDER_ONLY`, `engines=1`, native indicator endpoints EMA(5), EMA(20), ATR(14), and all 10 Twelve Data keys configured/available.
- Live GitHub Actions smoke test passed against Render: created a Mini App session, called Start, waited until Streaming was ONLINE and EMA5/EMA20/ATR14 were READY with non-null values, then called Stop and verified `monitoring=false`.
- Production was left stopped after the smoke test. Opening `/signal` and pressing Start is required to begin monitoring.
- Mini App route verified reachable: `https://ai-signal-radar-main-market.onrender.com/signal`. Public signal endpoint returned STANDBY while stopped, as intended.
- Start/Stop is HTTP polling only; no old local WebSocket broadcaster, Android client API, APK build workflow, other analyzer, recovery system, or broker execution remains in the active Main Market runtime.
- Important: signal logic is functionally smoke-tested, but profitability has not been validated out-of-sample. Keep manual execution and evaluate in demo/test mode first.
- Device-level Telegram container behavior (in-app rendering, device sound/vibration) still needs a quick confirmation on the user's Telegram client; backend session, Start/Stop, live Streaming, and native indicators are verified.

### Mini App visual refresh — 2026-11-23

- PR #228 merged to `main-market` (merge commit `0f5c0562fab0f10e275f34d92f45149e30432aec`).
- Refreshed `main-market/public/signal.html` into a compact, dark premium dashboard: the EUR/USD (NON-OTC · M1) label, live price, independent API connection badge, signal lamp/state, and candle/signal countdown remain visible immediately.
- Moved sound permission, Start/Stop controls, session diagnostics, Engine 3 detail, indicator metrics, manual auxiliary lamp, evidence, and API key pool into a collapsed menu drawer.
- Kept analyzer, API endpoints, signal timing, alert logic, and manual-only/no-broker-execution behavior unchanged.
- Added a regression test verifying the main-screen elements remain outside the collapsed menu and diagnostics stay inside it.
- GitHub Actions workflow run #1075 passed: install/tests, 50+4 Mini App wiring verification, and application syntax checks all succeeded.
- Render service `ai-signal-radar-main-market` auto-deploy was observed starting for the merge commit; final live deploy status and actual Telegram device rendering must be checked before claiming production visual confirmation.


### 2026-11-24 — Engine 3 bearish-direction failure investigation and isolated fix
- Production audit confirmed the deployed service is Engine 3 Trend Rider only (not Engine 4); latest production commit before this fix was `6965999370a062893a0d664c52ef5a308dd26804`, deployed live as `dep-dc2etigm7kps73cnu3o0`.
- Render logs showed real Engine 3 candidate/finalization activity and also diagnostic states including `TREND_WATCH`, `SIDEWAYS_BLOCK`, indicator lag values of 1–2 candles, and one diagnostic record with absent directional score fields. These logs alone do not prove a bad trade result; they identify where more safeguards and better candle-aligned evidence are needed.
- Source audit found a concrete direction-confirmation gap: Engine 3 made its directional decision from closed candles only; the current live M1 candle was used for freshness/timing, not as a direction veto. Thus a fresh tick could satisfy the T-10 dispatch gate even if the in-progress target candle was moving against the proposed direction.
- Source audit also found momentum definitions compared the latest close with the previous close without requiring the latest candle body itself to match the proposed direction. Trend/structure scoring could therefore permit a signal while the latest closed candle body was counter-directional.
- Isolated fix branch: `fix/engine3-live-direction-confirmation-20261124`.
- Proposed source changes: require the latest closed candle body to agree with CALL/PUT; require the current live M1 candle to confirm the same direction (minimum body displacement 0.05 ATR and close at/beyond the last closed candle close) before allowing a directional signal; otherwise fail closed to STANDBY. Twelve Data freshness, one-candle indicator-lag policy, EMA5/EMA20/ATR14, score thresholds, T-10 finalization, 30-second hold, and manual-only behavior remain unchanged.
- Added regression tests for counter-directional closed candles, opposing live-candle movement, and valid bearish live confirmation.
- Pending: GitHub Actions test/syntax checks and code review. Do not merge or deploy until all checks pass. Do not claim predictive accuracy or profitability; paper-trade validation remains required.


### 2026-11-24 — Engine 3 redesigned for Twelve Data Trend First / Instant Entry

- User authorized a Main Market strategy redesign focused on earlier, more frequent entries while retaining Twelve Data as the source for all market data and native technical indicators.
- Isolated feature branch: `feature/engine3-twelvedata-instant-entry-20261124`; production `main-market` remains unchanged until CI, review, and deployment checks pass.
- Native indicators remain Twelve Data REST: EMA(5), EMA(20), and ATR(14), refreshed once per M1 minute through the existing ten-key round-robin/failover pool. Raw M1 OHLC and live Twelve Data price Streaming are used for price action only; no local EMA/ATR/MACD/RSI calculations.
- Replaced score-based multi-filter strategy (score threshold 58, lead 8, structure/pullback/breakout requirements) with trend-first rules: EMA5 above EMA20 and rising for CALL; EMA5 below EMA20 and falling for PUT. Entry triggers immediately when the live M1 candle confirms direction on the trend side of EMA5 with a minimum live body of 0.03 ATR.
- Retained fail-closed guards: native indicator freshness/alignment, live tick freshness <=5 seconds, sideways EMA gap <0.05 ATR, late extension >1.5 ATR, abnormal live range >2.8 ATR, and one signal per M1 candle.
- Signal dispatch changes from the final ten seconds of the source candle to intrabar immediate dispatch on a valid live tick. Signal remains visible for 30 seconds from trigger. Manual-only behavior and no broker execution remain unchanged.
- Mini App home countdown label changed from next candle to entry candle; Engine 3 native indicator diagnostics and API pool status remain.
- Warm-up remains 54 completed M1 candles (50 context + 4 latest entry candles); this is fetched from Twelve Data REST at Start, not a 54-minute wait after opening.
- Pending at documentation time: CI/test results, PR merge, Render deployment, health/public signal checks, and Telegram Mini App device confirmation. No win-rate or profitability claim; paper-test first.


### 2026-11-24 — Gemini signal-frequency tuning (isolated pending validation)
- User requested more frequent CALL/PUT opportunities on Main Market.
- Isolated branch: `tune/gemini-signal-frequency-20261124`; production branch `main-market` remains unchanged until CI/review.
- Loosened only the inexpensive candidate prefilter: EMA trend + live-price side remain required, but MACD or RSI momentum may confirm (rather than requiring both); EMA gap minimum 0.015 ATR; live body minimum 0.04; extension cap 1.7 ATR; abnormal-range guard remains (3.0 ATR).
- Expanded Gemini pre-open analysis window from 22s to 30s and lowered the evidence-strength qualification threshold from 65 to 58. Critical risk flags, valid OHLC, fresh live tick, 54-candle warmup, one request per source candle, 30s hold, next-M1 targeting, and manual-only/no-broker execution remain.
- Gemini daily request budget remains 60; no repeated per-tick requests are added. This caps cost but also limits maximum signal opportunities.
- Added regression coverage for a moderate trend setup accepted by the adaptive prefilter.
- Pending: run complete tests/syntax checks, inspect CI, review PR, deploy only after checks pass, then compare signal frequency and false positives in Demo/paper testing. No accuracy/profitability claim.


### 2026-11-24 — Restore previous Gemini signal-frequency settings
- User reported signal output became too quiet after frequency tuning and requested return to the prior configuration at 65%.
- Restored `main-market/src/gemini-analyzer.js`, `main-market/server.js`, and analyzer tests from the verified pre-tuning production commit `a161a434cd53c6dbd9e873ceacc3e828054c8101`.
- This restores the prior 65% evidence threshold, 22-second analysis window, and original candidate prefilter behavior.
- No changes to Twelve Data source, Gemini primary decision authority, next-M1 targeting, 30-second signal hold, or manual-only/no-broker execution.
- Rollback is isolated in branch `revert/gemini-frequency-tuning-65-20261124`; merge only after CI passes.


## 2026-11-24 — Gemini confidence gate lowered to 35%
- User requested more frequent CALL/PUT opportunities. On isolated branch `feature/gemini-confidence-35-20261124`, the Gemini release confidence threshold in `main-market/server.js` is changed from 65 to 35.
- All other release guards remain unchanged: CALL/PUT only, block SIDEWAY/HIGH_VOLATILITY/UNCLEAR, no critical risk flags, maximum two risk flags, and at least two evidence items. Local OHLC prefilter, Twelve Data freshness/data locks, next-M1 timing, per-candle dedupe, 30-second signal hold, Gemini request budget/cache remain unchanged.
- A 35% confidence threshold is an evidence-strength gate, not a win probability. More frequent releases may increase false positives. Require automated tests/build and Demo/paper-trading observation before real-money use; `SIGNAL_RELEASE_VALIDATED` remains false until out-of-sample validation.


## 2026-11-24 — Manual Gemini on/off control and every-M1 analysis
- User requested a Telegram Mini App switch to enable or disable Gemini on demand.
- Isolated implementation branch: `feature/gemini-manual-toggle-every-candle-20261124`; production `main-market` is unchanged pending tests/review/deployment.
- Gemini defaults OFF after server restart. The existing Start/Stop monitoring control remains separate. When the user enables Gemini, the backend calls Gemini once per fresh live M1 candle (one request per candle epoch; repeated stream ticks reuse the same in-flight/cached decision), without the previous local directional prefilter or final-22-second call window. Gemini assesses the next M1 candle; existing data-freshness, 54-closed-candle warm-up, risk-release checks, next-candle timing, 30-second signal hold, and manual-only/no-broker behavior remain.
- The Mini App shows Gemini ON/OFF state, a dedicated toggle, and remaining daily quota. Default daily Gemini budget remains 60 requests (configurable with `GEMINI_MAX_REQUESTS_PER_DAY`); enabling Gemini does not override provider quota/rate limits. If quota is exhausted or Gemini errors, the system stays STANDBY and does not fabricate CALL/PUT.
- Turning Gemini OFF clears any pending active signal and prevents further Gemini calls. Turning it ON schedules analysis immediately for the current live candle when monitoring is already running.
- Pending: full tests, syntax checks, PR review, Render deployment and live verification. Do not tell the user it is available until the production deploy and API/UI checks pass.


## 2026-11-24 — Higher-frequency Gemini signal release policy

- User requested more frequent CALL/PUT opportunities, potentially on most M1 candles.
- Isolated implementation branch: `feature/gemini-higher-frequency-signals-20261124` (PR and deployment status to be recorded after CI/merge).
- Gemini prompt now evaluates trend, range and reversal setups and does not treat SIDEWAY/HIGH_VOLATILITY or ordinary caution flags as automatic reasons for STANDBY.
- Signal release gate relaxed from confidence 35 to 20, up to 4 ordinary risk flags, and at least 1 evidence item. Hard data-integrity blockers (stale/missing/insufficient/invalid data) remain blocked.
- Gemini remains one request per live M1 source candle when manually enabled. Default daily request budget remains 60; this change increases signal acceptance, not API request volume. One request per minute can consume the 60-call budget in about one hour of continuous use.
- No claim of improved win rate or profitability. Higher signal frequency can increase false positives; paper/demo validation is required before any real-money use.


## 2026-11-24 — Gemini removed from Main Market

- User explicitly requested removal of Gemini and no AI analysis.
- Runtime no longer imports or calls the Gemini analyzer; Gemini on/off control route and Mini App toggle were removed.
- Twelve Data remains only for market-price OHLC/streaming and API-pool health. No local or external directional analyzer is enabled.
- Backend forcibly clears pending/active signal state and returns STANDBY / DISABLED. No CALL/PUT signals can be produced until a separate analyzer is explicitly commissioned.
- Health metadata reports decisionEngine NONE, signalGeneration false, analyzer NONE, externalAiCalls false, and DISABLED_NO_ANALYZER.
- Mini App labels the signal engine DISABLED and explains that no CALL/PUT analysis is running.


## 2026-11-24 — Restore original 65-point Partial Scoring with Twelve Data native indicators (feature branch)

- User delegated restoration of the earlier 65-point scoring formula, specifically requesting the same indicator families used by that formula to be supplied by Twelve Data and lowering the CALL/PUT release threshold to 59.
- Verified the historical baseline from merged PR #71 (feature/main-market-score-threshold-65, source commit eca584e72bfa839f2d7da1e8e305312540d8d361): four weighted components totaling 100 — EMA5 Slope Reversal 30, S/R Fakeout 30, Proximity & Momentum 20, Trend Context 20; CALL/PUT >=65, PREPARE 45–64; Choppy and ATR-spike kill switches.
- Current implementation branch: feature/main-market-native-indicator-score59-20261124. The scoring formula is restored in main-market/src/advanced-scoring.js; threshold changed to CALL/PUT >=59, PREPARE 45–58, STANDBY below 45 or on a kill switch.
- Replaced local technical-indicator calculations with Twelve Data native endpoints: /ema?time_period=5, /ema?time_period=20, and /atr?time_period=14. EMA5/EMA20 values are aligned to the latest closed M1 candle; ATR14 retrieves 34 consecutive closed values to retain the historical volatility-spike comparison. OHLC-only candle structure, wick/body, swing and momentum evidence remains derived from raw Twelve Data candles.
- Native indicators refresh once per selected M1 minute, with sequential requests through the existing 10-key round-robin/failover pool. Estimated native-indicator usage is 4,320 credits/day plus the existing approximately 480 time-series credits/day; actual Twelve Data quota/plan behavior must be verified. Multiple keys do not automatically guarantee separate daily quotas.
- Restored source-quality, consecutive-candle and fresh-stream gates; PREPARE remains non-directional at T-10; CALL/PUT can be finalized only at T-5 with a streaming tick no older than 5 seconds; signal hold remains 30 seconds. Manual-only; no broker execution; no Gemini or external AI calls.
- Mini App now displays analyzer state, CALL/PUT scores, EMA5/EMA20/ATR14 values/status and 59/45 thresholds; sound/vibration alerts remain user-enabled.
- Tests added for native indicator alignment, score weights and threshold, Choppy/ATR kill switches, source freshness, and Mini App wiring. Build/CI, merge, Render deploy, live health/API verification, and Telegram-device test are pending; do not call the change deployed until verified.
- Production baseline before this feature branch was verified on Render deploy dep-dc2joqp5efls73bq9g7g (commit 8a3d6a5c43cb65f202ade1f45aaa965c256cdada): feed-only, no analyzer, 10/10 Twelve Data keys available. The production branch remains untouched while this feature branch is validated.


## 2026-11-24 — Native Twelve Data Partial Scoring 59 deployed and verified

- PR #251 merged as commit f149eb67ce8a5be31a78b421f06cb320ffe78303. Restored historical 65-point Partial Scoring weights (30/30/20/20) using Twelve Data native EMA5, EMA20 and ATR14; directional threshold is 59 and PREPARE is 45–58. No Gemini or external AI calls.
- PR #252 merged as commit ca164409e2ef4cd820929542c13644c28f0e864d. Corrected the public signal response to expose scores/components/thresholds/provider and the T-10/T-5 windows; fixed the Mini App initial hint to show that it is waiting for Twelve Data rather than saying analysis is disabled.
- Final Render deploy: dep-dc2kcus9v7es73b7bdeg, LIVE on ai-signal-radar-main-market at 2026-11-24 08:11:05 UTC. The preceding core-engine deploy was dep-dc2kbuh5efls73br1bvg.
- Final Render build ran npm test: 55 tests passed, 0 failed. GitHub Actions passed: Main Market Node Tests, Main Market Checks, Main Market Engine 3 Tests, and Main Market Telegram Mini App Checks. Workflow main-market-v2.yml was updated to validate native-indicator scoring rather than the removed Gemini implementation.
- Live /health verified: decisionEngine TWELVE_DATA_NATIVE_PARTIAL_SCORING_59; signalGeneration true; externalAiCalls false; EMA5/EMA20/ATR14 native endpoints enabled; threshold CALL/PUT 59 and PREPARE 45; 10/10 Twelve Data keys configured and available; streaming required for directional signals. Live /api/public/signal exposes the new analysisMode and T-10/T-5 timing metadata. Live /signal shows the updated waiting state.
- Monitoring remains STOPPED until the user taps Start in the Telegram Mini App. Therefore the production runtime configuration and endpoints are verified, but a live Twelve Data indicator fetch/streaming signal cycle has not yet been exercised in this deployment. On first user start, verify that EMA5/EMA20/ATR14 reach READY and that the latest epochs align; any missing/stale indicator or stream must remain STANDBY.
- Estimated usage: 3 native indicator calls per minute (4,320/day) plus existing REST candle refresh (~480/day). 10-key round-robin/failover distributes calls; whether daily quotas are independent across configured keys must be confirmed against the user's Twelve Data account plan. Monitor 429/quota states during the first live session.
- Signal release remains manual-only, no broker execution, and not out-of-sample validated. Score is a rule score, not a 59% win probability. Do not describe it as a guaranteed accuracy or profitability figure.


## 2026-11-29 — Telegram-only operating policy (current)
- User explicitly retired the Broker Vision Mini App URL as a Main Market launch/test destination.
- Main Market testing and use must happen only inside Telegram Mini App for bot @Nghasdfbot.
- Canonical app is the Main Market /signal route on ai-signal-radar-main-market.
- Do not create, include, or send separate browser-launch links in the product or user instructions.
- Main Market UI now gates access: outside Telegram it shows a Telegram-only launch instruction; inside Telegram it calls WebApp.ready() and WebApp.expand().
- The bot Menu Button still requires Telegram-side configuration by the bot owner in BotFather or Telegram Bot API. Do not claim that this setting was changed by a GitHub commit.
- Keep Broker Vision and Main Market as separate projects; do not route Main Market users to the retired Broker Vision Mini App page.
