# Abadi plan

Category: **Quantum Pass**. The organiser's requirement: "Use create-qorechain-dapp, connect QoreX, deploy on testnet and
complete one hybrid-signed transaction."

## The problem

A school, mosque or charity that runs an endowment (waqf) promises donors two things: the gift itself is never spent,
and only a modest benefit is paid out, for the stated purpose. Donors cannot see either promise being kept. Trustees
can be pressured, and the keys that guard money meant to last "forever" must outlast ECDSA.

## Parts

| Part | What it does | Where |
| --- | --- | --- |
| web/ | Started as `create-qorechain-dapp` (first commit, unchanged). Becomes an installable PWA in English and Malay: fund page, ledger, donate with QoreX, trustee desk, "Try to empty the fund" | `web/` |
| AbadiFund (EVM) | No owner, no upgrade. `endow` adds to a principal that can never leave. `give` adds spendable income. `release` pays out only with 2 of 3 distinct trustees' ML-DSA-87 signatures (QoreSign message-signing-v1, checked with `pqcKeyStatus` + `pqcVerify`), at most a fixed rate of the principal per epoch, never below the principal | `contracts/src/AbadiFund.sol` |
| Demo server | Lets a judge play donor and trustees with no wallet: demo trustee keys sign, the relay submits from a scoped EVM window | `src/server/` |
| Scripts | Accounts, key registration, deploy, evidence | `scripts/` |

## Rubric map

| Criterion | How Abadi answers it |
| --- | --- |
| Works as described (25) | Live site with no wallet: donate, release with 2 of 3, try to empty the fund (refusals from the contract). A real donation from the QoreX 0.4.6 extension, recorded |
| QoreChain tech (25) | create-qorechain-dapp, QoreX (connect, `signAndBroadcast` of `MsgCrossVMCall`, `signArbitrary`), `pqcVerify` + `pqcKeyStatus` in Solidity, scoped EVM window, hybrid ML-DSA-87 transactions, key registration with proof of possession |
| PQ correctness (20) | Every release needs two ML-DSA-87 signatures over a QoreSign v1 message bound to chain id, contract, nonce, recipient, amount and purpose; replay, forged, duplicate-trustee, keyless and over-rate refusals tested |
| Originality (15) | Endowments and donations: no project on the gallery's 367 titles on 2 December covers them |
| Clarity (15) | README with a judge checklist, EN + BM site, decision notes, threat model, limits stated plainly |

## The QP requirement, step by step

1. `create-qorechain-dapp`: commit `624b4a3` is its unmodified output in `web/`.
2. Connect QoreX: the site's Connect button (RainbowKit + `@qorechain/qorex-rainbowkit`).
3. Deploy on testnet: AbadiFund on qorechain-diana (address in `config/chain.json`).
4. One hybrid-signed transaction: a donation sent from the QoreX extension (`MsgCrossVMCall`, ML-DSA-87 + secp256k1), hash in `evidence/`.

## Limits known up front

- The demo trustees' keys live on the demo server so judges can play them. A real fund's trustees sign in their own QoreX.
- The chain has no yield: the demo's "income" comes from `give` gifts. A real fund would add investment returns the same way.
- "Endowment (waqf)" names the pattern that inspired the contract. Abadi gives no religious ruling and makes no compliance claim.
