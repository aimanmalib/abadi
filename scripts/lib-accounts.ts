// Testnet accounts for Abadi. Adapted from Tirai (scripts/lib-accounts.ts, Apache-2.0, same author).
// The secret words live in state/accounts.json (mode 600, ignored by git) and are never printed.
// Every role is an SDK unified account: the same secp256k1 key on both lanes plus an ML-DSA-87 key.
import { closeSync, constants, existsSync, mkdirSync, openSync, readFileSync, statSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { deriveUnifiedAccount } from "@qorechain/sdk";

/** relay: deploys and pays gas; trustee1-3: the demo trustees; school: the demo beneficiary; donor: the demo donor. */
export const ROLES = ["relay", "trustee1", "trustee2", "trustee3", "school", "donor"] as const;
export type Role = (typeof ROLES)[number];
type AccountsFile = { version: 1; createdAt: string; mnemonics: Record<Role, string> };

export const ACCOUNTS_PATH = process.env.ABADI_ACCOUNTS ?? new URL("../state/accounts.json", import.meta.url).pathname;

export function ensureAccountsFile(path = ACCOUNTS_PATH): boolean {
  if (existsSync(path)) return false;
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const mnemonics = Object.fromEntries(ROLES.map((r) => [r, generateMnemonic(wordlist, 256)])) as Record<Role, string>;
  const fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600);
  try {
    writeSync(fd, JSON.stringify({ version: 1, createdAt: new Date().toISOString(), mnemonics }, null, 2) + "\n");
  } finally {
    closeSync(fd);
  }
  return true;
}

export function readAccounts(path = ACCOUNTS_PATH): AccountsFile {
  const mode = statSync(path).mode & 0o777;
  if (mode & 0o077) throw new Error(`${path} has mode ${mode.toString(8)}; run chmod 600 on it`);
  const f = JSON.parse(readFileSync(path, "utf8")) as AccountsFile;
  if (f.version !== 1) throw new Error("unknown accounts file");
  return f;
}

export async function account(role: Role, path = ACCOUNTS_PATH) {
  return deriveUnifiedAccount(readAccounts(path).mnemonics[role], 0);
}
