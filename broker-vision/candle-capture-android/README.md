# Candle Vision Capture (APK 2)

This is a separate Android application. It does not replace or modify the user's existing APK 1 price-capture app.

## Responsibilities
- APK 1 remains the sole source of the live numeric broker price.
- APK 2 captures only the user-selected candle-chart rectangle (ROI).
- APK 2 analyzes visible candle structures on every fresh frame: direction, body size, upper/lower wick, consecutive momentum, weakening, rejection, engulfing-like shapes, swing highs/lows, support/resistance zones, and visible trend structure.
- It sends timestamped candle observations and ROI metadata to a dedicated API route.
- The backend correlates APK 2 observations with the newest fresh APK 1 price by capture timestamp. A stale or mismatched stream must produce WAIT, never a fabricated combined signal.
- Telegram Mini App remains the user's only signal dashboard.

## No candle accumulation gate
A new evaluation is triggered by each newly processed APK 2 frame as soon as the ROI contains enough visual information to identify usable candle shapes. The app must not wait for a fixed history count or for the next candle to close. Visible historical candles inside the ROI are analyzed immediately; subsequent frames update the current forming candle and recalculate the setup.

A single candle alone cannot establish a reliable trend. In that case the app still reports measurable facts and a provisional setup, while the decision engine may return WAIT if direction is genuinely ambiguous. This is not a fixed warm-up or arbitrary candle-count gate.

## ROI and capture behavior
- Movable/resizable floating rectangle over the broker chart.
- ROI coordinates are normalized to screen dimensions and tagged with screen rotation and frame timestamp.
- The overlay must be excluded from the captured image (temporarily hide it for capture or use an equivalent capture-safe implementation).
- Upload only the selected chart crop/derived observations, not the entire screen.
- Android MediaProjection permission is user-approved and session-scoped; foreground notification remains visible while capturing.

## Data contract
Each frame includes deviceTime, frameId, sessionId, screenWidth, screenHeight, rotation, normalized ROI, and candle observations. Each candle includes pixel x-position, color, open/close/high/low y-coordinates, body height, upper/lower wick lengths, and confidence. Numeric OHLC must not be invented from pixels; price-scale calibration is required before emitting numeric candle prices.

APK 1 price messages retain their own source timestamp. The backend pairs observations only when timestamps are within a bounded freshness window and exposes both stream health states to the Mini App.

## Safety and validation
- Manual CALL/PUT/WAIT suggestions only; no broker order execution.
- No external quote feed; numeric price comes from APK 1 only.
- Do not claim a calibrated probability or guaranteed accuracy.
- Test with broker screenshots and device captures across themes, zoom levels, chart styles, and portrait/landscape rotation before production use.