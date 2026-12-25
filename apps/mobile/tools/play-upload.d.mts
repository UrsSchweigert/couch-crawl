export function uploadDraft(given: {
  account: { client_email: string; private_key: string };
  bundle: Uint8Array;
  pendingToo?: boolean;
  fetch?: typeof globalThis.fetch;
  now?: number;
}): Promise<number>;
