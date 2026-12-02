// pnpm accounts: create the accounts file once, then print PUBLIC addresses only.
import { ensureAccountsFile, ROLES, account } from "./lib-accounts.js";

if (ensureAccountsFile()) console.log("created state/accounts.json (mode 600)");
for (const role of ROLES) {
  const a = await account(role);
  console.log(`${role.padEnd(9)} ${a.cosmos}  ${a.evm}`);
}
