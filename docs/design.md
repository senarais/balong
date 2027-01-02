# Balong — keputusan desain (dibuat 27 Des 2026, run 03:00 WIB)

Keputusan awal dari Claude, boleh direvisi Yang Mulia kapan saja. Run berikutnya wajib ikut file ini.

## Ide besar
"Balong" = kolam ikan (Sunda). Produk ini memang satu kolam likuiditas bersama tempat banyak saham tokenized "berenang".
Jadi bahasa visualnya air kolam yang tenang: hijau lumut, riak air, dan satu aksen kuning koi yang dipakai hemat.
Kesan yang dikejar: tenang dan bisa dipercaya seperti aplikasi broker, bukan ramai seperti DEX kripto.
Beda jelas dari Stampudu (thread lain) dan dari referensi (xStocks gelap+tosca, Ondo hitam-putih, Uniswap pink).

## Referensi (inspirasi saja, tidak menyalin logo/teks/gambar)
- https://app.uniswap.org/swap — bentuk kartu swap: dua kotak Bayar/Terima bertumpuk, tombol tukar arah di tengah, satu tombol aksi lebar di bawah.
- https://xstocks.fi — cara menampilkan daftar saham tokenized (simbol + nama + issuer), kesan institusional.
- https://ondo.finance/ondo-stocks — hero yang bersih dengan satu kalimat besar, tabel perbandingan sederhana, banyak ruang kosong.
- 21st.dev "Swap Ticket" (lihat bagian komponen) — detail baris kurs + slippage di bawah kartu.

## Palet (light, satu tema; bagian hero pakai warna "dalam")
| Nama | Hex | Dipakai untuk |
|---|---|---|
| kabut (background) | #F3F6F2 | latar halaman |
| permukaan | #FFFFFF | kartu, input |
| garis | #D9E3DC | border, pemisah |
| tinta | #11302C | teks utama |
| tinta-lembut | #5B716B | teks sekunder |
| lumut (primary) | #1D6B57 | tombol utama, link, fokus (hover #155444) |
| riak (primary tint) | #D7EAE2 | latar chip, baris terpilih |
| koi (aksen) | #E9A23B | hanya untuk sorotan kecil: label "mode contoh", angka penting |
| dalam (hero) | #0E2B27 | latar hero; teks di atasnya #E8F1EC |
| naik | #1E8A5A | harga naik |
| turun | #C2453D | harga turun, error |

Kontras: lumut di atas putih ~6:1, tinta di atas kabut >12:1.

## Tipografi
- Satu keluarga: **Schibsted Grotesk** (self-host lewat @fontsource, jadi build tidak butuh Google Fonts).
- Bobot: 400 teks, 500 label/tombol, 600–700 judul. Angka selalu `tabular-nums`.
- Skala: 13 / 15 / 17 / 20 / 26 / 36 / 52 px. Judul hero 52 px (36 px di HP), line-height 1.05.
- Tidak pakai huruf kapital semua untuk label, tidak pakai font monospace untuk angka.

## Bentuk dan jarak
- Basis jarak 4 px; jarak antar section 96 px desktop / 64 px HP.
- Radius bertingkat: kartu besar 24 px, kotak input di dalam kartu 16 px, tombol 14 px, chip/pill penuh.
- Bayangan hanya untuk kartu swap (satu bayangan lembut hijau gelap 8% opacity), kartu lain cukup border garis.
- Lebar konten maks 1120 px; kartu swap 440 px.

## Komponen dasar
- Tombol utama: latar lumut, teks putih, tinggi 52 px di kartu swap, 40 px di tempat lain. Tombol kedua: border garis, latar putih.
- Input jumlah: angka 32 px, tanpa border sendiri (border ada di kotaknya), placeholder "0".
- Chip token: pill putih dengan ikon bulat inisial simbol + simbol + panah.
- Kartu: latar permukaan, border garis 1 px, radius 24.
- Label "mode contoh": pill koi muda (#FBEBD0) teks #7A4E0E.

## Section dan sumber komponen
Setiap section wajib ambil komponen dari situs komponen, diwarnai ulang ke palet di atas.

| Section | Komponen | Sumber | Lisensi | Cara pakai |
|---|---|---|---|---|
| Riak air di hero | Ripple | Magic UI https://magicui.design/docs/components/ripple | MIT | kode disalin dari repo resminya (github magicuidesign/magicui), warna jadi riak/lumut |
| Kolam: USDC di tengah, saham mengorbit | Orbiting Circles | Magic UI https://magicui.design/docs/components/orbiting-circles | MIT | kode disalin, isi diganti chip saham |
| Pita harga saham berjalan | Marquee | Magic UI https://magicui.design/docs/components/marquee | MIT | kode disalin |
| Item harga di pita | Ticker | Kibo UI https://www.kibo-ui.com/components/ticker | MIT | kode disalin, Avatar diganti ikon inisial sendiri |
| Kartu swap | Swap Ticket | 21st.dev https://21st.dev/@ssychui/components/swap-ticket | MIT | kode sumber butuh akun 21st (tidak login), jadi dibangun ulang mengikuti bentuknya |
| Garis cahaya di kartu swap saat menghitung | Border Beam | Magic UI https://magicui.design/docs/components/border-beam | MIT | kode disalin |
| Angka statistik pool | Number Ticker | Magic UI https://magicui.design/docs/components/number-ticker | MIT | kode disalin |
| Chip jaringan (Sepolia) di header | Chain Selector | GizmoLab UI https://ui.gizmolab.io/components/chain-selector | belum jelas (situs menulis "all rights reserved") | hanya ikut bentuknya, kode ditulis sendiri |
| Kartu saham per issuer ("Every issuer, side by side") | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | kode disalin, warna jadi lumut/koi/riak dan permukaan putih |
| Banner "mode contoh" | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | bentuknya diikuti (versi ringan) |
| Diagram "One pool, every stock" (USDC ke pool ke 6 token saham) | Animated Beam | Magic UI https://magicui.design/docs/components/animated-beam | MIT | kode disalin, warna garis lumut ke koi (fitur 2) |
| Cincin porsi USDC di kartu "Pool right now" | Animated Circular Progress Bar | Magic UI https://magicui.design/docs/components/animated-circular-progress-bar | MIT | kode disalin, angka di dalamnya disembunyikan dari pembaca layar (labelnya ada di pembungkus) (fitur 2) |
| Kartu "Pool right now" | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | dipakai ulang dari kartu issuer (fitur 2) |
| Status tiap token di "The official list" (Tradable, Being checked, Refused, Look-alike, dll.) | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | kode disalin, warna jadi riak/koi-muda/turun, titik berdenyut hanya kalau gerak tidak dimatikan (fitur 3) |
| Filter issuer (All issuers / Ondo / xStocks) | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | kode disalin dan diringkas, jadi tombol toggle dengan aria-pressed dan angka jumlah (fitur 3) |
| Tabel daftar resmi yang bisa diurutkan (layar lebar); di HP jadi kartu bertumpuk | Table | Kibo UI https://www.kibo-ui.com/components/table | MIT | hanya ikut bentuknya (header bisa diklik untuk urut, panah naik/turun), karena kodenya butuh TanStack Table dan Jotai (fitur 3) |
| Pilih issuer di kartu swap (pilih saham dulu, lalu issuer-nya, lengkap dengan isi pool tiap issuer) | Choicebox | Kibo UI https://www.kibo-ui.com/components/choicebox | MIT | hanya ikut bentuknya (kartu radio), ditulis dengan radio bawaan karena kodenya butuh Radix dan shadcn (fitur 4) |
| Kartu "Every issuer, side by side" kini dari data pool dan daftar resmi | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | dipakai ulang, ditambah bilah porsi tiap issuer (fitur 4) |
| Status tiap token issuer (Tradable, Look-alike, Paused) di kartu issuer | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | dipakai ulang dari fitur 3 (fitur 4) |
| Peringatan celah (issuer terkonfirmasi yang belum ada di pool, satu saham di dua feed) dan tanda semua beres | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | kode disalin dan diringkas: tanpa tombol tutup (jadi tanpa Radix/shadcn Button), dua nada warna koi-muda dan riak (fitur 4) |
| Bagian "Latest prices": satu kartu per saham, harga terakhir dari feed | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | dipakai ulang; isi kartu: label status, harga, grafik kecil, umur harga (fitur 5) |
| Angka harga yang berhitung ke nilai baru tiap ronde | Number Ticker | Magic UI https://magicui.design/docs/components/number-ticker | MIT | dipakai ulang, mulai dari harga pertama supaya tidak berhitung dari 0 (fitur 5) |
| Panah naik/turun persen perubahan di kartu harga dan pita | Ticker (bagian price change) | Kibo UI https://www.kibo-ui.com/components/ticker | MIT | dipakai ulang dari pita harga (fitur 5) |
| Label Fresh / Getting old / Too old / No price | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | dipakai ulang (fitur 5) |
| Peringatan harga terlalu tua, swap dijeda | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | dipakai ulang, nada koi-muda (fitur 5) |
| Grafik kecil harga dan bilah umur harga | (bukan dari situs komponen) | buatan sendiri | - | SVG/HTML polos dengan warna palet, karena situs-situs di atas tidak punya sparkline tanpa library grafik tambahan; dicatat terus terang (fitur 5) |
| Pita harga berjalan kini membaca harga feed dari pool | Marquee + Ticker | Magic UI / Kibo UI (link di atas) | MIT | dipakai ulang, angkanya sekarang dari feed, bukan angka tetap (fitur 5) |
| Bagian "Add liquidity, share the fees": tab Add / Withdraw | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | dipakai ulang sebagai tab (role tab, aria-selected) (fitur 6) |
| Pilih token yang ditambahkan (USDC atau token saham, lengkap dengan saldo) | Choicebox | Kibo UI https://www.kibo-ui.com/components/choicebox | MIT | hanya ikut bentuknya, radio bawaan seperti di kartu swap (fitur 6) |
| Tombol cepat 25% / 50% / 75% / All saat menarik | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | dipakai ulang (fitur 6) |
| Kartu "Your position" dengan nilai yang beranimasi | Magic Card + Number Ticker | Magic UI https://magicui.design/docs/components/magic-card , https://magicui.design/docs/components/number-ticker | MIT | dipakai ulang (fitur 6) |
| Riwayat "Your activity (this visit)" | Animated List | Magic UI https://magicui.design/docs/components/animated-list | MIT | kode disalin, jadi ul/li, yang terbaru di atas, semua langsung tampil kalau gerak dikurangi (fitur 6) |
| Garis cahaya di kartu likuiditas saat memproses | Border Beam | Magic UI https://magicui.design/docs/components/border-beam | MIT | dipakai ulang (fitur 6) |
| Tombol "Connect wallet" dan dialog pilih wallet (daftar wallet dengan ikon, animasi masuk, catatan keamanan di bawah) | Connect Wallet Modal | 21st.dev (Ravi Katiyar) https://21st.dev/community/components/ravikatiyar162/connect-wallet-modal | tidak jelas (kode perlu akun) | hanya ikut bentuknya, ditulis sendiri dengan motion/react; warna lumut/koi, di HP dialog muncul dari bawah (fitur 7) |
| Chip alamat wallet di header dengan menu (salin alamat, pindah jaringan, putuskan) | Chain Selector | GizmoLab UI https://ui.gizmolab.io/components/chain-selector | tidak jelas | hanya ikut bentuknya seperti chip jaringan di sebelahnya; titik warna dari alamat; jadi "Wrong network" warna koi kalau jaringan salah (fitur 7) |
| Garis cahaya di kartu swap dan likuiditas selama wallet memproses | Border Beam | Magic UI https://magicui.design/docs/components/border-beam | MIT | dipakai ulang, teks langkah wallet ("Allow the pool…", "Confirm…") tampil di bawah tombol (fitur 7) |
| Menu halaman Overview / Swap (di header layar lebar, melayang di bawah di HP) | Tubelight Navbar | 21st.dev (Ayushmaan Singh) https://21st.dev/@ayushmxxn/components/tubelight-navbar | MIT (kode lengkap perlu akun) | hanya ikut bentuknya: pil dengan lampu koi di atas tab aktif yang bergeser, ditulis sendiri dengan motion/react; gerak dimatikan kalau pengguna minta gerak dikurangi (fitur 8) |
| Kepala halaman swap: nama saham, harga besar, perubahan, label Fresh, peringatan harga tua | Number Ticker + Ticker + Status + Banner | Magic UI / Kibo UI (link di atas) | MIT | dipakai ulang (fitur 8) |
| Grafik harga per ronde dengan pilihan "Last 12 rounds" / "All rounds", titik bisa disentuh atau dibaca pakai panah keyboard | Area Chart - Interactive | shadcn/ui https://ui.shadcn.com/charts/area | MIT | hanya ikut bentuknya (area bergradasi, garis bantu putus-putus, pilihan rentang, tooltip), ditulis sebagai SVG polos tanpa Recharts; lebar diukur supaya tulisan tetap terbaca di HP (fitur 8) |
| Kartu "About TSLAx" (feed, ronde terakhir, umur harga, isi pool, alamat kontrak, issuer, status daftar resmi) | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | dipakai ulang (fitur 8) |
| Daftar "Every tradable token" dengan tombol Buy / Sell per baris, bisa diurut; di HP jadi kartu | Table | Kibo UI https://www.kibo-ui.com/components/table | MIT | hanya ikut bentuknya seperti tabel daftar resmi di fitur 3 (header bisa diklik, sel nama dengan ikon dan baris abu-abu) (fitur 8) |
| Kartu swap di sisi kanan, menempel saat digulir | Swap Ticket | 21st.dev (link di atas) | MIT | dipakai ulang, kini mengikuti token dan arah dari alamat halaman (`?token=…&side=buy` atau `side=sell`) (fitur 8) |
| Menu halaman kini punya tab History | Tubelight Navbar | 21st.dev (Ayushmaan Singh) https://21st.dev/@ayushmxxn/components/tubelight-navbar | MIT (kode lengkap perlu akun) | dipakai ulang, tab ketiga dengan ikon jam; jarak tab di HP dirapatkan supaya muat di 390 (fitur 9) |
| Halaman "Your history": empat kartu ringkasan (Swaps, Swapped, Fees paid, Pool moves) | Magic Card + Number Ticker | Magic UI https://magicui.design/docs/components/magic-card , https://magicui.design/docs/components/number-ticker | MIT | dipakai ulang (fitur 9) |
| Saringan All / Buys / Sells / Pool moves dengan jumlah di tiap pil | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | dipakai ulang sebagai tombol saring (aria-pressed) (fitur 9) |
| Daftar transaksi dikelompokkan per hari (Today, Yesterday, tanggal), kepala grup dengan titik warna dan jumlah item | List | Kibo UI https://www.kibo-ui.com/components/list | MIT | hanya ikut bentuknya (grup berkepala titik warna + kartu per baris); versi aslinya butuh dnd-kit untuk seret, di sini tidak perlu seret jadi ditulis polos; tiap baris bisa dibuka (details) (fitur 9) |
| Waktu transaksi di "waktu kamu" dan UTC berdampingan | Relative Time | Kibo UI https://www.kibo-ui.com/components/relative-time | MIT | hanya ikut bentuknya (label zona di kiri, tanggal dan jam di kanan), ditulis dengan Intl.DateTimeFormat (fitur 9) |
| Label Confirmed / This visit / Sample di tiap baris, dan sumber data (From the chain / Saved history / Sample wallet) | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | dipakai ulang (fitur 9) |
| Catatan mode contoh dan peringatan saat penyimpanan riwayat gagal | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | dipakai ulang, nada riak dan koi-muda (fitur 9) |

Komponen yang belum dipakai tapi direncanakan: Animated Beam (Magic UI, MIT) untuk alur USDC → kolam → saham di bagian "cara kerja".

## Catatan teknis
- 21st.dev, magicui.design, kibo-ui.com tidak bisa dibuka dari shell server ini; kode Magic UI dan Kibo diambil dari repo GitHub resminya.
- Cek tampilan di lebar desktop (1440) dan HP (390).
- Bahasa tampilan: Inggris (juri hackathon internasional). Label demo tetap "Mode contoh" sesuai aturan King, dengan keterangan Inggris di sebelahnya.
