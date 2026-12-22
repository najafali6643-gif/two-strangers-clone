import { WebSocketServer, WebSocket } from "ws";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { MAX_MESSAGE_LEN, type ClientEvent, type ServerEvent } from "@tsc/shared";

type Client = {
  id: string;
  ws: WebSocket;
  deviceId?: string;
  chatId?: string;
  wantsChat: boolean;
};

type Chat = { id: string; a: string; b: string; lastMsgs: { from: string; text: string; ts: number }[] };

const PORT = Number(process.env.PORT || 3001);
const server = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
    res.end(JSON.stringify({ ok: true, online: clients.size }));
    return;
  }
  res.writeHead(200, { "content-type": "text/plain", "access-control-allow-origin": "*" });
  res.end("two-strangers-clone ws server");
});
const wss = new WebSocketServer({ server });
const clients = new Map<string, Client>();
const queue: string[] = [];
const chats = new Map<string, Chat>();

function send(ws: WebSocket, event: ServerEvent) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
}
function sendTo(id: string, event: ServerEvent) {
  const c = clients.get(id);
  if (c) send(c.ws, event);
}
function online() {
  return clients.size;
}
function broadcastOnline() {
  // kept light: only inform queued clients
  for (const id of queue) sendTo(id, { type: "queued", online: online() });
}
function removeFromQueue(id: string) {
  const i = queue.indexOf(id);
  if (i >= 0) queue.splice(i, 1);
}
function peerId(chat: Chat, id: string) {
  return chat.a === id ? chat.b : chat.a;
}
function cleanupChat(chatId: string, reason: "you_left" | "stranger_left" | "nexted" | "disconnected" | "error", initiator?: string) {
  const chat = chats.get(chatId);
  if (!chat) return;
  chats.delete(chatId);
  for (const id of [chat.a, chat.b]) {
    const c = clients.get(id);
    if (c) c.chatId = undefined;
  }
  if (initiator) {
    sendTo(initiator, { type: "ended", reason: reason === "nexted" ? "nexted" : "you_left" });
    const other = peerId(chat, initiator);
    sendTo(other, { type: "ended", reason: "stranger_left" });
  } else {
    sendTo(chat.a, { type: "ended", reason });
    sendTo(chat.b, { type: "ended", reason });
  }
}
function tryMatch() {
  while (queue.length >= 2) {
    const aId = queue.shift()!;
    const bId = queue.shift()!;
    const a = clients.get(aId);
    const b = clients.get(bId);
    if (!a || !b || a.chatId || b.chatId || !a.wantsChat || !b.wantsChat) {
      if (a && !a.chatId && a.wantsChat) queue.unshift(aId);
      if (b && !b.chatId && b.wantsChat) queue.push(bId);
      if (queue.length < 2) break;
      continue;
    }
    const chat: Chat = { id: randomUUID(), a: aId, b: bId, lastMsgs: [] };
    chats.set(chat.id, chat);
    a.chatId = chat.id;
    b.chatId = chat.id;
    a.wantsChat = false;
    b.wantsChat = false;
    send(a.ws, { type: "matched", chatId: chat.id });
    send(b.ws, { type: "matched", chatId: chat.id });
    send(a.ws, { type: "system", text: "You are now chatting with a stranger. Say hi!" });
    send(b.ws, { type: "system", text: "You are now chatting with a stranger. Say hi!" });
  }
  broadcastOnline();
}
function enqueue(client: Client) {
  if (client.chatId) return;
  client.wantsChat = true;
  removeFromQueue(client.id);
  queue.push(client.id);
  send(client.ws, { type: "queued", online: online() });
  tryMatch();
}

wss.on("connection", (ws) => {
  const client: Client = { id: randomUUID(), ws, wantsChat: false };
  clients.set(client.id, client);
  send(ws, { type: "system", text: "Connected to server." });

  ws.on("message", (raw) => {
    let msg: ClientEvent;
    try {
      msg = JSON.parse(String(raw)) as ClientEvent;
    } catch {
      return send(ws, { type: "error", message: "Invalid message." });
    }

    switch (msg.type) {
      case "hello":
        client.deviceId = String(msg.deviceId || "").slice(0, 100);
        return;
      case "start":
        if (!msg.ageConfirmed) return send(ws, { type: "error", message: "You must confirm you are 18+." });
        return enqueue(client);
      case "msg": {
        const text = (msg.text || "").trim().slice(0, MAX_MESSAGE_LEN);
        if (!text) return;
        const chat = client.chatId ? chats.get(client.chatId) : undefined;
        if (!chat) return send(ws, { type: "error", message: "You are not in a chat." });
        const entry = { from: client.id, text, ts: Date.now() };
        chat.lastMsgs.push(entry);
        if (chat.lastMsgs.length > 50) chat.lastMsgs.shift();
        const id = randomUUID();
        sendTo(chat.a, { type: "msg", from: chat.a === client.id ? "me" : "stranger", text, ts: entry.ts, id });
        sendTo(chat.b, { type: "msg", from: chat.b === client.id ? "me" : "stranger", text, ts: entry.ts, id });
        return;
      }
      case "typing": {
        const chat = client.chatId ? chats.get(client.chatId) : undefined;
        if (!chat) return;
        sendTo(peerId(chat, client.id), { type: "typing", active: !!msg.active });
        return;
      }
      case "next":
      case "end": {
        const chat = client.chatId ? chats.get(client.chatId) : undefined;
        if (chat) cleanupChat(chat.id, msg.type === "next" ? "nexted" : "you_left", client.id);
        removeFromQueue(client.id);
        client.wantsChat = false;
        if (msg.type === "next") enqueue(client);
        return;
      }
    }
  });

  ws.on("close", () => {
    removeFromQueue(client.id);
    const chat = client.chatId ? chats.get(client.chatId) : undefined;
    if (chat) cleanupChat(chat.id, "disconnected", client.id);
    clients.delete(client.id);
    broadcastOnline();
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[server] http+ws listening on 0.0.0.0:${PORT}`);
});
