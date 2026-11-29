/**
 * Menghapus SEMUA akun Firebase Auth yang tidak punya role yang valid.
 *
 * Akun "punya role" kalau custom claim `role` bernilai salah satu dari
 * student | parent | teacher | admin (src/lib/roles.js). Yang dihapus: akun tanpa claim
 * (termasuk SEMUA akun yang mendaftar lewat form biasa dan akun testing lama yang dulu
 * admin karena UID) serta akun dengan nilai role yang tidak dikenal.
 *
 * INI TIDAK BISA DIBATALKAN. Pengaman:
 *   - Dry-run secara bawaan: hanya menampilkan siapa yang akan dihapus dan siapa yang tetap.
 *   - Menolak berjalan kalau setelah penghapusan tidak ada satu pun admin yang tersisa
 *     (jalankan scripts/createAdmin.js dulu).
 *   - --apply WAJIB disertai --confirm=<jumlah akun yang akan dihapus>. Kalau jumlahnya
 *     berubah sejak dry-run, skrip berhenti.
 *   - Daftar akun yang dihapus (uid, email, nama, waktu dibuat/login terakhir, provider,
 *     claim) disimpan ke backups/purged-users-<waktu>.json SEBELUM penghapusan. Berkas ini
 *     berisi email, jadi jangan di-commit ke Git.
 *
 * Yang dihapus hanya akun Auth (tidak bisa login lagi). Data Firestore mereka (users/<uid>
 * beserta attempt) tidak ikut terhapus kecuali memakai --purge-data.
 *
 * Pemakaian:
 *   node scripts/purgeUsersWithoutRole.js
 *   node scripts/purgeUsersWithoutRole.js --keep=teman@contoh.com,<uid>
 *   node scripts/purgeUsersWithoutRole.js --apply --confirm=<jumlah> [--purge-data]
 *
 * Setup: sama dengan `npm run seed` (service-account.json di root proyek).
 */

const fs = require("fs");
const path = require("path");

const VALID_ROLES = ["student", "parent", "teacher", "admin"];

const roleOf = (user) => {
  const r = user.customClaims && user.customClaims.role;
  return VALID_ROLES.includes(r) ? r : null;
};

// Murni (diuji terpisah). `keep`: daftar uid atau email yang tidak boleh dihapus.
function classifyUsers(users, { keep = [] } = {}) {
  const protectedKeys = new Set(keep.map((k) => String(k).trim().toLowerCase()).filter(Boolean));
  const kept = [];
  const toDelete = [];
  for (const user of users) {
    const role = roleOf(user);
    const protectedByUser = protectedKeys.has(user.uid.toLowerCase()) || (user.email && protectedKeys.has(user.email.toLowerCase()));
    if (role) kept.push({ user, role, reason: `role ${role}` });
    else if (protectedByUser) kept.push({ user, role: null, reason: "dilindungi (--keep)" });
    else toDelete.push({ user, invalidRole: user.customClaims && user.customClaims.role !== undefined ? String(user.customClaims.role) : null });
  }
  return { kept, toDelete };
}

async function listAllUsers(auth) {
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

const describe = (user) => ({
  uid: user.uid,
  email: user.email || null,
  displayName: user.displayName || null,
  createdAt: user.metadata && user.metadata.creationTime || null,
  lastSignIn: user.metadata && user.metadata.lastSignInTime || null,
  providers: (user.providerData || []).map((p) => p.providerId),
  customClaims: user.customClaims || null,
});

async function purge({ auth, db, apply = false, confirm = null, keep = [], purgeData = false, writeBackup, log = console.log }) {
  const users = await listAllUsers(auth);
  const { kept, toDelete } = classifyUsers(users, { keep });

  const byRole = {};
  for (const k of kept) byRole[k.reason] = (byRole[k.reason] || 0) + 1;
  const admins = kept.filter((k) => k.role === "admin").length;

  log(`Total akun: ${users.length}. Tetap: ${kept.length}. Akan dihapus: ${toDelete.length}.`);
  log("\nAkun yang TETAP:");
  if (kept.length === 0) log("  (tidak ada)");
  for (const k of kept) log(`  ${k.reason.padEnd(20)} ${k.user.email || "(tanpa email)"}  ${k.user.uid}`);

  log("\nAkun yang AKAN DIHAPUS:");
  if (toDelete.length === 0) log("  (tidak ada)");
  for (const d of toDelete.slice(0, 100)) {
    const last = (d.user.metadata && d.user.metadata.lastSignInTime) || "belum pernah login";
    log(`  ${(d.user.email || "(tanpa email)").padEnd(34)} ${d.user.uid}  login terakhir: ${last}${d.invalidRole ? `  [role tidak valid: "${d.invalidRole}"]` : ""}`);
  }
  if (toDelete.length > 100) log(`  … dan ${toDelete.length - 100} akun lainnya`);

  const blockers = [];
  if (admins === 0) blockers.push("Tidak akan ada admin yang tersisa. Buat dulu: node scripts/createAdmin.js --email=kamu@contoh.com");
  for (const b of blockers) log(`\nDIBLOKIR: ${b}`);

  if (!apply) {
    if (toDelete.length > 0 && blockers.length === 0) {
      log(`\nDry-run: tidak ada yang dihapus. Untuk menghapus:\n  node scripts/purgeUsersWithoutRole.js --apply --confirm=${toDelete.length}${purgeData ? " --purge-data" : ""}`);
      if (!purgeData) log("Data Firestore mereka (users/<uid>) tidak ikut terhapus kecuali ditambah --purge-data.");
    }
    return { deleted: 0, planned: toDelete.length, blocked: blockers.length > 0 };
  }

  if (blockers.length > 0) throw new Error(blockers[0]);
  if (toDelete.length === 0) {
    log("\nTidak ada yang perlu dihapus.");
    return { deleted: 0, planned: 0, blocked: false };
  }
  if (String(confirm) !== String(toDelete.length)) {
    throw new Error(`Konfirmasi tidak cocok: akan menghapus ${toDelete.length} akun. Jalankan ulang dengan --confirm=${toDelete.length}.`);
  }

  const backupPath = writeBackup(toDelete.map((d) => describe(d.user)));
  log(`\nDaftar akun yang dihapus disimpan di: ${backupPath} (berisi email, jangan di-commit)`);

  const uids = toDelete.map((d) => d.user.uid);
  const deletedUids = [];
  const failures = [];
  for (let i = 0; i < uids.length; i += 1000) {
    const chunk = uids.slice(i, i + 1000);
    const result = await auth.deleteUsers(chunk);
    const failedIdx = new Set(result.errors.map((e) => e.index));
    chunk.forEach((uid, idx) => {
      if (failedIdx.has(idx)) failures.push({ uid, error: (result.errors.find((e) => e.index === idx).error || {}).message || "gagal" });
      else deletedUids.push(uid);
    });
  }

  let dataPurged = 0;
  if (purgeData) {
    for (const uid of deletedUids) {
      try {
        await db.recursiveDelete(db.collection("users").doc(uid));
        dataPurged++;
      } catch (err) {
        failures.push({ uid, error: `data Firestore: ${err.message || err}` });
      }
    }
  }

  log(`\nSelesai: ${deletedUids.length} akun dihapus${purgeData ? `, data Firestore dihapus untuk ${dataPurged} akun` : ""}.`);
  for (const f of failures) log(`  GAGAL ${f.uid}: ${f.error}`);
  return { deleted: deletedUids.length, planned: toDelete.length, failures, dataPurged, backupPath, blocked: false };
}

function parseArgs() {
  const args = {};
  for (const a of process.argv.slice(2)) {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    if (k) args[k] = v.length ? v.join("=") : true;
  }
  return args;
}

async function main() {
  const args = parseArgs();
  const admin = require("firebase-admin");
  const keyPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(keyPath)) throw new Error("service-account.json tidak ditemukan di root proyek.");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, "utf8"))) });

  const result = await purge({
    auth: admin.auth(),
    db: admin.firestore(),
    apply: Boolean(args.apply),
    confirm: args.confirm && args.confirm !== true ? args.confirm : null,
    keep: args.keep && args.keep !== true ? String(args.keep).split(",") : [],
    purgeData: Boolean(args["purge-data"]),
    writeBackup: (records) => {
      const dir = path.join(__dirname, "..", "backups");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `purged-users-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
      fs.writeFileSync(file, JSON.stringify({ purgedAt: new Date().toISOString(), users: records }, null, 2), { flag: "wx" });
      return file;
    },
  });
  if (result.blocked || (result.failures && result.failures.length > 0)) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { classifyUsers, purge, VALID_ROLES };
