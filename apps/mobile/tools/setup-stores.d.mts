export interface Io {
  run: (program: string, args: string[], input?: string) => string;
  fetch: (url: string, init: { method: string; body?: string }) => Promise<Response>;
  say: (line: string) => void;
  keys: string;
  links: string;
  now: () => number;
}
export function prepareEnvironment(io: Io): void;
export function android(io: Io): void;
export function google(io: Io, file: string): void;
export function fingerprint(io: Io, value: string): void;
export function apple(
  io: Io,
  given: { issuer: string; admin: string; upload: string },
): Promise<void>;
