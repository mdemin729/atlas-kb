import { createUser, endSessionsOf, hashPassword, temporaryPassword, USERNAME } from "./auth.ts";
import { users } from "./db.ts";

// npm run admin -- list             the accounts
// npm run admin -- reset <name>     gives an account a temporary password and lets it sign in again
// npm run admin -- create <name>    makes a new administrator with a temporary password
//
// The way back into an installation nobody can sign in to. It needs no running server and no
// account, only the data directory: whoever can run it can already read and change everything.

const [command, name] = process.argv.slice(2);
const username = (name ?? "").trim().toLowerCase();

const show = (password: string) => {
  console.log(`  Temporary password: ${password}`);
  console.log("  It is shown once and must be changed at the first sign-in.");
};

try {
  if (command === "list") {
    for (const user of users.list()) console.log(`${user.username}\t${user.role}${user.disabledAt ? "\tdisabled" : ""}`);
    if (users.count() === 0) console.log("No accounts.");
  } else if (command === "reset") {
    const user = users.credentials(username)?.user;
    if (!user) throw new Error(`No account is named "${username}". List them with: npm run admin -- list`);
    const password = temporaryPassword();
    users.setPassword(user.id, await hashPassword(password), true);
    if (user.disabledAt) users.update(user.id, { disabled: false });
    endSessionsOf(user.id);
    console.log(`"${user.username}" (${user.role}) can sign in again.`);
    show(password);
  } else if (command === "create") {
    if (!USERNAME.test(username)) throw new Error("A username has 2 to 40 characters: letters, digits, dot, dash and underscore.");
    if (users.credentials(username)) throw new Error(`"${username}" exists already. Reset it with: npm run admin -- reset ${username}`);
    const password = temporaryPassword();
    await createUser({ username, role: "admin", password, mustChangePassword: true });
    console.log(`Created the administrator "${username}".`);
    show(password);
  } else {
    throw new Error("Usage: npm run admin -- list | reset <name> | create <name>");
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
