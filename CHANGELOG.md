# Changelog

All dates are UTC.

## 1.0.1 — 2026-12-02

- Wording only, after a final judge-style review: the attack page's button says "Try all seven (6 + a stolen classical
  key)", the README explains the six first-screen attacks against the seventh, and the README says trustee 3's QoreX test
  wallet also ran Mentari's real-QoreX test (Abadi itself only calls Native to EVM).

## 1.0.0 — 2026-12-02

- AbadiFund: principal that never leaves, income released with 2 of 3 trustees' ML-DSA-87 signatures (QoreSign
  message-signing-v1, `pqcKeyStatus` + `pqcVerify`), a rate cap per epoch, gifts booked from the Native lane.
- Demo server: demo donor, demo trustees 1 and 2, six attack checks by `eth_call`, ledger from contract storage.
- PWA in English and Malay: fund, give (demo donor or QoreX), trustees (including trustee 3 in QoreX), try to empty
  it, ledger.
- Evidence of a gift and a trustee signature from the real QoreX 0.4.6 extension.
- First-screen actions (six attacks, a 2-of-3 release, a gift), a seventh test with a stolen classical key, an A4 poster
  whose QR code opens the Give page in the QoreX app, and a demo film (85 s).
