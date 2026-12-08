# Wapio proof of concept: results

Status: **not completed.** The Wapio test session disconnected (`409 session_not_connected`) and the owner asked to test later. The workflow "PG Management - Wapio PoC" is built (webhook `pg-poc-wapio`, send once, repeat key, burst of 10) but has not been run.

## Known
- Send: `POST https://api.wapio.io/api/send-message` with `Idempotency-Key` and `x-session-id`. Reminders already delivered through it (due tomorrow, due today). A repeat of a reminder is blocked by our own database key.
- Rate limit header: `x-ratelimit-limit: 256`.
- A disconnected session answers `409 session_not_connected`; the owner must reconnect it in the Wapio dashboard. This happened twice in testing, so a disconnect is a real risk on the free plan.
- Text event shape: `event: messages-personal.received`, `sessionId`, `data.messages.key.{cleanedSenderPn, fromMe, id}`, `data.messages.message.conversation`.
- The Wapio n8n node has `message.decryptMedia`; it cannot send an Idempotency-Key, so sending uses the HTTP Request node.

## Not known yet
- Image event shape (assumed `message.imageMessage`), and whether decryptMedia returns usable bytes.
- Whether Wapio redelivers events, and any event ids.
- Behaviour on disconnect and reconnect, and burst limits.
- Reading accuracy, time and cost on 3 screenshots. The model slug `anthropic/claude-haiku-5-5` is unverified on OpenRouter.

## Recommendation
Not decided. Suitable with conditions at best: a paid plan, an always-on n8n with a public address, and an alert on `whatsapp_disconnected`.
