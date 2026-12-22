/**
 * The client end of `Transport` over a WebSocket: text frames are reliable messages, binary
 * frames are the datagrams. Takes any socket with the WebSocket shape, so no DOM or Node import.
 */
import type { Role, Transport } from "./transport";

export interface SocketLike {
  binaryType: string;
  readonly readyState: number;
  send(data: string | Uint8Array): void;
  close(): void;
  // `any` lets both the browser's and the `ws` package's event types fit.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addEventListener(type: string, listener: (event: any) => void): void;
}

const OPEN = 1;
/** Peer id of the server, as in the in-memory network. */
const SERVER = 0;

export function webSocketTransport(socket: SocketLike, role: "client" | "admin"): Transport {
  const connected: Array<(peerId: number, role: Role) => void> = [];
  const disconnected: Array<(peerId: number) => void> = [];
  const reliable: Array<(message: string, from: number) => void> = [];
  const unreliable: Array<(data: Uint8Array, from: number) => void> = [];
  const pending: string[] = [];

  socket.binaryType = "arraybuffer";
  socket.addEventListener("open", () => {
    for (const message of pending.splice(0)) socket.send(message);
    for (const h of connected) h(SERVER, "server");
  });
  socket.addEventListener("close", () => {
    for (const h of disconnected) h(SERVER);
  });
  socket.addEventListener("message", ({ data }: { data?: unknown }) => {
    if (typeof data === "string") for (const h of reliable) h(data, SERVER);
    else if (data instanceof ArrayBuffer) {
      const bytes = new Uint8Array(data);
      for (const h of unreliable) h(bytes, SERVER);
    }
  });

  return {
    id: -1,
    role,
    get connected() {
      return socket.readyState === OPEN;
    },
    sendReliable(message) {
      if (socket.readyState === OPEN) socket.send(message);
      else if (socket.readyState < OPEN) pending.push(message);
    },
    sendUnreliable(data) {
      if (socket.readyState === OPEN) socket.send(data);
    },
    disconnectPeer: () => {},
    onPeerConnected: (h) => void connected.push(h),
    onPeerDisconnected: (h) => void disconnected.push(h),
    onReliable: (h) => void reliable.push(h),
    onUnreliable: (h) => void unreliable.push(h),
    close: () => socket.close(),
  };
}
