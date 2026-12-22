# Two Strangers Clone (learning project)

P0 scaffold for an anonymous 1:1 random text chat (learning only).

## Stack
- `web`: Vite + React + TypeScript
- `server`: Node + TypeScript + ws
- `shared`: shared event types

## Run locally
```bash
npm install
npm run dev
```
- Web: http://localhost:5173
- WS server: ws://localhost:3001

## P0 scope
- Age/rules gate (local UI)
- Random 1:1 matchmaking queue
- Real-time text chat (WebSocket)
- Next / End / disconnect handling
- No chat persistence (in-memory only)

## Not included yet (planned)
- Report/block persistence, bans/appeals, admin panel
- Interest/country matching, friends, save-chat, notifications
- Production hardening (Redis/Postgres/auth/rate-limit/bot checks)
