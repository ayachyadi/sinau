# Laporan Audit: Soal dengan Jawaban Benar Lebih dari Satu / Soal Ambigu

| | |
| --- | --- |
| **Objek audit** | `data/questions.json` — *Midterm Summative Assessment Test*, MIS Unggulan Al-Fadel, Kelas 1, TA 2026/2027 (v1.0) |
| **Cakupan** | 8 mata pelajaran, **120 soal** (76 Pilihan Ganda, 16 Benar/Salah, 28 Isian) — seluruhnya ditinjau |
| **Tanggal audit** | 1 Oktober 2026 |
| **Pelaksana** | Claude (peninjauan manual penuh atas 120 soal + alat otomatis `scripts/auditQuestionBank.js`) |
| **Status** | Menunggu validasi guru mata pelajaran (lihat bagian 8) |

---

## 1. Ringkasan eksekutif

Dari 120 soal, **23 soal (19%) bertemuan**, tersebar sebagai berikut:

| Keparahan | Jumlah | Arti |
| --- | :---: | --- |
| **Kritis** | 1 | Kunci jawaban keliru; siswa yang menjawab benar dinilai salah |
| **Tinggi** | 8 | Beberapa jawaban berbeda sama-sama benar (atau jawaban yang sangat wajar ditolak), tetapi hanya satu yang diterima |
| **Sedang** | 6 | Redaksi soal kurang tepat atau variasi jawaban yang wajar ditolak |
| **Rendah** | 8 | Ambigu secara teknis, kecil kemungkinan muncul di Kelas 1 |
| Tanpa temuan | 97 | |

Temuan utama:

1. **Soal pilihan ganda dan benar/salah pada dasarnya sehat.** Dari 92 soal PG+BS, hanya 3 bertemuan (01-03, 02-06, 03-06); seluruh 16 soal Benar/Salah bersih. Tidak ada kunci yang hilang dari pilihan, tidak ada pilihan kembar, dan semua hitungan sudah diperiksa ulang.
2. **Risiko terbesar ada di soal isian terbuka.** 20 dari 28 soal isian bertemuan. Delapan di antaranya bersifat terbuka (meminta contoh, cara, atau menyebutkan sesuatu yang punya beberapa nama/bentuk sah), tetapi hanya satu jawaban yang diterima. Jawaban benar lain, termasuk jawaban yang justru dipakai sebagai kunci di soal PG lain, akan dinilai salah.
3. **Satu kunci jelas keliru (01-03):** kunci "semua benar", padahal hanya *batu* yang berawalan "ba-".
4. **Penyebab sistemik, bukan kelalaian per soal:** aplikasi sudah mendukung beberapa jawaban yang diterima (dipisah koma, mis. `telepon, ponsel, hp`; lihat README), tetapi data seed hanya memakai satu jawaban per soal isian.
5. **Dampaknya lebih besar sejak ada mode Asesmen.** Nilai asesmen bersifat resmi, jadi soal isian yang menolak jawaban benar langsung memengaruhi nilai. Lapis kedua penilaian (AI) hanya jalan saat online dan tidak menjamin menerima jawaban alternatif (belum diuji dalam audit ini).

**Rekomendasi prioritas:** perbaiki 1 temuan Kritis dan 8 temuan Tinggi sebelum mata pelajaran terkait dipakai untuk Asesmen (bagian 6).

---

## 2. Metodologi

**Definisi.** Soal dianggap *multiple-correct/ambigu* bila salah satu terpenuhi: (a) lebih dari satu pilihan benar pada PG/BS; (b) kunci tidak sesuai kenyataan; (c) kalimat soal kurang tepat sehingga jawaban lain dapat dibenarkan; (d) soal isian menerima banyak jawaban sah tetapi kunci hanya memuat satu.

**Tahap audit.**

1. **Tinjauan manual seluruh soal.** Tiap soal dikerjakan sendiri, tiap pilihan diperiksa kebenarannya, hitungan aritmetika dihitung ulang, dan fakta diperiksa terhadap pengetahuan umum kurikulum Kelas 1.
2. **Uji terhadap penilai aplikasi.** Untuk soal isian, jawaban-jawaban sah yang menurut auditor wajar diberikan siswa dijalankan lewat fungsi penilai asli aplikasi (`isAnswerCorrect`, `src/lib/scoring.js`). Hasilnya jadi bukti di Lampiran A. Ini bukan pendapat, tetapi hasil eksekusi kode.
3. **Alat otomatis yang bisa diulang** (`scripts/auditQuestionBank.js`): 15 aturan statis + (opsional) lapis AI *blind solve*. Alat otomatis menangkap **16 dari 23** soal bertemuan, ditambah satu penanda yang setelah diuji ternyata tidak perlu dilaporkan (05-15, lihat 3.5). **7 soal hanya tertangkap tinjauan manual** (01-11, 03-14, 04-13, 04-15, 06-14, 06-15, 08-14), karena butuh pengetahuan makna atau fakta; ini batas aturan statis dan alasan lapis AI disediakan. Satu positif palsu awal (04-08, "eyess" sebagai salah-ketik pengecoh) sudah diperbaiki di aturannya.

**Skala keparahan.**

| Level | Kriteria |
| --- | --- |
| Kritis | Kunci salah / bertentangan dengan fakta |
| Tinggi | ≥ 2 jawaban berbeda sama-sama benar dan wajar diharapkan dari siswa, atau jawaban yang paling umum ditolak |
| Sedang | Redaksi kurang tepat, atau varian/sinonim/format dari jawaban yang sama ditolak |
| Rendah | Ambigu secara teknis atau varian langka |

---

## 3. Temuan

Kolom **Usulan jawaban** berisi nilai yang bisa langsung diisikan ke kolom "Jawaban benar" di form admin (dipisah koma; masing-masing tetap mendapat toleransi salah ketik).

### 3.1 Kritis

| ID | Soal & kunci saat ini | Masalah | Usulan |
| --- | --- | --- | --- |
| **01-03** (PG) | "Kata yang diawali suku kata 'ba-' adalah …" A. buku · B. batu · C. bola · **D. semua benar** (kunci D) | Hanya **batu** (ba-tu) yang diawali "ba-"; *buku* = bu-ku, *bola* = bo-la. Siswa yang menjawab B (benar) dinilai salah; siswa yang memilih D dinilai benar. Opsi "semua benar" juga membuat kunci bergantung pada tiga pilihan lain. | Ganti pilihan menjadi A. buku · B. batu · C. bola · D. sapu, **kunci B**. Hindari opsi "semua benar". |

### 3.2 Tinggi

| ID | Soal | Kunci saat ini | Jawaban sah yang ditolak (uji nyata) | Usulan jawaban / perbaikan |
| --- | --- | --- | --- | --- |
| **01-12** | Sebutkan satu contoh kata yang dimulai suku kata "ma-". | `mata` | mama, makan, masak, mawar (semua ditolak) | Ubah ke PG: "Kata yang diawali 'ma-' adalah …" A. mata · B. sapu · C. kuda · D. rumah (kunci A). Isian terbuka tidak cocok untuk soal ini. |
| **01-14** | Sebutkan satu contoh sikap sopan saat berkenalan. | `tersenyum` | menyebut nama, bersalaman, berjabat tangan, mengucapkan salam (ditolak). **Konflik internal:** soal 01-06 menetapkan "menyebut nama dengan sopan" sebagai sikap yang benar. | `tersenyum, menyebut nama, bersalaman, berjabat tangan, mengucapkan salam, menyapa` |
| **01-15** | Apa yang harus dilakukan agar mata tetap sehat saat membaca? | `membaca dengan cahaya cukup` | membaca di tempat terang, cahaya cukup, tidak terlalu dekat (ditolak). Kunci 4 kata nyaris mustahil ditulis persis. Isinya juga tumpang tindih dengan 03-07. | `membaca dengan cahaya cukup, membaca di tempat terang, cahaya cukup, tempat terang, tidak terlalu dekat`, atau ubah ke PG / ganti materi agar tidak kembar dengan 03-07. |
| **03-13** | Sebutkan satu cara merawat gigi. | `menggosok gigi` | menyikat gigi, sikat gigi, ke dokter gigi, berkumur (ditolak) | `menggosok gigi, gosok gigi, menyikat gigi, sikat gigi, ke dokter gigi, berkumur` |
| **06-13** | Sebutkan salah satu Rukun Islam. | `salat` | syahadat, zakat, puasa, haji, sholat (ditolak; hanya `shalat` lolos karena toleransi 1 huruf). Lima jawaban sah, satu diterima. | `salat, shalat, sholat, syahadat, zakat, puasa, haji`, atau ubah jadi soal tertutup: "Rukun Islam yang kelima adalah …" (`haji`). |
| **07-13** | Sebutkan alat komunikasi yang dapat digunakan untuk menelepon. | `telepon` | ponsel, HP, handphone, telepon genggam, smartphone (semua ditolak). "HP" adalah jawaban paling lazim anak. Kunci juga nyaris sama dengan kata di soal ("menelepon"). | `telepon, ponsel, hp, handphone, telepon genggam, telepon seluler, smartphone` |
| **08-13** | Sebutkan warna bendera Indonesia. | `merah putih` | **"merah dan putih"** (ditolak; ini persis rumusan opsi A soal 08-03), "putih merah" (ditolak) | `merah putih, merah dan putih, putih merah, merah & putih` |
| **08-15** | Sebutkan satu contoh sikap menjaga persatuan. | `rukun` | menjaga kerukunan, gotong royong, saling menghormati, tidak bertengkar (semua ditolak). **Konflik internal:** soal 08-06 menjadikan "menjaga kerukunan" sebagai kunci. | `rukun, menjaga kerukunan, gotong royong, saling menghormati, tidak bertengkar, bermain bersama, tolong menolong` |

### 3.3 Sedang

| ID | Soal | Masalah | Usulan |
| --- | --- | --- | --- |
| **01-11** | Lengkapi: Ibu berkata, '___ makan sebelum bermain.' (`ayo`) | "Mari" sama benarnya dengan "ayo"; ditolak. | `ayo, mari` |
| **02-06** (PG) | "Bilangan yang **lebih** besar adalah …" (7, 5, 3, 2) | "Lebih besar" dari apa? Tanpa pembanding, 5, 3, dan 2 pun bisa lebih besar dari sesuatu. Kunci 7 hanya benar jika dimaknai "paling besar". | Ganti redaksi: "Bilangan yang **paling** besar adalah …" |
| **03-06** (PG) | "Contoh bau yang menyenangkan **bagi sebagian orang** adalah …" (bunga / sampah busuk / **asap** / selokan) | Frasa "bagi sebagian orang" membuat jawaban subjektif; aroma asap (sate, api unggun) bisa dianggap menyenangkan. | "Benda yang berbau harum adalah …" dan ganti pengecoh "asap" dengan "bangkai". |
| **04-15** | What do you say when you meet your teacher in the morning? (`good morning`) | "Good morning, Miss", "Good morning teacher", "Good morning, Mr. Ali" ditolak (hasil uji). Jawaban "Hello" juga bisa diperdebatkan. | `good morning, good morning teacher, good morning miss, good morning sir` dan tegaskan di soal: "(2 words)". |
| **06-14** | Siapa ibu Nabi Muhammad saw.? (`Aminah`) | "Siti Aminah" dan "Aminah binti Wahab" ditolak. | `aminah, siti aminah, aminah binti wahab` |
| **06-15** | Siapa kakek Nabi Muhammad saw.? (`Abdul Muthalib`) | Nabi punya **dua** kakek: Abdul Muthalib (dari ayah) dan Wahab bin Abdi Manaf (dari ibu). Kunci hanya benar dengan tafsir tersirat. Ejaan *Muttalib/Mutalib* sudah lolos berkat toleransi. | "Siapa kakek Nabi Muhammad saw. **dari pihak ayah**?" |

### 3.4 Rendah

| ID | Masalah | Usulan |
| --- | --- | --- |
| 02-13, 02-14, 02-15, 07-15 | Kunci angka (`19`, `14`, `9`, `20`); jawaban huruf ("sembilan belas") ditolak. | `19, sembilan belas` · `14, empat belas` · `9, sembilan` · `20, dua puluh` |
| 03-14 | `telinga`; sinonim lazim "kuping" ditolak. | `telinga, kuping` |
| 04-13 | "Four equal sides" juga berlaku untuk *rhombus* (belah ketupat); kunci `square` hanya benar di tingkat Kelas 1. | Tambahkan "and four square corners" di soal. |
| 05-13 | Kunci `ا`; varian alif `أ` ditolak. | `ا, أ` |
| 08-14 | `Soekarno`; "Sukarno" dan "Ir. Soekarno" lolos, "Bung Karno" ditolak. | `soekarno, sukarno, bung karno` |

### 3.5 Diperiksa dan dinyatakan aman

- **05-15** (`syukran`): jawaban `shukran`, `syukron`, `sukran` ternyata diterima lewat toleransi salah ketik. Penanda otomatis `ENUMERATION_SINGLE_KEY` pada soal ini tidak dilaporkan sebagai temuan karena hasil uji menunjukkan variannya diterima.
- Soal aritmetika (02-04, 02-05, 02-09, 02-10, 02-11, 02-12, 07-04, 07-05, 07-15) dihitung ulang: semua kunci benar.
- Soal fakta (mis. 06-07 Adam, 06-09 Iblis, 06-10 Tahun Gajah, 08-04 sila ke-2, 08-09 banteng = sila ke-4, 08-12 lima simbol perisai) sesuai pengetahuan umum.

**Catatan kualitas di luar lingkup ambiguitas** (tidak dihitung sebagai temuan): 03-10 sirkular (lidah terkena makanan pedas terasa "pedas"); 06-03 jawaban "Ramadan" sudah ada di kalimat soal; 05-11 pernyataan yang hampir pasti benar sehingga tidak membedakan kemampuan siswa.

---

## 4. Analisis penyebab

1. **Format isian dipakai untuk pertanyaan terbuka.** "Sebutkan satu contoh/cara/salah satu…" secara definisi punya banyak jawaban benar; soal semacam ini cocok sebagai PG atau butuh daftar jawaban yang lengkap.
2. **Fitur jawaban alternatif belum dimanfaatkan.** Penilai sudah memisahkan jawaban dengan koma dan menerapkan toleransi salah ketik per jawaban, tetapi seed hanya mengisi satu jawaban.
3. **Penilai isian berbasis pencocokan hampir-persis.** Toleransi salah ketik terbatas (0 huruf untuk kata ≤ 4 huruf, 1 untuk ≤ 7, 2 untuk lebih panjang) dan spasi/tanda baca diabaikan. Itu bagus untuk salah ketik, tetapi tidak menolong untuk sinonim, urutan kata, atau tambahan seperti "dan" dan "Siti".
4. **Tidak ada gerbang QA sebelum publish untuk ambiguitas.** Checklist QA manual sudah ada, tetapi pemeriksaan "hanya satu jawaban benar" belum otomatis di tingkat bank soal.
5. **Antarsoal tidak dicek konsistensinya.** Konflik 01-06 ↔ 01-14 dan 08-06 ↔ 08-15 tidak terdeteksi karena tiap soal ditinjau sendiri-sendiri.

---

## 5. Keterbatasan audit

- **Hanya file seed yang diaudit.** Bank soal di Firestore bisa berbeda (soal ditambah/diedit lewat admin, hasil AI-generate, impor JSON). Jalankan alatnya terhadap Firestore (bagian 7).
- **Lapis AI belum dijalankan.** Tidak ada kunci Gemini di lingkungan audit. Pemanggilan Gemini sungguhan tidak bisa diuji; yang teruji adalah pembangunan klien, bentuk prompt (tidak membocorkan kunci), pemetaan jawaban AI ke temuan, dan penanganan galat dengan solver tiruan. Tinjauan semantik atas 120 soal di atas dilakukan manual oleh satu peninjau.
- **Bukan pengganti validasi guru.** Kebenaran faktual (terutama PAI dan Bahasa Arab) dan kesesuaian dengan kurikulum perlu dikonfirmasi guru mata pelajaran.
- **Penilaian "jawaban sah" bersifat pertimbangan.** Daftar jawaban yang diuji di Lampiran A adalah yang menurut auditor wajar; guru mungkin menolak sebagian (mis. "Hello" di 04-15).
- **Lapis kedua penilaian aplikasi (AI) tidak diuji.** Kode `verifyAnswers` hanya dibaca. Perbaikan data tetap perlu dilakukan walaupun lapis itu kadang menyelamatkan jawaban.

---

## 6. Rekomendasi

| Prioritas | Tindakan |
| --- | --- |
| **Segera** | Perbaiki 01-03. Isi daftar jawaban alternatif untuk 8 soal Tinggi (atau ubah 01-12 dan 01-15 menjadi PG). Jangan pakai mata pelajaran terkait untuk Asesmen sebelum itu. |
| **Sebelum Asesmen resmi** | Terapkan perbaikan Sedang; validasi guru atas seluruh daftar usulan di bagian 3. |
| **Pedoman penulisan soal** | Isian hanya untuk jawaban yang benar-benar tunggal; pertanyaan "sebutkan satu…" jadi PG atau wajib punya daftar alternatif. Hindari opsi "semua benar/tidak ada yang benar". Gunakan "paling …" untuk perbandingan. |
| **Proses** | Jadikan `auditQuestionBank.js` gerbang sebelum publish (exit code 1 bila ada temuan Kritis) dan jalankan ulang tiap ada impor besar. |
| **Lanjutan** | Setelah perbaikan, jalankan lapis `--ai` terhadap Firestore untuk menangkap kasus semantik yang tak terjangkau aturan statis. |

---

## 7. Cara mengulang audit

**Di aplikasi:** buka halaman admin mata pelajaran dan klik **🔍 Audit Ambiguitas Soal (AI)** (lihat README). Fitur itu memakai aturan dan prompt yang sama dengan skrip di bawah, dan menyimpan hasil di tiap soal.

**Lewat baris perintah:**

```bash
# Aturan statis pada file seed (tanpa jaringan)
node scripts/auditQuestionBank.js --out=audit

# Terhadap bank soal di Firestore (butuh service-account.json di root proyek)
node scripts/auditQuestionBank.js --grade=1 --live-only --out=audit

# + AI "blind solve": Gemini mengerjakan soal tanpa melihat kunci (butuh GEMINI_API_KEY; 1 panggilan per soal)
GEMINI_API_KEY=... node scripts/auditQuestionBank.js --grade=1 --ai --out=audit
```

Opsi: `--only=subject-03`, `--limit=20`, `--live-only` (hanya soal Aktif). Keluaran: ringkasan di terminal plus `audit/audit-report.json` dan `.md`. **Exit code 1** bila ada temuan Kritis.

Aturan statis: kunci tidak ada di pilihan, teks kunci ≠ teks pilihan, pilihan kembar, pilihan "semua benar/tidak ada yang benar", pilihan yang memuat pilihan lain, PG < 3 pilihan, BS ≠ 2 pilihan, perbandingan tanpa pembanding, kualifikasi subjektif, isian terbuka dengan satu kunci, "sebutkan…" dengan satu kunci, kunci frasa panjang, kunci angka tanpa bentuk kata, kunci non-Latin, dan kalimat soal kembar.

**Cara membaca hasil otomatis:** skrip adalah saringan. Contoh: untuk 01-03 skrip menandai "pilihan majemuk" (Tinggi) karena tidak bisa tahu kuncinya keliru; keparahan **Kritis** pada laporan ini berasal dari pemeriksaan manual. Lapis `--ai` akan menandai soal seperti itu sebagai "jawaban AI berbeda dari kunci" (Kritis).

---

## 8. Persetujuan

| Mata pelajaran | Guru pemeriksa | Keputusan (setuju / revisi) | Tanggal | Tanda tangan |
| --- | --- | --- | --- | --- |
| Bahasa Indonesia | | | | |
| Matematika | | | | |
| IPA | | | | |
| Bahasa Inggris | | | | |
| Bahasa Arab | | | | |
| Pendidikan Agama Islam | | | | |
| Informatika | | | | |
| Pendidikan Pancasila | | | | |

---

## Lampiran A — Bukti uji penilai aplikasi

Jawaban dijalankan lewat `isAnswerCorrect()` (`src/lib/scoring.js`), lapis pertama penilaian (tanpa AI). **✔ diterima · ✘ ditolak.**

| ID | Kunci | Hasil |
| --- | --- | --- |
| 01-11 | ayo | ✘ Mari |
| 01-12 | mata | ✘ mama ✘ makan ✘ masak ✘ mawar |
| 01-14 | tersenyum | ✘ menyebut nama ✘ bersalaman ✘ berjabat tangan ✘ mengucapkan salam |
| 01-15 | membaca dengan cahaya cukup | ✘ membaca di tempat terang ✘ cahaya cukup ✘ tidak terlalu dekat |
| 02-13 / 02-14 / 02-15 | 19 / 14 / 9 | ✘ sembilan belas / empat belas / sembilan |
| 03-13 | menggosok gigi | ✘ menyikat gigi ✘ sikat gigi ✘ ke dokter gigi ✘ berkumur |
| 03-14 | telinga | ✘ kuping |
| 04-13 | square | ✘ rhombus |
| 04-15 | good morning | ✘ Good morning, Miss ✘ Good morning teacher ✘ Good morning, Mr. Ali ✘ Hello |
| 05-13 | ا | ✘ أ |
| 05-15 | syukran | ✔ shukran ✔ syukron ✔ sukran |
| 06-13 | salat | ✔ shalat ✘ sholat ✘ syahadat ✘ zakat ✘ puasa ✘ haji |
| 06-14 | Aminah | ✘ Siti Aminah ✘ Aminah binti Wahab |
| 06-15 | Abdul Muthalib | ✔ Abdul Muttalib ✔ Abdul Mutalib ✘ Wahab |
| 07-13 | telepon | ✘ ponsel ✘ HP ✘ handphone ✘ telepon genggam ✘ smartphone |
| 07-15 | 20 | ✘ dua puluh |
| 08-13 | merah putih | ✔ merah, putih ✘ merah dan putih ✘ putih merah ✘ merah |
| 08-14 | Soekarno | ✔ Sukarno ✔ Ir. Soekarno ✘ Bung Karno |
| 08-15 | rukun | ✘ menjaga kerukunan ✘ gotong royong ✘ saling menghormati ✘ tidak bertengkar |

Catatan: "merah" saja (08-13) adalah jawaban sebagian dan memang seharusnya tidak diterima; dicantumkan untuk kelengkapan.

## Lampiran B — Soal yang ditinjau dan tidak bertemuan (97)

- **Bahasa Indonesia** (10 soal): 01-01, 01-02, 01-04, 01-05, 01-06, 01-07, 01-08, 01-09, 01-10, 01-13
- **Matematika** (11 soal): 02-01, 02-02, 02-03, 02-04, 02-05, 02-07, 02-08, 02-09, 02-10, 02-11, 02-12
- **IPA / Science** (12 soal): 03-01, 03-02, 03-03, 03-04, 03-05, 03-07, 03-08, 03-09, 03-10, 03-11, 03-12, 03-15
- **Bahasa Inggris** (13 soal): 04-01, 04-02, 04-03, 04-04, 04-05, 04-06, 04-07, 04-08, 04-09, 04-10, 04-11, 04-12, 04-14
- **Bahasa Arab** (14 soal): 05-01, 05-02, 05-03, 05-04, 05-05, 05-06, 05-07, 05-08, 05-09, 05-10, 05-11, 05-12, 05-14, 05-15
- **Pendidikan Agama Islam** (12 soal): 06-01, 06-02, 06-03, 06-04, 06-05, 06-06, 06-07, 06-08, 06-09, 06-10, 06-11, 06-12
- **Informatika** (13 soal): 07-01, 07-02, 07-03, 07-04, 07-05, 07-06, 07-07, 07-08, 07-09, 07-10, 07-11, 07-12, 07-14
- **Pendidikan Pancasila** (12 soal): 08-01, 08-02, 08-03, 08-04, 08-05, 08-06, 08-07, 08-08, 08-09, 08-10, 08-11, 08-12
