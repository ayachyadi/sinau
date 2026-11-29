/**
 * Membuat akses admin (atau teacher) baru lewat terminal — akun Firebase Auth +
 * custom claim `role` + profil dasar supaya tidak tersangkut di layar onboarding.
 *
 * Pemakaian:
 *   node scripts/createAdmin.js --email=kamu@contoh.com
 *       -> menanyakan kata sandi (tidak tampil di layar, diminta dua kali)
 *   node scripts/createAdmin.js --email=kamu@contoh.com --generate
 *       -> membuat kata sandi acak yang kuat dan menampilkannya SEKALI di terminal
 *   Opsi:
 *     --role=admin|teacher     (bawaan: admin)
 *     --name="Nama"            nama pada profil (bawaan: "Admin")
 *     --grade=1                kelas pada profil (bawaan: 1)
 *     --no-profile             jangan buat profil (kamu akan diminta mengisinya saat login pertama)
 *     --reset-password         kalau akun sudah ada: ganti kata sandinya juga
 *     --password=...           TIDAK disarankan: kata sandi di argumen tersimpan di riwayat shell
 *
 * Kalau akun dengan email itu sudah ada, skrip hanya menetapkan role-nya (dan
 * mengeluarkan sesi login lama supaya role baru terbaca). Kata sandi lama tidak diubah
 * kecuali --reset-password. Aman dijalankan ulang.
 *
 * Setup: sama dengan `npm run seed` (service-account.json di root proyek).
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROLES_ALLOWED = ["admin", "teacher"];
const MIN_PASSWORD_LENGTH = 8;

function generatePassword(length = 20) {
  // Tanpa karakter yang mudah tertukar (0/O, 1/l/I).
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

// Membaca satu baris dari terminal TANPA menampilkan ketikan.
function promptHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error("Terminal tidak interaktif. Gunakan --generate, atau jalankan dari terminal VS Code."));
      return;
    }
    const readline = require("readline");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (text) => {
      if (text.includes(question)) process.stdout.write(text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    rl.on("SIGINT", () => {
      rl.close();
      reject(new Error("Dibatalkan."));
    });
  });
}

// Murni terhadap `auth`/`db` yang diberikan (diuji dengan tiruan).
//   ask(question) -> Promise<string> : pembaca kata sandi tersembunyi
async function createAccess({ auth, db, email, role = "admin", name = "Admin", grade = "1", profile = true, password = null, generate = false, resetPassword = false, ask, log = console.log, now = () => new Date() }) {
  email = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email tidak valid. Pakai: --email=kamu@contoh.com");
  if (!ROLES_ALLOWED.includes(role)) throw new Error(`Role tidak valid: "${role}". Pilihan: ${ROLES_ALLOWED.join(", ")}.`);

  let user = null;
  try {
    user = await auth.getUserByEmail(email);
  } catch (err) {
    if (err.code !== "auth/user-not-found") throw err;
  }

  const needsPassword = !user || resetPassword;
  let finalPassword = null;
  let generated = false;

  if (needsPassword) {
    if (password) finalPassword = password;
    else if (generate) {
      finalPassword = generatePassword();
      generated = true;
    } else {
      const first = await ask("Kata sandi baru (min. 8 karakter): ");
      const second = await ask("Ulangi kata sandi: ");
      if (first !== second) throw new Error("Kedua kata sandi tidak sama.");
      finalPassword = first;
    }
    if (finalPassword.length < MIN_PASSWORD_LENGTH) throw new Error(`Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }

  let created = false;
  if (!user) {
    user = await auth.createUser({ email, password: finalPassword, emailVerified: true, displayName: name, disabled: false });
    created = true;
  } else if (resetPassword) {
    await auth.updateUser(user.uid, { password: finalPassword });
  }

  // Role sebagai custom claim; claim lain yang sudah ada dipertahankan.
  const previousRole = (user.customClaims && user.customClaims.role) || null;
  await auth.setCustomUserClaims(user.uid, { ...(user.customClaims || {}), role });
  // Claim baru baru terbaca setelah token diperbarui; mengeluarkan sesi lama membuatnya langsung berlaku.
  if (!created && previousRole !== role) await auth.revokeRefreshTokens(user.uid);

  // Profil dasar supaya tidak diminta mengisi nama anak + kelas. Profil yang sudah lengkap tidak diubah.
  let profileCreated = false;
  if (profile) {
    const ref = db.collection("users").doc(user.uid);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() : {};
    if (!existing.childName || !existing.grade) {
      await ref.set({ email, childName: existing.childName || name, grade: String(existing.grade || grade), childPhotoURL: existing.childPhotoURL ?? null, createdAt: existing.createdAt || now() }, { merge: true });
      profileCreated = true;
    }
  }

  log("");
  log(created ? "Akun BARU dibuat." : "Akun sudah ada.");
  log(`  Email : ${email}`);
  log(`  UID   : ${user.uid}`);
  log(`  Role  : ${role}${previousRole && previousRole !== role ? ` (sebelumnya: ${previousRole})` : ""}`);
  if (profile) log(`  Profil: ${profileCreated ? `dibuat (nama "${name}", kelas ${grade})` : "sudah lengkap, tidak diubah"}`);
  if (generated) {
    log("");
    log("  Kata sandi sementara (ditampilkan SEKALI, simpan sekarang, ganti setelah login):");
    log(`  ${finalPassword}`);
  }
  if (!created && resetPassword) log("  Kata sandi sudah diganti.");
  log("");
  log("Login lewat tab Masuk di aplikasi. Kalau sebelumnya sudah login, keluar lalu masuk lagi agar role terbaca.");
  return { uid: user.uid, created, role, previousRole, profileCreated, generatedPassword: generated ? finalPassword : null };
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
  if (!args.email || args.email === true) throw new Error("Pakai: node scripts/createAdmin.js --email=kamu@contoh.com [--generate]");

  const admin = require("firebase-admin");
  const keyPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(keyPath)) throw new Error("service-account.json tidak ditemukan di root proyek.");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, "utf8"))) });

  if (args.password && args.password !== true) console.warn("Peringatan: kata sandi di argumen tersimpan di riwayat shell. Lebih aman tanpa --password.");

  await createAccess({
    auth: admin.auth(),
    db: admin.firestore(),
    email: args.email,
    role: args.role && args.role !== true ? args.role : "admin",
    name: args.name && args.name !== true ? args.name : "Admin",
    grade: args.grade && args.grade !== true ? String(args.grade) : "1",
    profile: !args["no-profile"],
    password: args.password && args.password !== true ? args.password : null,
    generate: Boolean(args.generate),
    resetPassword: Boolean(args["reset-password"]),
    ask: promptHidden,
    now: () => admin.firestore.Timestamp.now(),
  });
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { createAccess, generatePassword };
