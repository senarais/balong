# Cek keamanan smart contract Balong (28 Des 2026, run 21:00 WIB)

Yang dicek: `contracts/contracts/BalongPool.sol` (pool, share token BLP, swap, likuiditas) dan mock
`MockAggregator.sol`. Cara cek: baca kode baris per baris, lalu tiap temuan yang jelas dibuktikan
dulu dengan tes yang gagal, baru diperbaiki. Alat otomatis seperti Slither belum dijalankan.

## Diperbaiki di PR ini (ada tesnya di `contracts/test/Keamanan.ts`)

1. **Sedang: angka pool setengah jadi saat penarikan (read-only reentrancy).**
   `removeLiquidity` membakar share dulu, lalu mengurangi cadangan dan mengirim token satu per satu.
   Kalau salah satu token punya callback saat transfer (seperti ERC-777), kontrak lain yang membaca
   `poolValue()` dan `totalSupply()` di tengah-tengah itu melihat supply sudah turun tapi cadangan
   saham belum, jadi harga satu share kelihatan jauh lebih mahal. Protokol lain yang memakai harga
   BLP sebagai jaminan bisa ditipu. Sekarang semua cek slippage dan semua pengurangan cadangan
   dilakukan dulu, share dibakar, baru token dikirim. Tes memakai USDC tiruan yang memanggil probe
   saat transfer: sebelum perbaikan probe melihat nilai pool yang salah, sesudahnya sama persis
   dengan keadaan akhir.
2. **Rendah: token share pool sendiri bisa didaftarkan sebagai saham.** `listStock(pool, ...)`
   dulu diterima, padahal nilai BLP berasal dari pool itu sendiri (nilainya jadi berputar-putar).
   Sekarang ditolak dengan `InvalidToken`.
3. **Info: komentar di `addLiquidity` menyesatkan** ("nilai pool sebelum token masuk", padahal
   token ditarik duluan). Perilakunya sudah benar karena pool dinilai dari `reserveOf`, jadi cuma
   komentarnya yang dibetulkan.

## Sudah aman (dicek, tidak diubah)

- Semua fungsi yang mengubah isi pool pakai `nonReentrant`; transfer token lewat `SafeERC20`.
- Saldo pakai pembukuan sendiri (`reserveOf`), jadi token yang dikirim langsung ke pool tidak
  bisa menggeser harga share (sudah ada tesnya). Token yang memotong biaya transfer dihitung dari
  jumlah yang benar-benar masuk.
- Pembulatan selalu menguntungkan pool: biaya dibulatkan ke atas, hasil swap dan share ke bawah.
- Setoran pertama mengunci 1.000 share selamanya, jadi trik "pool hampir kosong" tidak jalan.
- Swap, setor dan tarik punya batas slippage (`minOut`, `minShares`, `minAmounts`) dan deadline.
- Harga feed dicek: harus positif, tidak dari masa depan, tidak lebih tua dari `maxPriceAge`
  (maks 7 hari). `poolSnapshot` tidak pernah revert walau feed rusak.
- Penarikan tetap bisa saat pool di-pause atau harga basi; owner pakai `Ownable2Step`.
- Mock feed cuma bisa diubah pemiliknya (deployer).

## Belum diperbaiki (butuh keputusan Yang Mulia atau memang sifat desainnya)

- **Owner sangat dipercaya.** Owner bisa mendaftarkan token apa saja dengan feed apa saja; feed
  palsu bisa dipakai menguras USDC pool. Untuk testnet ini deployer saja sudah cukup; untuk sungguhan
  perlu multisig atau timelock.
- **Main duluan sebelum harga feed diperbarui.** Pool berdagang tepat di harga feed. Siapa pun yang
  tahu harga asli sudah bergerak (atau melihat transaksi `setAnswer` yang menunggu) bisa swap duluan
  dan untung dari penyedia likuiditas. Biaya 0,3% cuma menutup gerakan kecil. Di testnet pengirim
  harga jalan tiap 6 jam, jadi celah ini nyata. Opsi nanti: update lebih sering, selisih harga
  beli/jual, atau jeda singkat.
- **Batas wajar harga Chainlink (min/max answer) tidak dicek.**
- **Token yang rebase atau stock split.** Karena pakai pembukuan sendiri, token tambahan dari split
  atau rebase nyangkut di pool (tidak ada fungsi skim). Feed dan token juga harus ikut split yang sama.
- **Feed rusak menahan setoran baru.** Kalau pool masih memegang saham yang feed-nya rusak, setoran
  baru berhenti (`PriceUnavailable`) sampai feed jalan lagi. Swap saham lain dan penarikan tetap jalan.
- **Kasus pinggir:** kalau semua penyedia keluar dan yang tersisa (bagian 1.000 share terkunci)
  bernilai 0 USDC, setoran baru gagal dengan `EmptyPool`.
- **Pengirim harga** (PR #13) mengirim ulang harga lama kalau sumber harga gagal, supaya swap tetap
  jalan. Artinya swap bisa jalan di harga lama; run-nya ditandai merah supaya ketahuan.
