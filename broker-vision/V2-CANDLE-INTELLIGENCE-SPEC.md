# Broker Vision V2 — Candle Intelligence

## Goal
Replace the legacy signal decision model with a separate V2 analyzer and a redesigned Telegram Mini App. Keep APK V1 as the live numeric price/Tick capture source; do not alter APK capture behavior or broker execution. No automated order placement.

## Fixed M1 decision contract
- Seconds 00–24: collect timestamped APK price ticks and update the forming candle; do not publish CALL/PUT.
- At the first received tick at or after second 25: freeze the decision dataset to ticks captured at or before candle-open + 25, evaluate exactly once, and publish CALL, PUT, or WAIT.
- Seconds 25–30: keep a CALL/PUT visible for manual entry only. WAIT remains WAIT.
- At second 30: expire the signal and show waiting for the next M1 candle.
- A candle can produce at most one decision. Never backfill a late decision into a later candle.
- If fewer than 8 valid ticks are available at the cutoff, choose WAIT.
- Use the phone-captured deviceTime as the M1 clock source, while separately checking feed freshness against server receive time.

## V2 analyzer
New independent module: candle-intelligence-v2.js. It evaluates the current candle's OHLC geometry, body/range, upper/lower wick rejection, close location, Tick direction balance, net movement, path efficiency, and open-price crossings. Conflicting or weak evidence yields WAIT. The legacy adaptive engine is not used to decide V2 orders.

## Mini App
Redesign around the V2 decision lifecycle:
- 00–24: “กำลังเก็บข้อมูลและวิเคราะห์แท่ง M1”
- 25: show one decision: CALL / PUT / WAIT, with reason and measured features
- 25–30: manual-entry countdown for CALL/PUT only
- 30 onward: “รอแท่งถัดไป”
Show APK LIVE/STALE clearly, current price, current M1 candle OHLC, Tick count, and decision time. Avoid implying win probability or guaranteed accuracy.

## Deployment safety
Implement on an isolated branch. Run unit and integration tests. Do not merge to the Render production branch until the V2 behavior and Mini App payload are verified.
