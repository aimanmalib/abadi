# Threat model

What Abadi protects: the principal of an endowment, which must never be spent, and the rule that income leaves only
for a stated purpose with two trustees' agreement, at a bounded rate.

| Who | What they can try | What stops them |
| --- | --- | --- |
| One trustee, alone or with a stolen key | Release income to themselves | `release` needs two DIFFERENT trustees' ML-DSA-87 signatures (`DuplicateSigner`, `NotTrustee`) |
| Two (or three) trustees who agree, or two stolen keys | Empty the fund | `release` refuses any amount above the booked income (`PrincipalLocked`) and above the epoch's cap of `rateBps` of the principal (`OverRate`). The principal has no way out: no owner, no admin, no upgrade, no `selfdestruct` |
| Anyone who sees a signed release | Pay it again, or change the recipient, amount or purpose | The QoreSign message binds the EVM chain id, the contract, the nonce, the recipient, the amount and the purpose hash; the nonce moves on every release (`BadSignature`) |
| A future quantum computer that breaks secp256k1 | Forge a trustee's ECDSA signature | Trustee approval is an ML-DSA-87 signature checked by `pqcVerify` against the key in the chain's key registry, which must have a proof of possession (`pqcKeyStatus`). Every transaction from the demo accounts and QoreX is also hybrid-signed |
| A trustee whose key was registered without proof of possession | Use someone else's public key | `KeyNotProven` |
| A wallet tricked into signing raw bytes | Reuse a signature from another protocol | The signed bytes start with the QoreSign domain `qorechain-msg-v1|qorechain-diana|` and the payload with `Abadi:release:v1`; the contract refuses unprefixed signatures (test `test_unprefixedSignatureRefused`) |
| Someone who sends QOR to the fund without booking it | Book another donor's bank transfer as principal or income | Possible (decision 0001), but they cannot move pending QOR out, and it is never spendable until booked. The site sends the transfer and the booking in one transaction |
| A recipient contract that reverts | Block a release | The whole release reverts (`TransferFailed`); nothing is paid and the nonce does not move |
| A visitor of the demo | Drain the demo accounts' test QOR | Per-visitor and per-day write limits (`config/limits.json`), a pause below a balance floor, releases capped at 0.01 QOR by the server and by the contract's rate |

Out of scope, and said in the README's Limits: the demo trustees' keys live on the demo server so judges can play
them; trustee rotation needs a new deployment; the chain gives no yield, so income comes from gifts.
