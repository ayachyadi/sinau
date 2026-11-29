/**
 * Assign (or clear) a user's role. The role is stored as the Firebase Auth
 * custom claim `role` — the only place the app and firestore.rules read it from.
 *
 * Roles: student | parent | teacher | admin   (see src/lib/roles.js)
 *
 * Setup: same service-account.json as `npm run seed` (project root).
 *
 * Usage:
 *   npm run set-role -- --email=yadi@sinau.com --role=admin
 *   npm run set-role -- --uid=<firebase uid>   --role=teacher
 *   npm run set-role -- --email=someone@mail.com --role=none     (removes the role)
 *   npm run set-role -- --list                                    (users that have a role)
 *
 * Claims are baked into the user's ID token, so a change shows up after they
 * sign out and back in (or within ~1 hour, when the token refreshes on its own).
 */

const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

const VALID_ROLES = ["student", "parent", "teacher", "admin"];

function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    if (key) args[key] = rest.length ? rest.join("=") : true;
  }
  return args;
}

function initAdmin() {
  const keyPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(keyPath)) {
    console.error("service-account.json tidak ditemukan di root proyek.");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert(require(keyPath)) });
}

async function listRoles() {
  let pageToken;
  let found = 0;
  do {
    const page = await admin.auth().listUsers(1000, pageToken);
    for (const u of page.users) {
      const role = u.customClaims && u.customClaims.role;
      if (role) {
        console.log(`${role.padEnd(8)} ${u.uid}  ${u.email || "(tanpa email)"}`);
        found++;
      }
    }
    pageToken = page.pageToken;
  } while (pageToken);
  if (!found) console.log("Belum ada user dengan role.");
}

async function main() {
  const args = parseArgs();
  initAdmin();

  if (args.list) return listRoles();

  const { email, uid, role } = args;
  if ((!email && !uid) || !role || role === true) {
    console.error("Pakai: --email=<email> atau --uid=<uid>, plus --role=<student|parent|teacher|admin|none>");
    process.exit(1);
  }
  if (role !== "none" && !VALID_ROLES.includes(role)) {
    console.error(`Role tidak valid: "${role}". Pilihan: ${VALID_ROLES.join(", ")}, none.`);
    process.exit(1);
  }

  const user = email ? await admin.auth().getUserByEmail(email) : await admin.auth().getUser(uid);

  // Merge into existing claims so any other claims on the account survive.
  const claims = { ...(user.customClaims || {}) };
  if (role === "none") delete claims.role;
  else claims.role = role;

  await admin.auth().setCustomUserClaims(user.uid, claims);
  console.log(`${user.email || user.uid}: role ${role === "none" ? "dihapus" : `= ${role}`}.`);
  console.log("Berlaku setelah user logout/login lagi (atau otomatis dalam ~1 jam).");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
