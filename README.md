# AI Universal Signal Radar · OCR-only

The server accepts real numeric prices sent by the Android OCR capture app, without requiring a currency-pair name. It does not call Twelve Data, another market-data API, or generate synthetic prices.

## Runtime
- Node.js 18.x
- Build: `npm install`
- Start: `npm start`
- Render serves the Telegram Mini App from `public/index.html`.

## OCR ingestion contract
The APK must send an HTTPS POST to `/api/upload-screen`. Only the numeric price and capture timestamp drive the M1 engine:

```json
{
  "detectedPrice": 1.105045,
  "timestamp": 1793700000000,
  "symbol": "OPTIONAL_IGNORED",
  "source": "ANDROID_OCR"
}
```

- `detectedPrice` is required and must be a real positive number read from the screen.
- `timestamp` is optional; if present it must be a current Unix timestamp in milliseconds or an ISO timestamp.
- `symbol` is optional and ignored; no currency-pair name or symbol allowlist is required.
- Optional authentication: set `OCR_INGEST_TOKEN` in Render and send the same value in the `x-ocr-token` header. Never embed reusable secrets in public source code.
- Duplicate same-price frames within one second are ignored.
- No fallback/random price is generated.
- A price older than 30 seconds causes STANDBY.
- M1 candles are built from the APK capture timestamps; no Twelve Data or external market feed is used.
- The Mini App shows a watch notice during the final 10–6 seconds, evaluates CALL/PUT during the final 5 seconds, and holds a confirmed direction for 30 seconds.
- Order evaluation requires a recent APK reading (5 seconds or newer). If price direction is flat/unclear, the engine remains STANDBY rather than inventing a direction.
- Direction uses candle open/close and the latest price ticks as a simple heuristic, not a probability or proven trading strategy.
- Manual decision support only; no broker orders are placed.

## Endpoints
- `GET /health`: service and OCR freshness status.
- `GET /api/signal`: current OCR-derived state; does not fetch market data.
- `POST /api/upload-screen`: accepts APK OCR price readings.
- `GET /api/config`: server configuration, including M1 timing windows.

## M1 signal fields
`GET /api/signal` also returns `mode`, `watchScreen`, `screenNotice`, `remainingSecInCandle`, `signalRemainingSec`, and the current `candle` OHLC snapshot. CALL/PUT is decision support only; no broker order is submitted.

## APK integration status
This server deployment does not itself update the Android APK. The APK must POST OCR results to `/api/upload-screen`. The existing APK upload route and authentication contract are preserved; this server change does not modify or rebuild the APK.
