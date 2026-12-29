import "server-only";

// Preserve the existing setting for single-admin deployments. Match complete
// server-derived account IDs only, never an email, prefix or client role.
export function isCreditAdmin(id: string): boolean {
  if (!/^[a-f0-9]{32}$/.test(id)) return false;
  return process.env.HUNARLOOP_ADMIN_ID?.split(/[,\r\n]/).some(value => value.trim() === id) ?? false;
}
