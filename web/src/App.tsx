import { useEffect, useMemo, useRef, useState } from "react";
import type { ClientEvent, ServerEvent } from "@tsc/shared";
import { MAX_MESSAGE_LEN } from "@tsc/shared";

type Phase = "home" | "rules" | "queue" | "chat" | "ended";
type Msg = { id: string; from: "me" | "stranger" | "system"; text: string; ts: number };

const envWs = (import.meta as any).env?.VITE_WS_URL as string | undefined;
const WS_URL = envWs || (location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "ws://localhost:3001" : "");

function uid() {
  const k = "tsc_device_id";
  let v = localStorage.getItem(k);
  if (!v) { v = crypto.randomUUID(); localStorage.setItem(k, v); }
  return v;
}

export function App() {
  const [phase, setPhase] = useState<Phase>("home");
  const [ageOk, setAgeOk] = useState(false);
  const [online, setOnline] = useState(0);
  const [status, setStatus] = useState("Disconnected");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [endReason, setEndReason] = useState("");
  const wsRef = useRef<WebSocket | null>(null);
  const msgsRef = useRef<HTMLDivElement | null>(null);
  const deviceId = useMemo(uid, []);

  function push(from: Msg["from"], text: string, id = crypto.randomUUID()) {
    setMsgs((m) => [...m, { id, from, text, ts: Date.now() }]);
  }

  function connect() {
    if (wsRef.current && wsRef.current.readyState <= 1) return wsRef.current;
    if (!WS_URL) {
      setStatus("Server not configured");
      setEndReason("Chat server is not configured yet. Set VITE_WS_URL to your deployed WebSocket server.");
      setPhase("ended");
      return null;
    }
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;
    setStatus("Connecting...");
    ws.onopen = () => {
      setStatus("Connected");
      send({ type: "hello", deviceId });
    };
    ws.onclose = () => {
      setStatus("Disconnected");
      if (phase === "queue" || phase === "chat") {
        setEndReason("Connection lost.");
        setPhase("ended");
      }
    };
    ws.onmessage = (ev) => {
      let data: ServerEvent;
      try { data = JSON.parse(String(ev.data)); } catch { return; }
      handleServer(data);
    };
    return ws;
  }

  function send(event: ClientEvent) {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
  }

  function handleServer(e: ServerEvent) {
    switch (e.type) {
      case "queued":
        setOnline(e.online);
        setPhase("queue");
        setStatus("Looking for a stranger...");
        break;
      case "matched":
        setMsgs([]);
        setPhase("chat");
        setStatus("Matched");
        break;
      case "msg":
        setTyping(false);
        setMsgs((m) => (m.some((x) => x.id === e.id) ? m : [...m, { id: e.id, from: e.from, text: e.text, ts: e.ts }]));
        break;
      case "typing":
        setTyping(e.active);
        break;
      case "system":
        push("system", e.text);
        break;
      case "ended":
        setEndReason(
          e.reason === "stranger_left" ? "Stranger left the chat." :
          e.reason === "you_left" ? "You left the chat." :
          e.reason === "nexted" ? "Chat ended." :
          e.reason === "disconnected" ? "Stranger disconnected." : "Chat ended."
        );
        setPhase("ended");
        setTyping(false);
        break;
      case "error":
        push("system", `Error: ${e.message}`);
        setStatus(e.message);
        break;
    }
  }

  useEffect(() => { connect(); }, []); // eslint-disable-line
  useEffect(() => { msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight }); }, [msgs, typing]);

  function start() {
    connect();
    setMsgs([]);
    setEndReason("");
    send({ type: "start", ageConfirmed: ageOk, mode: "worldwide" });
    setPhase("queue");
    setStatus("Looking for a stranger...");
  }

  function onNext() { send({ type: "next" }); setMsgs([]); setTyping(false); }
  function onEnd() { send({ type: "end" }); }
  function onSend() {
    const text = input.trim();
    if (!text) return;
    send({ type: "msg", text });
    setInput("");
    send({ type: "typing", active: false });
  }

  return (
    <div className="page">
      <div className="topbar row spread">
        <div className="row"><strong>Two Strangers Clone</strong> <span className="pill">learning P0</span></div>
        <div className="muted">{status}</div>
      </div>

      {phase === "home" && (
        <div className="card hero">
          <h1>Talk to a random stranger.</h1>
          <p className="muted">Text only. No signup. Learning-project clone (not affiliated with twostrangers.bd).</p>
          <ul className="rules">
            <li>18+ only</li>
            <li>No harassment, hate, sexual content, or illegal activity</li>
            <li>No phone numbers, links, or personal details</li>
            <li>Chats are not saved in this P0 demo (in-memory only)</li>
          </ul>
          <button className="btn primary" onClick={() => setPhase("rules")}>Start chatting</button>
        </div>
      )}

      {phase === "rules" && (
        <div className="card">
          <h2>Before you start</h2>
          <ul className="rules">
            <li>Be respectful. Report/block features come in P1.</li>
            <li>Do not share personal info.</li>
            <li>This is a local learning demo; moderation is minimal.</li>
          </ul>
          <label className="check">
            <input type="checkbox" checked={ageOk} onChange={(e) => setAgeOk(e.target.checked)} />
            <span>I am 18 or older and I agree to follow the rules.</span>
          </label>
          <div className="row">
            <button className="btn ghost" onClick={() => setPhase("home")}>Back</button>
            <button className="btn primary" disabled={!ageOk} onClick={start}>Start</button>
          </div>
          {!ageOk && <div className="warn">Confirm 18+ to continue.</div>}
        </div>
      )}

      {phase === "queue" && (
        <div className="card hero">
          <h2>Looking for a stranger...</h2>
          <p className="muted">Online connections: {online}</p>
          <div className="row">
            <button className="btn ghost" onClick={() => { send({ type: "end" }); setPhase("home"); }}>Cancel</button>
          </div>
        </div>
      )}

      {phase === "chat" && (
        <div className="card chat">
          <div className="chat-head row spread">
            <div>
              <strong>You're chatting with a random stranger</strong>
              <div className="muted">Text only. Be kind.</div>
            </div>
            <div className="row">
              <button className="btn ghost" onClick={onNext}>Next</button>
              <button className="btn danger" onClick={onEnd}>End</button>
            </div>
          </div>

          <div className="messages" ref={msgsRef}>
            {msgs.map((m) => (
              <div key={m.id} className={`msg ${m.from}`}>
                <div>{m.text}</div>
                {m.from !== "system" && <div className="meta">{m.from === "me" ? "You" : "Stranger"}</div>}
              </div>
            ))}
            {typing && <div className="msg system">Stranger is typing...</div>}
          </div>

          <div className="status">{typing ? "Stranger is typing..." : ""}</div>
          <div className="composer">
            <input
              value={input}
              maxLength={MAX_MESSAGE_LEN}
              placeholder="Type a message..."
              onChange={(e) => { setInput(e.target.value); send({ type: "typing", active: e.target.value.length > 0 }); }}
              onKeyDown={(e) => { if (e.key === "Enter") onSend(); }}
            />
            <button className="btn primary" onClick={onSend} disabled={!input.trim()}>Send</button>
          </div>
        </div>
      )}

      {phase === "ended" && (
        <div className="card hero">
          <h2>Chat ended</h2>
          <p className="muted">{endReason || "The chat has ended."}</p>
          <div className="row">
            <button className="btn primary" onClick={() => { setAgeOk(true); start(); }}>New chat</button>
            <button className="btn ghost" onClick={() => setPhase("home")}>Home</button>
          </div>
        </div>
      )}
    </div>
  );
}
