export const APP_ID: string;
export function associationFiles(known: {
  appleTeamId: string;
  androidFingerprints: string[];
}): Record<string, string>;
