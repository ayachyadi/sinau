import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { normalizeRole } from "@/lib/roles";

// Server-only. Used by API routes to check who is calling and with what role.
//
// Verifying an ID token only needs the project id (it checks the signature
// against Google's public keys), so no service account is required for that.
// Optionally set FIREBASE_SERVICE_ACCOUNT_JSON (the full service-account JSON
// as one env var) if you later need admin-only calls such as setCustomUserClaims.
function getAdminApp() {
  if (getApps().length) return getApps()[0];

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (raw) {
    return initializeApp({ credential: cert(JSON.parse(raw)), projectId });
  }
  return initializeApp({ projectId });
}

// Returns { uid, role, token } for a valid `Authorization: Bearer <idToken>`
// header, or null if the header is missing/invalid/expired.
export async function getCallerFromRequest(request) {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) return null;

  try {
    const decoded = await getAuth(getAdminApp()).verifyIdToken(match[1]);
    return { uid: decoded.uid, role: normalizeRole(decoded.role), token: decoded };
  } catch {
    return null;
  }
}
