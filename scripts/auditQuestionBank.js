/**
 * Audit bank soal — mendeteksi soal dengan lebih dari satu jawaban benar
 * (multiple-correct) dan soal yang ambigu.
 *
 * Dua lapis pemeriksaan:
 *   1. STATIS (selalu jalan, tanpa jaringan): aturan deterministik pada struktur
 *      soal dan kunci jawaban (lihat RULES di src/lib/questionAudit.mjs).
 *   2. AI "blind solve" (opsional, --ai): Gemini mengerjakan tiap soal TANPA
 *      melihat kunci jawaban. Kalau AI menganggap lebih dari satu pilihan benar,
 *      atau pilihannya berbeda dari kunci, soal ditandai. Untuk soal isian, AI
 *      diminta menyebut jawaban-jawaban sah yang BERBEDA MAKNA; yang tidak
 *      tercakup kunci ditandai.
 *
 * Hasil skrip adalah saringan, bukan vonis: setiap temuan perlu ditinjau guru.
 *
 * Aturan, prompt, dan pemetaan hasil AI ada di src/lib/questionAudit.mjs — modul yang
 * sama dipakai fitur "Audit Ambiguitas (AI)" di halaman admin, jadi hasil CLI dan UI konsisten.
 *
 * Pemakaian:
 *   node scripts/auditQuestionBank.js                            (data/questions.json, hanya aturan statis)
 *   node scripts/auditQuestionBank.js --file=data/questions.json
 *   node scripts/auditQuestionBank.js --grade=1                  (baca Firestore, butuh service-account.json)
 *   node scripts/auditQuestionBank.js --grade=1 --ai             (+ AI blind solve, butuh GEMINI_API_KEY)
 *   Opsi: --only=subject-03  --limit=20  --out=audit  --live-only
 *
 *   --out=<folder> menulis <folder>/audit-report.json dan <folder>/audit-report.md
 *   Exit code 1 kalau ada temuan berkeparahan "kritis" (bisa dipakai sebagai gerbang sebelum publish).
 */

const fs = require("fs");
const path = require("path");

// Modul bersama berformat ESM (.mjs) tanpa import; dimuat dengan import() dinamis.
let shared;
async function loadShared() {
  if (!shared) shared = await import("../src/lib/questionAudit.mjs");
  return shared;
}

// ------------------------------------------------------------- AI layer ----

async function createGeminiSolver() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY belum diatur (diperlukan untuk --ai).");
  const { GoogleGenAI } = await import("@google/genai");
  const { buildSolvePrompt, solveSchemaFor } = await loadShared();
  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";

  async function call(q, ctx) {
    let lastErr;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: buildSolvePrompt(q, ctx),
          config: { responseMimeType: "application/json", responseSchema: solveSchemaFor(q), temperature: 0 },
        });
        return JSON.parse(res.text);
      } catch (err) {
        lastErr = err;
        const retryable = /429|500|503|UNAVAILABLE|overloaded|RESOURCE_EXHAUSTED/i.test(String(err && (err.message || err)));
        if (!retryable) break;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
    throw lastErr;
  }

  const solver = (q, ctx) => call(q, ctx);
  solver.model = model;
  return solver;
}

// ------------------------------------------------------------- pipeline ----

// bank: { subjects: [{ id, name, questions: [...] }] }
async function auditBank(bank, { grade = "1", solver = null, only = null, limit = null, liveOnly = false, onProgress = () => {} } = {}) {
  const { SEVERITIES, staticFindings, duplicateStemFindings, aiFindings, sortFindings } = await loadShared();
  const results = [];
  let audited = 0;

  for (const subject of bank.subjects || []) {
    if (only && subject.id !== only) continue;
    const questions = (subject.questions || []).filter((q) => !liveOnly || !q.status || q.status === "published");
    const dupes = duplicateStemFindings(questions);

    for (const q of questions) {
      if (limit && audited >= limit) break;
      audited++;

      const findings = [...staticFindings(q), ...(dupes.get(q.id) || [])];
      if (solver && q.imageUrl) {
        // Soal bergambar tidak bisa dinilai tanpa gambarnya; UI admin menyertakan gambar, CLI tidak.
        findings.push({ layer: "ai", rule: "AI_SKIPPED_IMAGE", severity: "rendah", title: "Pemeriksaan AI dilewati", message: "Soal memakai gambar. Gunakan Audit Ambiguitas di halaman admin untuk soal bergambar." });
      } else if (solver) {
        try {
          const solved = await solver(q, { grade, subjectName: subject.name });
          findings.push(...aiFindings(q, solved));
        } catch (err) {
          findings.push({ layer: "ai", rule: "AI_ERROR", severity: "rendah", title: "Pemeriksaan AI gagal", message: String((err && err.message) || err).slice(0, 300) });
        }
      }

      results.push({
        id: q.id,
        subjectId: subject.id,
        subjectName: subject.name,
        type: q.type,
        status: q.status || null,
        question: q.question,
        key: q.correct_answer_text || q.correct_answer,
        findings: sortFindings(findings),
      });
      onProgress(audited, q);
    }
  }

  const NOT_A_FINDING = ["AI_ERROR", "AI_SKIPPED_IMAGE"];
  const flagged = results.filter((r) => r.findings.some((f) => !NOT_A_FINDING.includes(f.rule)));
  const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  const byRule = {};
  for (const r of results) {
    for (const f of r.findings) {
      bySeverity[f.severity]++;
      byRule[f.rule] = (byRule[f.rule] || 0) + 1;
    }
  }
  return {
    generatedAt: new Date().toISOString(),
    layers: solver ? ["static", "ai"] : ["static"],
    aiModel: solver && solver.model ? solver.model : null,
    totals: { audited: results.length, flagged: flagged.length, clean: results.length - flagged.length },
    findingsBySeverity: bySeverity,
    findingsByRule: byRule,
    results,
  };
}

// --------------------------------------------------------------- output ----

const SEVERITIES = ["kritis", "tinggi", "sedang", "rendah"];

function toMarkdown(report) {
  const lines = [];
  lines.push("# Laporan Audit Bank Soal", "");
  lines.push(`- Dibuat: ${report.generatedAt}`);
  lines.push(`- Lapisan: ${report.layers.join(" + ")}${report.aiModel ? ` (model ${report.aiModel})` : ""}`);
  lines.push(`- Soal diperiksa: ${report.totals.audited}; bertemuan: ${report.totals.flagged}; tanpa temuan: ${report.totals.clean}`);
  lines.push(`- Temuan: ${SEVERITIES.map((s) => `${s} ${report.findingsBySeverity[s]}`).join(", ")}`, "");
  lines.push("| ID | Mapel | Tipe | Keparahan | Aturan | Penjelasan |", "| --- | --- | --- | --- | --- | --- |");
  for (const r of report.results) {
    for (const f of r.findings) {
      lines.push(`| ${r.id} | ${r.subjectName} | ${r.type} | ${f.severity} | ${f.rule} | ${f.message.replace(/\|/g, "\\|")} |`);
    }
  }
  return lines.join("\n") + "\n";
}

function printSummary(report) {
  console.log(`\nAudit selesai: ${report.totals.audited} soal, ${report.totals.flagged} bertemuan.`);
  console.log(`Temuan menurut keparahan: ${SEVERITIES.map((s) => `${s}=${report.findingsBySeverity[s]}`).join("  ")}`);
  for (const sev of SEVERITIES) {
    for (const r of report.results) {
      for (const f of r.findings.filter((x) => x.severity === sev)) {
        console.log(`[${sev.toUpperCase().padEnd(6)}] ${r.id} ${f.rule}: ${f.message}`);
      }
    }
  }
}

// ----------------------------------------------------------------- main ----

function parseArgs() {
  const args = {};
  for (const a of process.argv.slice(2)) {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    if (k) args[k] = v.length ? v.join("=") : true;
  }
  return args;
}

async function loadFromFirestore(grade) {
  const admin = require("firebase-admin");
  const keyPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(keyPath)) throw new Error("service-account.json tidak ditemukan di root proyek.");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, "utf8"))) });
  const db = admin.firestore();

  const subjectsSnap = await db.collection("questionBanks").doc(grade).collection("subjects").get();
  const subjects = [];
  for (const s of subjectsSnap.docs) {
    const qSnap = await s.ref.collection("questions").orderBy("order").get();
    subjects.push({
      id: s.id,
      name: s.data().name || s.id,
      questions: qSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    });
  }
  return { subjects };
}

async function main() {
  const args = parseArgs();
  const grade = args.grade && args.grade !== true ? String(args.grade) : "1";

  let bank;
  if (args.grade && !args.file) {
    console.log(`Membaca bank soal Kelas ${grade} dari Firestore...`);
    bank = await loadFromFirestore(grade);
  } else {
    const file = path.join(__dirname, "..", args.file && args.file !== true ? args.file : "data/questions.json");
    console.log(`Membaca ${file}...`);
    bank = JSON.parse(fs.readFileSync(file, "utf8"));
  }

  const solver = args.ai ? await createGeminiSolver() : null;
  if (solver) console.log(`Lapisan AI aktif (model ${solver.model}). Ini memakai kuota Gemini; satu panggilan per soal.`);

  const report = await auditBank(bank, {
    grade,
    solver,
    only: args.only && args.only !== true ? args.only : null,
    limit: args.limit ? Number(args.limit) : null,
    liveOnly: Boolean(args["live-only"]),
    onProgress: solver ? (n, q) => process.stdout.write(`\r  AI memeriksa soal ${n} (${q.id})   `) : undefined,
  });

  printSummary(report);

  if (args.out) {
    const dir = path.resolve(path.join(__dirname, ".."), args.out === true ? "audit" : args.out);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "audit-report.json"), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(dir, "audit-report.md"), toMarkdown(report));
    console.log(`\nLaporan ditulis ke ${dir}/audit-report.{json,md}`);
  }

  if (report.findingsBySeverity.kritis > 0) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { auditBank, createGeminiSolver, toMarkdown, loadShared };
