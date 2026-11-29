// Audit ambiguitas soal: mendeteksi soal dengan lebih dari satu jawaban benar
// dan soal yang ambigu.
//
// Modul ini sengaja murni (tanpa import) supaya bisa dipakai di tiga tempat dari
// satu sumber kebenaran:
//   - route API  src/app/api/audit-questions/route.js   (pemanggilan Gemini)
//   - UI admin   src/components/QuestionAuditPanel.js    (hasil + penyimpanan)
//   - CLI        scripts/auditQuestionBank.js            (audit massal / CI)
//
// Dua lapis:
//   1. STATIS  — aturan deterministik pada struktur soal dan kunci.
//   2. AI "blind solve" — Gemini mengerjakan soal TANPA melihat kunci; hasilnya
//      dibandingkan dengan kunci (lihat buildSolvePrompt + aiFindings).

export const SEVERITIES = ["kritis", "tinggi", "sedang", "rendah"];

export const SEVERITY_LABELS = {
  kritis: "Kritis",
  tinggi: "Tinggi",
  sedang: "Sedang",
  rendah: "Rendah",
};

export function severityRank(severity) {
  const i = SEVERITIES.indexOf(severity);
  return i === -1 ? SEVERITIES.length : i;
}

// ---------------------------------------------------------------- helpers ---

// Sama dengan normalize() di src/lib/scoring.js, supaya "tercakup kunci"
// diukur dengan cara yang sama seperti penilai di aplikasi.
export function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:'"()-]/g, "")
    .replace(/\s+/g, "");
}

// Versi ringan untuk membandingkan teks pilihan (tanda baca dipertahankan,
// karena pilihan seperti "." dan "?" memang berbeda).
export function plain(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[m][n];
}

// Sama dengan isCloseEnough() di src/lib/scoring.js.
export function closeEnough(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen <= 4) return false;
  return levenshtein(a, b) <= (maxLen <= 7 ? 1 : 2);
}

// Jawaban yang diterima penilai untuk soal isian: kunci dipisah koma.
export function acceptedAnswers(q) {
  const list = `${q.correct_answer || ""},${q.correct_answer_text || ""}`
    .split(",")
    .map((s) => normalize(s))
    .filter(Boolean);
  return [...new Set(list)];
}

export const isChoice = (q) => q.type === "PG" || q.type === "BS";

// ----------------------------------------------------------------- rules ---
// Setiap aturan: id, keparahan, judul, dan test(q) yang mengembalikan string
// penjelasan (temuan) atau null.

const ALL_OF_ABOVE =
  /(semua|seluruh)\s*(jawaban|pilihan)?\s*(di atas\s*)?(benar|salah|betul)|(benar|salah)\s*semua|semua\s*(jawaban\s*)?di atas|tidak ada\s*(jawaban\s*)?(yang\s*)?(benar|salah)|keduanya\s*(benar|salah)|all of the above|none of the above/i;

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const RULES = [
  {
    id: "KEY_NOT_IN_OPTIONS",
    severity: "kritis",
    title: "Kunci jawaban tidak ada di pilihan",
    test: (q) => {
      if (!isChoice(q)) return null;
      const ids = (q.options || []).map((o) => String(o.id));
      return ids.includes(String(q.correct_answer))
        ? null
        : `Kunci "${q.correct_answer}" tidak cocok dengan id pilihan manapun (${ids.join(", ") || "tidak ada pilihan"}).`;
    },
  },
  {
    id: "KEY_TEXT_MISMATCH",
    severity: "kritis",
    title: "Teks kunci tidak sama dengan teks pilihan yang dikunci",
    test: (q) => {
      if (!isChoice(q) || !q.correct_answer_text) return null;
      const opt = (q.options || []).find((o) => String(o.id) === String(q.correct_answer));
      if (!opt) return null;
      return plain(opt.text) === plain(q.correct_answer_text)
        ? null
        : `Pilihan ${opt.id} berbunyi "${opt.text}", tetapi correct_answer_text "${q.correct_answer_text}".`;
    },
  },
  {
    id: "DUPLICATE_OPTIONS",
    severity: "tinggi",
    title: "Dua pilihan atau lebih berisi teks yang sama",
    test: (q) => {
      if (!isChoice(q)) return null;
      const seen = new Map();
      for (const o of q.options || []) {
        const key = plain(o.text);
        if (seen.has(key)) return `Pilihan ${seen.get(key)} dan ${o.id} sama-sama berbunyi "${o.text}".`;
        seen.set(key, o.id);
      }
      return null;
    },
  },
  {
    id: "ALL_OF_THE_ABOVE",
    severity: "tinggi",
    title: 'Pilihan majemuk ("semua benar", "tidak ada yang benar")',
    test: (q) => {
      if (q.type !== "PG") return null;
      const hit = (q.options || []).find((o) => ALL_OF_ABOVE.test(o.text));
      if (!hit) return null;
      return `Pilihan ${hit.id} ("${hit.text}") bergantung pada pilihan lain, sehingga kunci hanya benar kalau semua pilihan lain benar-benar sesuai. Verifikasi tiap pilihan.`;
    },
  },
  {
    id: "OPTION_CONTAINS_OTHER",
    severity: "sedang",
    title: "Satu pilihan memuat pilihan lain",
    test: (q) => {
      if (q.type !== "PG") return null;
      const opts = (q.options || []).map((o) => ({ id: o.id, t: plain(o.text) }));
      for (const a of opts) {
        for (const b of opts) {
          // Kata utuh saja ("bunga" dalam "bunga mawar"); "eyes" dalam "eyess"
          // adalah salah ejaan pengecoh, bukan dua jawaban benar.
          const asWord = new RegExp(`(^|\\s)${escapeRegExp(a.t)}(\\s|$)`);
          if (a.id !== b.id && a.t.length >= 4 && asWord.test(b.t)) {
            return `Pilihan ${b.id} ("${b.t}") memuat pilihan ${a.id} ("${a.t}"); keduanya bisa sama-sama dianggap benar.`;
          }
        }
      }
      return null;
    },
  },
  {
    id: "TOO_FEW_OPTIONS",
    severity: "sedang",
    title: "Pilihan ganda kurang dari 3 pilihan",
    test: (q) => (q.type === "PG" && (q.options || []).length < 3 ? `Hanya ${(q.options || []).length} pilihan.` : null),
  },
  {
    id: "BS_OPTIONS",
    severity: "rendah",
    title: "Soal Benar/Salah tidak punya tepat dua pilihan",
    test: (q) => (q.type === "BS" && (q.options || []).length !== 2 ? `Ada ${(q.options || []).length} pilihan.` : null),
  },
  {
    id: "COMPARATIVE_NO_REFERENCE",
    severity: "sedang",
    title: "Perbandingan tanpa pembanding",
    test: (q) => {
      const s = q.question || "";
      const hasComparative = /\blebih\s+(besar|kecil|banyak|sedikit|tinggi|rendah|panjang|pendek|berat|ringan|cepat|lambat|tua|muda)\b/i.test(s);
      const hasReference = /\b(daripada|dari|dibanding|dibandingkan|di antara|diantara)\b/i.test(s);
      return hasComparative && !hasReference
        ? 'Kalimat memakai "lebih …" tanpa menyebut pembandingnya, sehingga lebih dari satu pilihan bisa memenuhi. Gunakan "paling …" atau sebutkan pembandingnya.'
        : null;
    },
  },
  {
    id: "SUBJECTIVE_QUALIFIER",
    severity: "sedang",
    title: "Kalimat soal memuat kualifikasi subjektif",
    test: (q) => {
      const m = (q.question || "").match(/bagi sebagian orang|menurut(mu| kamu| anda)|favorit|paling (suka|disukai|enak|bagus|indah)|kadang-kadang|\bmungkin\b/i);
      return m ? `Frasa "${m[0]}" membuat jawaban bergantung pada selera, sehingga pilihan lain bisa dibenarkan.` : null;
    },
  },
  {
    id: "OPEN_ENDED_SINGLE_KEY",
    severity: "tinggi",
    title: "Soal isian terbuka tetapi hanya satu jawaban diterima",
    test: (q) => {
      if (q.type !== "ISIAN") return null;
      const s = q.question || "";
      const openStem =
        /\b(salah satu|satu contoh|satu cara|sebuah contoh|sebutkan\s+(satu|beberapa))\b/i.test(s) ||
        /apa yang (harus|perlu|sebaiknya|dapat|bisa) (kita )?(dilakukan|lakukan)/i.test(s);
      const n = acceptedAnswers(q).length;
      return openStem && n <= 1
        ? `Soal meminta contoh/cara/salah satu jawaban, tetapi hanya ${n} jawaban diterima ("${q.correct_answer_text || q.correct_answer}"). Jawaban lain yang benar akan dinilai salah.`
        : null;
    },
  },
  {
    id: "ENUMERATION_SINGLE_KEY",
    severity: "sedang",
    title: 'Soal "sebutkan …" dengan satu kunci',
    test: (q) => {
      if (q.type !== "ISIAN") return null;
      const s = q.question || "";
      if (!/\b(sebutkan|tuliskan|berikan)\b/i.test(s)) return null;
      if (/\b(salah satu|satu contoh|satu cara|sebuah contoh|sebutkan\s+(satu|beberapa))\b/i.test(s)) return null; // sudah ditangkap aturan di atas
      return acceptedAnswers(q).length <= 1
        ? "Soal meminta menyebutkan sesuatu tetapi hanya satu bentuk jawaban diterima. Pastikan jawaban sahnya memang tunggal, atau daftarkan sinonim/variannya (dipisah koma)."
        : null;
    },
  },
  {
    id: "LONG_PHRASE_KEY",
    severity: "sedang",
    title: "Kunci isian berupa frasa panjang",
    test: (q) => {
      if (q.type !== "ISIAN" || acceptedAnswers(q).length !== 1) return null;
      const words = String(q.correct_answer_text || q.correct_answer || "").trim().split(/\s+/).length;
      return words >= 3 ? `Kunci berupa frasa ${words} kata; hampir tidak ada siswa yang menulis persis begitu.` : null;
    },
  },
  {
    id: "NUMERIC_KEY_NO_WORD",
    severity: "rendah",
    title: "Kunci angka tanpa bentuk kata",
    test: (q) =>
      q.type === "ISIAN" && /^\d+$/.test(String(q.correct_answer || "").trim()) && acceptedAnswers(q).length <= 1
        ? "Jawaban dalam huruf (mis. “sembilan”) akan dinilai salah."
        : null,
  },
  {
    id: "NON_LATIN_KEY",
    severity: "rendah",
    title: "Kunci beraksara non-Latin",
    test: (q) =>
      q.type === "ISIAN" && /[\u0600-\u06FF]/.test(String(q.correct_answer || ""))
        ? "Kunci beraksara Arab; varian huruf (mis. ا/أ/إ) dan harakat dianggap berbeda."
        : null,
  },
];

export function staticFindings(q) {
  const out = [];
  for (const rule of RULES) {
    const message = rule.test(q);
    if (message) out.push({ layer: "static", rule: rule.id, severity: rule.severity, title: rule.title, message });
  }
  return out;
}

// Soal kembar dalam satu mata pelajaran (kalimat sama, kunci beda = kritis).
// Mengembalikan Map<questionId, finding[]>.
export function duplicateStemFindings(questions) {
  const byStem = new Map();
  for (const q of questions) {
    const key = `${q.type}::${normalize(q.question)}`;
    if (!byStem.has(key)) byStem.set(key, []);
    byStem.get(key).push(q);
  }
  const extra = new Map();
  for (const group of byStem.values()) {
    if (group.length < 2) continue;
    const keys = new Set(group.map((q) => normalize(q.correct_answer_text || q.correct_answer)));
    for (const q of group) {
      extra.set(q.id, [
        {
          layer: "static",
          rule: "DUPLICATE_STEM",
          severity: keys.size > 1 ? "kritis" : "sedang",
          title: "Kalimat soal kembar",
          message: `Kalimat soal sama dengan ${group.filter((x) => x !== q).map((x) => x.id).join(", ")}${keys.size > 1 ? " tetapi kuncinya berbeda" : ""}.`,
        },
      ]);
    }
  }
  return extra;
}

// ------------------------------------------------------------- AI layer ----
// Skema memakai nama tipe Gemini sebagai string biasa ("OBJECT", "ARRAY", ...)
// — sama dengan nilai enum `Type` di @google/genai.

export const CHOICE_SCHEMA = {
  type: "OBJECT",
  properties: {
    correct_option_ids: { type: "ARRAY", items: { type: "STRING" } },
    defensible_option_ids: { type: "ARRAY", items: { type: "STRING" } },
    note: { type: "STRING" },
    suggested_fix: { type: "STRING" },
  },
  required: ["correct_option_ids", "defensible_option_ids", "note", "suggested_fix"],
};

export const OPEN_SCHEMA = {
  type: "OBJECT",
  properties: {
    distinct_answers: { type: "ARRAY", items: { type: "STRING" } },
    accepted_variants: { type: "ARRAY", items: { type: "STRING" } },
    is_open_ended: { type: "BOOLEAN" },
    note: { type: "STRING" },
    suggested_fix: { type: "STRING" },
  },
  required: ["distinct_answers", "accepted_variants", "is_open_ended", "note", "suggested_fix"],
};

export function solveSchemaFor(q) {
  return isChoice(q) ? CHOICE_SCHEMA : OPEN_SCHEMA;
}

// ctx: { grade, subjectName, hasImage }. Kunci jawaban SENGAJA tidak disertakan.
export function buildSolvePrompt(q, ctx = {}) {
  const header =
    `Kamu adalah guru ahli yang menyelidiki apakah sebuah soal punya lebih dari satu jawaban benar atau ambigu. ` +
    `Soal ini untuk Kelas ${ctx.grade || "1"} SD/MI, mata pelajaran "${ctx.subjectName || "-"}". ` +
    `Kerjakan soal secara mandiri; tidak ada kunci jawaban yang diberikan. Bersikaplah teliti dan kritis, bukan mengikuti dugaan pembuat soal.` +
    (ctx.hasImage ? " Gambar yang terlampir adalah bagian dari soal." : "") +
    "\n\n";

  if (isChoice(q)) {
    return (
      header +
      `Pertanyaan: ${q.question}\nPilihan:\n${(q.options || []).map((o) => `${o.id}. ${o.text}`).join("\n")}\n\n` +
      `Tugas: (1) isi "correct_option_ids" dengan id SEMUA pilihan yang benar menurut fakta/kaidah pelajaran. ` +
      `(2) isi "defensible_option_ids" dengan id pilihan lain yang tidak sepenuhnya salah dan masih bisa dibela guru/ahli lain (kosongkan kalau tidak ada). ` +
      `(3) "note": satu kalimat alasan, Bahasa Indonesia. ` +
      `(4) "suggested_fix": satu kalimat perbaikan konkret kalau soal ambigu atau bermasalah (mis. ganti redaksi atau pengecoh tertentu); kosongkan kalau soal sudah baik. ` +
      `Kalau tidak ada pilihan yang benar, kosongkan kedua daftar id.`
    );
  }
  return (
    header +
    `Pertanyaan (isian singkat): ${q.question}\n\n` +
    `Tugas: (1) isi "distinct_answers" dengan jawaban singkat yang sah dan BERBEDA MAKNA (maksimal 6). Sinonim, ejaan lain, atau tambahan sapaan dihitung SATU jawaban. ` +
    `(2) isi "accepted_variants" dengan semua bentuk jawaban singkat yang layak diterima sebagai benar, termasuk sinonim, singkatan, ejaan atau lafal lain, dan susunan kata lain (maksimal 12; jangan masukkan jawaban yang salah). ` +
    `(3) "is_open_ended": true kalau pertanyaan secara wajar punya banyak jawaban benar yang berbeda. ` +
    `(4) "note": satu kalimat, Bahasa Indonesia. ` +
    `(5) "suggested_fix": satu kalimat perbaikan konkret kalau soal ambigu; kosongkan kalau soal sudah baik.`
  );
}

function pushUnique(list, text) {
  const key = normalize(text);
  if (key && !list.some((x) => normalize(x) === key)) list.push(String(text).trim());
}

// Mengubah jawaban AI menjadi temuan. Dipisah dari pemanggilan API supaya bisa diuji.
export function aiFindings(q, solved) {
  const out = [];
  const note = solved.note ? ` Catatan AI: ${solved.note}` : "";
  const fix = String(solved.suggested_fix || "").trim();

  if (isChoice(q)) {
    const correct = new Set((solved.correct_option_ids || []).map(String));
    const defensible = new Set((solved.defensible_option_ids || []).map(String));
    const key = String(q.correct_answer);
    const everyOk = new Set([...correct, ...defensible]);
    const add = (rule, severity, title, message) =>
      out.push({ layer: "ai", rule, severity, title, message, ...(fix ? { suggestion: fix } : {}) });

    if (correct.size === 0) {
      add("AI_NO_CORRECT_OPTION", "tinggi", "AI tidak menemukan pilihan yang benar", `AI menganggap tidak ada pilihan yang tepat.${note}`);
    } else if (!correct.has(key)) {
      add("AI_DISAGREES_WITH_KEY", "kritis", "Jawaban AI berbeda dari kunci", `Kunci ${key}, tetapi AI memilih ${[...correct].join(", ")}.${note}`);
    } else if (correct.size > 1) {
      add("AI_MULTIPLE_CORRECT", "tinggi", "AI menemukan lebih dari satu pilihan benar", `AI menganggap pilihan ${[...correct].join(", ")} sama-sama benar.${note}`);
    } else if (everyOk.size > 1) {
      add(
        "AI_DEFENSIBLE_ALTERNATIVE",
        "sedang",
        "Ada pilihan lain yang masih bisa dibela",
        `Selain ${key}, pilihan ${[...defensible].filter((id) => id !== key).join(", ")} masih bisa dibenarkan.${note}`
      );
    }
    return out;
  }

  const accepted = acceptedAnswers(q);
  const covered = (a) => accepted.some((k) => closeEnough(normalize(a), k));
  const distinct = (solved.distinct_answers || []).map((a) => String(a).trim()).filter(Boolean);
  const uncovered = distinct.filter((a) => !covered(a));

  if (!solved.is_open_ended && distinct.length >= 1 && accepted.length > 0 && !distinct.some(covered)) {
    // Soal tertutup (jawaban tunggal) tetapi AI menjawab lain dari kunci.
    out.push({
      layer: "ai",
      rule: "AI_DISAGREES_WITH_KEY",
      severity: "kritis",
      title: "Jawaban AI berbeda dari kunci",
      message: `Kunci "${q.correct_answer_text || q.correct_answer}", tetapi AI menjawab ${distinct.join("; ")}. Verifikasi kuncinya.${note}`,
      ...(fix ? { suggestion: fix } : {}),
    });
    return out;
  }

  if (distinct.length >= 2 && uncovered.length >= 1) {
    const additions = [];
    for (const a of uncovered) pushUnique(additions, a);
    for (const v of solved.accepted_variants || []) if (!covered(v)) pushUnique(additions, v);
    const suggestedAnswers = additions.slice(0, 12);
    out.push({
      layer: "ai",
      rule: "AI_MULTIPLE_VALID_ANSWERS",
      severity: solved.is_open_ended || distinct.length >= 3 ? "tinggi" : "sedang",
      title: "AI menemukan jawaban sah lain yang tidak diterima kunci",
      message: `Jawaban sah lain: ${uncovered.join("; ")}.${note}`,
      suggestion: `Tambahkan ke kolom Jawaban benar (dipisah koma, kunci yang ada tetap dipertahankan): ${suggestedAnswers.join(", ")}.${fix ? ` ${fix}` : ""}`,
      suggestedAnswers,
    });
  }
  return out;
}

// ------------------------------------------------------- stored result -----

export function sortFindings(findings) {
  return [...findings].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
}

// Bentuk yang disimpan di dokumen soal (`question.audit`). Firestore menolak
// nilai `undefined`, jadi kunci opsional hanya ditulis kalau ada isinya. Metadata
// waktu/pengguna (checkedAt, checkedBy) ditambahkan oleh pemanggil.
export function buildAuditRecord(findings, { model = null } = {}) {
  const sorted = sortFindings(findings);
  return {
    status: sorted.length > 0 ? "flagged" : "clean",
    severity: sorted.length > 0 ? sorted[0].severity : null,
    findings: sorted.map((f) => ({
      layer: f.layer,
      rule: f.rule,
      severity: f.severity,
      title: f.title,
      message: f.message,
      ...(f.suggestion ? { suggestion: f.suggestion } : {}),
      ...(Array.isArray(f.suggestedAnswers) && f.suggestedAnswers.length ? { suggestedAnswers: f.suggestedAnswers } : {}),
    })),
    model,
  };
}

// Hasil audit hanya berlaku untuk isi soal yang diaudit. Dipakai saat soal
// disimpan dari form: kalau isinya berubah, hasil audit lama dibuang.
export function auditContentChanged(before, after) {
  const fingerprint = (q) =>
    JSON.stringify([
      q.type,
      String(q.question || "").trim(),
      (q.options || []).map((o) => [String(o.id), String(o.text || "").trim()]),
      String(q.correct_answer || "").trim(),
      String(q.correct_answer_text || "").trim(),
      q.imageUrl || null,
    ]);
  return fingerprint(before) !== fingerprint(after);
}
