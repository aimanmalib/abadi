# 0001. Gifts from the Native lane: a bank send and a booking call in one transaction

- Status: accepted
- Date: 2026-12-02

## Context

QoreX signs Native transactions (`signAndBroadcast`), and the idea was to donate with one `MsgCrossVMCall` into a
payable `endow`, carrying the QOR in the message's `funds` field. Measured on qorechain-diana at 14:58 UTC: the chain
refuses it with `the evm lane cannot transfer funds; send them separately: invalid cross-VM message` (tx
`30EF5E9FBFEB3F3BF4B826D6D53C547D9E535F77918C6F5FD8FDD7AB0B2D21EC`). A plain bank `MsgSend` of 0.1 QOR to the
contract's address does arrive: its EVM balance went from 0 to 100000000000000000 wei (tx
`0D5D69F2461A4BC01B9944AF958B10827E73A6B2ABA86705D1F28C206A7EDFD1`).

## Decision

- AbadiFund tracks `principal` and `income` explicitly. `pending()` = balance − principal − income is QOR that
  arrived and is not booked yet.
- `endowPending(note)` books all pending QOR as principal, `givePending(note)` as income, credited to the caller.
- A gift from QoreX (and from the demo server) is ONE hybrid-signed transaction with two messages: `MsgSend` to the
  contract's `qor1…` address, then `MsgCrossVMCall` into `endowPending` or `givePending`. If the call fails, the send is
  rolled back with it. Measured: seed of 6 QOR principal + 1 QOR income, `pending` 0 afterwards.
- `endow` / `give` stay payable for EVM-lane callers; plain EVM transfers count as income.

## Consequences

- A bank send that is NOT followed by a booking call in the same transaction can be booked by whoever calls first.
  The worst they can do is choose principal or income for someone else's gift; no call can move pending QOR out, and
  pending QOR is never spendable. The page always sends both messages together.
- Releases draw on booked income only, so the invariants are: balance ≥ principal + income, principal never falls.

## How to undo

If a later chain version accepts `funds` on EVM-lane calls, the page can call `endow` / `give` with `funds` directly;
the contract already supports it. The pending functions can then stay unused.
