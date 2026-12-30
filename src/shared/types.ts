// WebSocket message envelopes shared by the city client and the server.

export interface ServerToClientMessage {
  type: 'error';
  payload: Record<string, unknown>;
}

export interface ClientToServerMessage {
  type: 'room:join';
  payload: Record<string, unknown>;
}
