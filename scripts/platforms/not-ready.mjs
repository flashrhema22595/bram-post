// Placeholder for platforms added in later phases (X = Phase 2, YouTube + TikTok = Phase 3).
export async function publish({ account }) {
  throw new Error(`${account.platform} posting is not built yet (coming in a later phase)`);
}
export async function whoami({ account }) {
  return `${account.platform}: not built yet`;
}
