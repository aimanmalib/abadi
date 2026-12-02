<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Abadi"></p>

<h1 align="center">Abadi</h1>

<p align="center"><b>Tabung wakaf yang kekal selama-lamanya perlukan kunci yang tahan melepasi Q-Day.</b><br>
<a href="https://abadi.sasateguh.com/?lang=ms"><b>apl hidup</b></a> · <a href="https://abadi.sasateguh.com/video/abadi.mp4"><b>video demo, 85 s</b></a> · <a href="README.md">English</a><br>
Dibina di Malaysia oleh <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

Sekolah, masjid atau badan kebajikan yang mengurus wakaf membuat dua janji kepada penderma: pemberian asal tidak
dibelanjakan, dan hanya manfaat yang sederhana dibayar keluar untuk tujuan yang dinyatakan. Penderma jarang dapat
melihat janji itu ditepati. Pemegang amanah boleh ditekan. Dan kunci yang menjaga harta untuk beberapa generasi mesti
tahan lebih lama daripada tandatangan lengkung eliptik hari ini.

Abadi meletakkan janji itu dalam kontrak di testnet QoreChain:

- **Prinsipal tidak pernah keluar.** `AbadiFund` tiada pemilik, tiada kunci pentadbir, tiada naik taraf.
- **Pendapatan keluar hanya dengan dua daripada tiga pemegang amanah,** setiap seorang menandatangani penerima,
  jumlah, tujuan dan nombor pengeluaran dengan kunci **ML-DSA-87**. Kontrak membaca kunci dari daftar kunci rantaian
  (`pqcKeyStatus`) dan menyemak tandatangan dengan prakompil **`pqcVerify`**.
- **Tandatangan ialah mesej QoreSign,** format yang dihasilkan `signArbitrary` QoreX. Satu tandatangan sah sekali sahaja.
- **Paling banyak kadar tetap keluar setiap tempoh** (demo: 1% prinsipal setiap jam).
- **Penderma memberi dari QoreX** dalam satu transaksi bertandatangan hibrid.

"Wakaf" menamakan amalan yang mengilhamkan reka bentuk kontrak. Abadi tidak memberi sebarang hukum agama dan tidak
mendakwa patuh mana-mana fatwa.

## Cuba dalam 2 minit

1. Buka <https://abadi.sasateguh.com/try?lang=ms> dan tekan **Cuba keenam-enamnya**: enam pengeluaran yang sepatutnya
   tidak dibayar, setiap satu ditolak oleh kontrak sebenar di testnet.
2. Buka **Pemegang amanah** dan tekan **Tandatangan sebagai pemegang amanah 1 dan 2, dan keluarkan**: dua tandatangan
   ML-DSA-87 disemak di rantaian dan 0.001 QOR dibayar kepada sekolah.

Bukti transaksi, syarat Quantum Pass, cara menjalankan dan had: lihat [README.md](README.md) (Bahasa Inggeris).

## Pendedahan AI

Saya pembina solo di Malaysia. Saya membina Abadi dengan ejen pengekodan AI; [AI_USAGE.md](AI_USAGE.md) menerangkan caranya.

## Lesen

Apache-2.0. Lihat [LICENSE](LICENSE) dan [NOTICE](NOTICE).
