# AI usage

I built Abadi with AI coding agents. This file says how: the workflow, what the agents generated, and what I did myself.

## Workflow

I work with Claude models through Claude Code. Abadi was built on 2 December 2026 (UTC) by one builder session, inside
a pipeline I set up for hackathons.

1. **Idea.** A separate read-only session acted as an independent judge: it read the fest rules and the Quantum Pass
   gallery (108 projects on 2 December), mapped what was already there, and proposed three ideas with expected scores.
   It found no project about donations or endowments among the 367 gallery titles and recommended Abadi.
2. **Coordinator.** A coordinator session wrote the brief: the category requirement, checkpoints with times in UTC,
   what may be cut at each checkpoint and what may not (create-qorechain-dapp, QoreX, deploy, hybrid transaction), and
   the rules (testnet only, no secrets in the repository, every public number from a test or a transaction, careful and
   respectful wording about waqf).
3. **Builder.** One Claude Code session (Claude Opus 5.5) ran as a self-paced loop. In each pass it checked the time
   against the checkpoints, built the next part, ran its tests, committed and pushed, deployed, and wrote progress to a
   report file for the coordinator.
4. **Checks the agent could not talk its way past.** Foundry unit, fuzz and invariant tests; vitest with the official
   QoreSign vectors and real ML-DSA-87; the contract itself on the testnet (every refusal on the site comes from it);
   the real QoreX 0.4.6 extension driven in a browser on the build host; screenshots in Chromium and in WebKit with an
   iPhone 13 profile; a gitleaks scan; a house style linter for public text; CI on GitHub.

## What the agents generated

- `contracts/`: AbadiFund, its tests and the invariant handler. `Pqc.sol` and the test mocks were copied from my earlier
  entries (Mentari, Tirai).
- `src/`: the shared release and gift message builders and the demo server.
- `web/`: everything after the first commit (the scaffolder's output): the app, its texts in English and Malay, the
  service worker and the icons.
- `scripts/`: accounts, key registration, deployment, founding gifts, releases.
- The README, this file, the threat model and the decision notes.

## What was measured, not assumed

- Before the contract was written, the agent tried to donate with `funds` on a cross-VM call; the chain refused it, so
  gifts became a bank send plus a booking call (decision 0001, with both transaction hashes).
- It found that `eth_getLogs` returns nothing for calls made from the Native lane and moved the ledger into contract
  storage.
- Driving the real QoreX extension found a bug the mock-free tests had missed (a request size limit below one
  ML-DSA-87 signature in hex); it was fixed and the run repeated.

## What I did

- I set the direction for my pipeline on 2 December: enter where I am eligible, aim for the top, and make each entry as
  strong as it can be without mistakes.
- I registered for the fest myself, with my GitHub, X and QoreX accounts.
- I set the standing rules the agents work under: testnet only, no keys in repositories or logs, no posts or messages
  in my name, bilingual sites, and text that passes my style linter.

## Where AI output was checked against something outside the model

- Every transaction hash in the README was read back from the chain's REST API (code 0, the expected events) before it
  was written down; `evidence/qorex-real.json` records what was checked for the QoreX runs.
- The contract checks every trustee signature with `pqcVerify` on chain; the site only reports what the contract said.
