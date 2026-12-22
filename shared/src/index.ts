export type ClientHello = { type: "hello"; deviceId: string };
export type ClientStart = { type: "start"; ageConfirmed: boolean; mode: "worldwide" | "country"; country?: string };
export type ClientMsg = { type: "msg"; text: string };
export type ClientTyping = { type: "typing"; active: boolean };
export type ClientNext = { type: "next" };
export type ClientEnd = { type: "end" };

export type ClientEvent =
  | ClientHello
  | ClientStart
  | ClientMsg
  | ClientTyping
  | ClientNext
  | ClientEnd;

export type ServerQueued = { type: "queued"; online: number };
export type ServerMatched = { type: "matched"; chatId: string; peerCountry?: string };
export type ServerMsg = { type: "msg"; from: "me" | "stranger"; text: string; ts: number; id: string };
export type ServerTyping = { type: "typing"; active: boolean };
export type ServerSystem = { type: "system"; text: string };
export type ServerEnded = { type: "ended"; reason: "you_left" | "stranger_left" | "nexted" | "disconnected" | "error" };
export type ServerError = { type: "error"; message: string };

export type ServerEvent =
  | ServerQueued
  | ServerMatched
  | ServerMsg
  | ServerTyping
  | ServerSystem
  | ServerEnded
  | ServerError;

export const MAX_MESSAGE_LEN = 1000;
