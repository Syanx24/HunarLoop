import "server-only";

// Only compare the opaque ID derived from the authenticated account on the server.
export function isCreditAdmin(id: string) {
  return !!id && process.env.HUNARLOOP_ADMIN_ID?.trim() === id;
}
