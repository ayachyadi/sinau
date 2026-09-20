// Plain utility, safe to import from both client components and server API routes.
export function generateId(prefix = "q") {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
