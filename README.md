<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Abadi"></p>

<h1 align="center">Abadi</h1>

<p align="center"><a href="https://github.com/aimanmalib/abadi/actions/workflows/ci.yml"><img src="https://github.com/aimanmalib/abadi/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <a href="LICENSE"><img src="https://img.shields.io/github/license/aimanmalib/abadi" alt="Licence: Apache-2.0"></a> <img src="https://img.shields.io/badge/QoreChain-Diana%20testnet-2a7a97" alt="QoreChain Diana testnet"></p>

<p align="center"><b>An endowment that lasts forever needs keys that outlast Q-Day.</b> · <i>Tabung wakaf yang kekal selama-lamanya perlukan kunci yang tahan melepasi Q-Day.</i><br>
<a href="https://abadi.sasateguh.com"><b>live app</b></a> · <a href="#judges-in-2-minutes">judges in 2 minutes</a> · <a href="#proof-on-testnet">proof on testnet</a> · <a href="#quantum-pass-requirements">Quantum Pass requirements</a> · <a href="#run-it">run it</a> · <a href="#limits">limits</a> · <a href="AI_USAGE.md">AI usage</a> · <a href="README.ms.md">Bahasa Melayu</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

<p align="center">▶︎ <a href="https://abadi.sasateguh.com/video/abadi.mp4"><b>demo video, 85 s</b></a> · <a href="https://abadi.sasateguh.com"><b>live app, no wallet</b></a> · <a href="#judges-in-2-minutes"><b>judges in 2 minutes</b></a></p>

<p align="center"><img src="docs/images/screenshot-desktop.png" width="640" alt="The Abadi fund page: the fund drawn as layers, a locked principal at the bottom and income above it, with this hour's release allowance marked"> <img src="docs/images/screenshot-mobile-ms.png" width="180" alt="The same page in Malay on an iPhone"></p>

A school, a mosque or a charity that runs an endowment (waqf) makes donors two promises: the gift itself is never
spent, and only a modest benefit is paid out, for a stated purpose. Donors usually cannot see either promise being
kept. Trustees can be pressured. And the keys that guard money meant to last for generations have to outlast today's elliptic-curve signatures.

Abadi puts those promises in a contract on QoreChain's testnet and gives donors and trustees an installable app:

- **The principal never leaves.** `AbadiFund` has no owner, no admin key and no upgrade. Every release must leave at
  least the principal behind, even when all three trustees agree.
- **Income leaves only with two of three trustees.** Each trustee signs the exact recipient, amount, purpose and
  release number with an **ML-DSA-87** key. The contract reads each trustee's key from the chain's key registry
  (`pqcKeyStatus`: registered, ML-DSA-87, proof of possession) and checks the signature with the **`pqcVerify`**
  precompile.
- **Signatures are QoreSign messages,** the format QoreX's `signArbitrary` produces, so a trustee can sign in QoreX.
  A signature works once: the release number moves after every payout.
- **At most a fixed rate leaves per period,** however many trustees sign (demo: 1% of the principal per hour, so you
  can watch it reset; a real fund would set, say, 4% a year in [`config/fund.json`](config/fund.json)).
- **Donors give from QoreX** in one hybrid-signed transaction and see every gift and release in a ledger read from the
  contract's own records.

Built for **Build Before Q-Day: The QoreChain Developer Fest**, Quantum Pass. I built it during the fest: the first
commit is [`624b4a3`](https://github.com/aimanmalib/abadi/commit/624b4a3) on 2 December 2026 (UTC), the unmodified
output of `create-qorechain-dapp`. The submitted version is **1.0.1**, git tag
[`v1.0.1`](https://github.com/aimanmalib/abadi/releases/tag/v1.0.1) ([CHANGELOG](CHANGELOG.md)).

"Endowment (waqf)" names the practice that inspired the contract design. Abadi gives no religious ruling and makes no
claim of compliance with any school or authority.

## Judges in 2 minutes

1. Open <https://abadi.sasateguh.com> and press **Try to empty it (6 attacks)** on the first screen: six releases
   that should not pay, each refused by the real contract on the testnet (`eth_call`, nothing is sent), with the
   contract's own error. (The **Try to empty it** page adds a seventh test: a stolen classical key.)
2. Press **Release with 2 trustees** on the same screen: two ML-DSA-87 signatures, checked on chain, pay 0.001 QOR to
   the school, and the income figure above drops. **Give 0.01 QOR (no wallet)** raises it again.

The longer walk-through follows. The [demo video](https://abadi.sasateguh.com/video/abadi.mp4) (85 seconds) shows the
same path on the live site and the real QoreX runs. Its narration is an AI clone of my own voice (ElevenLabs).

## Check it in 3 minutes

No wallet is needed. The demo server holds the keys of a demo donor and of trustees 1 and 2, and a relay pays gas.
Every button sends a real testnet transaction or asks the real contract.

1. Open <https://abadi.sasateguh.com>. The fund page shows the principal (locked), the income, and what can still be
   released this hour.
2. **Try to empty it** → **Try all seven**. Each test builds a release that should not pay and asks the contract on the
   testnet with `eth_call`. You should see seven refusals: `BadSignature` (one bit changed), `DuplicateSigner`,
   `NotTrustee` (a stranger with a real registered ML-DSA-87 key), `OverRate`, `PrincipalLocked`, `BadSignature`
   again (a paid release replayed) and `BadSignatureLength`: an attacker who stole trustee 2's classical secp256k1 key
   signs with it (a 65-byte signature), and its classical-only transfer of trustee 2's own QOR is refused by the chain too
   ("hybrid PQC signature required"), with the balance shown before and after.
3. **Trustees** → **Sign as trustees 1 and 2 and release**. Two ML-DSA-87 signatures are made, the contract checks
   both on chain, and 0.001 QOR goes to the school's account. The page shows each signature's size (4,627 bytes) and
   a link to the transaction.
4. **Give** → **Give 0.01 QOR as the demo donor**, then open **Ledger**: the gift is there with its transaction.
5. With the QoreX extension on testnet, **Give with QoreX** sends the gift from your own wallet (see
   [Give with your own QoreX](#give-with-your-own-qorex)).
6. Read the contract: [`contracts/src/AbadiFund.sol`](contracts/src/AbadiFund.sol) (about 320 lines).

Explorer links open through the site's `/go/tx/<hash>` route, which adds `?network=testnet` (without it the explorer
looks on mainnet).

## Proof on testnet

Network: QoreChain `qorechain-diana` (EVM chain id 9800). Details and screenshots: [`evidence/`](evidence/).

| What | Address or transaction |
| --- | --- |
| AbadiFund | [`0xb7cde6ff51faa72841495ee10c16e5f730b0b7fd`](https://explore.qore.network/address/0xb7cde6ff51faa72841495ee10c16e5f730b0b7fd?network=testnet), block 11153022, deploy tx `0xde04635e8b57bbd6fcfaf32ea2e313fa42db5dedb085cdcd4f91ae4892f80220` |
| **Gift from the real QoreX 0.4.6 extension** (MsgSend + MsgCrossVMCall, hybrid-signed, ML-DSA-87 verified) | [`EEFE746DE3B4C913178641F8BBE79DC863EC6BFC8266D18000DC1A85000A753D`](https://explore.qore.network/tx/EEFE746DE3B4C913178641F8BBE79DC863EC6BFC8266D18000DC1A85000A753D?network=testnet) |
| **Release co-signed in QoreX** (`signArbitrary`, trustee 3) and by trustee 1 | [`130BB86E397E4DE3FA0937E19F888FEE7D5A7333CF0151D675B6212FC0C9E241`](https://explore.qore.network/tx/130BB86E397E4DE3FA0937E19F888FEE7D5A7333CF0151D675B6212FC0C9E241?network=testnet) |
| Release signed by trustees 1 and 2 | [`B9FFC5A057DE775FEF7154E84F5BF9F8457264C5F662213EF82E9D7A0EC1467C`](https://explore.qore.network/tx/B9FFC5A057DE775FEF7154E84F5BF9F8457264C5F662213EF82E9D7A0EC1467C?network=testnet) |
| Founding gifts from the relay (principal, income) | `6CFB6FBC3B517FE393C62C0116705BAB4AFD6C0F2D6F658D701E7EEC955C9AEF`, `472759AAA3EB417F6C8BB1A2BF4A4C2A5875E4AFBC1CC368137D290D1B016125` |
| Trustee 1 | `qor1c3awjk6qfu2h53qhtjgv5lmsa6ynrcwzxcj3vj` (demo), ML-DSA-87 key registered with proof of possession `2C0FABF266C08B539C6A3C4EE52CFDD62E622BF7EB20827680C8D7D5A47A7C89` |
| Trustee 2 | `qor1tm6sf0y9spjhep62850nzlc4ff6j2aejldkfk6` (demo), key `D1A1404821D93AA6F40818559F1A12260A7401B5C2ED90E307CA7AC1E83B29F6` |
| Trustee 3 | `qor10ws822lk0lqvnp4w9uzauhsvdvaks3t33nr9wr`, a QoreX 0.4.6 test wallet; QoreX registered its key itself. The same test wallet also ran Mentari's real-QoreX test (my earlier fest entry), so its history includes calls that are not Abadi's: Abadi itself only calls from the Native lane into the EVM (`MsgCrossVMCall`), never EVM to Native |
| School (beneficiary) | `qor1f96k9eazu6fulqz2qy79j7tuc0554ylzhvzfpr` |
| Relay (pays gas) | `qor1644czq0sl07e6n8uw23acw3an7njv80cg772de`, key `FC7D4F155523CE4CCC4B4C3C640BD84C941AB3AD17DC193C465C249D2CF47CB0` |
| Demo donor | `qor19tdlhvem7cfrtx3xm2eslzqsvg0mjufd9ks46u`, key `381CB3B6D372325B65207790D20347BA9022F6A28A1E75ECF62777AE25548843` |

Every gift and release since is listed on the [Ledger](https://abadi.sasateguh.com/ledger) page, read from
`gift(i)` and `payout(i)` in the contract.

## Quantum Pass requirements

The category asks: "Use create-qorechain-dapp, connect QoreX, deploy on testnet and complete one hybrid-signed
transaction."

| Requirement | Where it is met |
| --- | --- |
| create-qorechain-dapp | Commit [`624b4a3`](https://github.com/aimanmalib/abadi/commit/624b4a3) is the unmodified output of `npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet`. `web/` grew from it and keeps its wagmi + RainbowKit + `@qorechain/qorex-rainbowkit` setup ([`web/src/wagmi.ts`](web/src/wagmi.ts)) |
| Connect QoreX | The **QoreX** button in the header (RainbowKit with the QoreX wallet), plus QoreX's Native provider for gifts and `signArbitrary` ([`web/src/qorex.ts`](web/src/qorex.ts)). Screenshot of the real popup: [`evidence/qorex/2-qorex-connect-popup.png`](evidence/qorex/2-qorex-connect-popup.png) |
| Deploy on testnet | AbadiFund on qorechain-diana (table above), [`scripts/deploy.ts`](scripts/deploy.ts) |
| One hybrid-signed transaction | The QoreX gift `EEFE746D…753D`: `PQCHybridSignature` extension, algorithm 1 (ML-DSA-87), event `pqc_hybrid_verify status=verified` ([`evidence/qorex-real.json`](evidence/qorex-real.json)). Every demo transaction is hybrid-signed too |

## How it works

```
donor (QoreX or demo)            trustees (2 of 3)                         AbadiFund (EVM, no owner)
  one Native transaction:          each signs, with ML-DSA-87:               endowPending / givePending
   1. MsgSend QOR to the fund        "qorechain-msg-v1|qorechain-diana|"     ─ books QOR as principal or income
   2. MsgCrossVMCall                 + "0x" + keccak256(                    release(to, amount, purpose, 2 signers, 2 sigs)
      endowPending or givePending      "Abadi:release:v1", chain id,        ─ both trustees, different
                                       fund, nonce, to, amount,             ─ amount ≤ income   (else PrincipalLocked)
                                       purpose hash)                        ─ amount ≤ rate left (else OverRate)
                                                                            ─ pqcKeyStatus + pqcVerify, twice
                                                                            ─ nonce + 1, pay, record payout(i)
```

- **Why a bank send plus a booking call:** the chain refuses `funds` on a cross-VM call into the EVM lane ("the evm
  lane cannot transfer funds; send them separately"), measured before the contract was written
  ([decision 0001](docs/decisions/0001-gifts-from-the-native-lane.md)). Both messages go in one transaction, so a
  failed booking rolls the transfer back.
- **Why storage records:** events from calls made on the Native lane are not served by `eth_getLogs` on diana, so the
  ledger reads `gift(i)` and `payout(i)`, and the server finds each record's transaction through the REST index of
  cross-VM calls.
- **The demo server** ([`src/server/`](src/server/)) signs as the demo donor and demo trustees 1 and 2, sends from
  the Native lane with the SDK's hybrid signer, and runs the attack checks with `eth_call`. It never decides anything
  for the contract: a release it builds is simulated first, and the contract's own refusal is what the page shows.
- **The app** ([`web/`](web/)) is a PWA in English and Malay with a manifest and a service worker (app shell only;
  the fund's numbers always come from the network). Texts live in [`web/src/locales/`](web/src/locales/); amounts,
  purposes and limits in [`config/`](config/).

## Give with your own QoreX

1. Install QoreX from the Chrome Web Store. Tap the version text at the bottom of the popup 7 times, then
   **Switch to testnet (diana)**.
2. Get test QOR from the faucet, then **send any amount from QoreX first** (for example to yourself): QoreX registers
   your ML-DSA-87 key with that send. A fresh account without a key cannot call a contract from a site.
3. On <https://abadi.sasateguh.com/give> choose principal or income and press **Give 0.01 QOR with QoreX**. Approve
   the popup ("requests a signature: MsgSend, MsgCrossVMCall").

On a phone, the **Open in the QoreX app** button opens the page inside the QoreX app's browser
(`link.qore.network/browse`). I have not tested the phone app on testnet.

## Install it, and a poster for the donation box

Abadi is an installable app (PWA): a manifest, icons and a service worker that keeps the app shell. Chrome's own
installability check reports no errors on the live site ([`evidence/pwa-installable.json`](evidence/pwa-installable.json));
the fund page shows **Install the app** where the browser offers it, and on an iPhone the Share → Add to Home Screen
hint. The service worker never caches the fund's numbers, and `sw.js` is served with `Cache-Control: no-store`.

<https://abadi.sasateguh.com/poster> prints an A4 poster in English and Malay for a donation box. Its QR code opens the
Give page inside the QoreX app on a phone (`https://link.qore.network/browse?url=https%3A%2F%2Fabadi.sasateguh.com%2Fgive`,
decoded from the printed PNG). [`docs/images/abadi-poster.pdf`](docs/images/abadi-poster.pdf) is a copy.

<p align="center"><img src="docs/images/abadi-poster.png" width="300" alt="The A4 poster: give to the school's endowment, a QR code, and three steps in English and Malay"></p>

## Run it

Needs Node 22, pnpm and Foundry.

```bash
git clone --recurse-submodules https://github.com/aimanmalib/abadi && cd abadi
pnpm install --frozen-lockfile && (cd web && npm ci)
(cd contracts && forge test)        # 31 unit and fuzz tests, 4 invariants
pnpm test                           # 12 tests: QoreSign vectors, real ML-DSA-87, gift messages, HTTP routes
pnpm accounts                       # creates state/accounts.json (mode 600) and prints public addresses
```

`scripts/register.ts`, `scripts/deploy.ts`, `scripts/seed.ts` and `scripts/release.ts` register the keys, deploy the
fund, make the founding gifts and make a release from the command line. `deploy/deploy.sh` builds the container from a
clean `git archive` of HEAD and keeps the previous image for `--rollback`.

## Tests

- **Foundry** ([`contracts/test/`](contracts/test/)): 29 unit tests (every refusal, both QoreSign vectors, key
  rotation, missing precompile, a recipient that refuses payment), 2 fuzz tests (512 runs each: any amount pays only
  within both limits; any wrong key is refused) and 4 invariants (64 runs × 32 calls of gifts, bank transfers,
  honest and forged releases, replays and time): the principal never leaves, each epoch stays within its cap, no
  forgery or replay ever pays, and the accounting adds up. The precompiles are mocked there; on the testnet the same
  checks run with real ML-DSA-87.
- **vitest** ([`test/`](test/)): the official QoreSign message-signing-v1 vectors, real ML-DSA-87 signatures over the
  release message (and refusals over changed terms), gift message encoding, rate limits, HTTP routes and caching.
- **CI** runs both, builds the app and server, and scans the history with gitleaks.

## Limits

- The demo trustees' keys live on the demo server, so anyone can play trustees 1 and 2. In a real fund each trustee
  signs in their own QoreX, as trustee 3 does here.
- The chain gives no yield, so the demo's income comes from gifts marked as income. A real fund would book investment
  returns the same way.
- Trustees are fixed at deployment. Replacing one needs a new deployment; rotating a trustee's own ML-DSA-87 key on
  chain works without one (the contract reads the key on every use).
- The rate cap is set from the principal at the epoch's first release, so an endowment made later in the same epoch
  raises the cap from the next epoch.
- QOR sent to the fund by bank transfer without the booking call can be booked by anyone first (they cannot move it out;
  see decision 0001).
- Explorer links on the site go through `/go/tx/`, which adds `?network=testnet`.

## Credits

- Started from `create-qorechain-dapp` 0.14.0 (template viem-wagmi), QoreChain, Apache-2.0.
- Packages: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qoresign` (root), `@qorechain/evm`,
  `@qorechain/qorex-rainbowkit`, `@qorechain/qorex-types` (web); viem, wagmi, RainbowKit, React, CosmJS, noble.
- QoreSign message-signing-v1 test vectors: `qorechain/qoresign`, Apache-2.0.
- Patterns from the workshop examples in `qorechain/build-before-qday` (Apache-2.0).
- My own earlier fest entries, Apache-2.0: Mentari (`Pqc.sol`), Sisir (QoreSign message format, QoreX paths) and
  Tirai (scripts, server and deploy). Each adapted file says so in its header. See [`NOTICE`](NOTICE).
- Fonts: Spectral and Public Sans (SIL Open Font License), through Fontsource.

## AI disclosure

I'm a solo builder in Malaysia. I built Abadi with AI coding agents, and [AI_USAGE.md](AI_USAGE.md) says how.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

## Work with Sasa Teguh

I built this project. I run [Sasa Teguh](https://sasateguh.com), a studio in Malaysia that builds websites found on Google and in AI answers, and sets up systems like this one for businesses.

[Book a call](https://sasateguh.com/book) · hello@sasateguh.com · [More from Sasa Teguh](https://github.com/sasateguh)
