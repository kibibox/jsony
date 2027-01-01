import { execFileSync } from "node:child_process";

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}

const args = process.argv.slice(2);
const apply = args.length === 2 && args[0] === "--apply";
if (!apply && (args.length !== 1 || args[0] !== "--dry-run")) {
  throw new Error("Use --dry-run or --apply <full-main-commit>");
}

const branch = "refs/heads/main";
if (git("symbolic-ref", "HEAD") !== branch || git("status", "--porcelain", "-uno")) {
  throw new Error("Check out main and commit all tracked changes first.");
}
const head = git("rev-parse", branch);
if (apply && args[1] !== head) throw new Error("Expected commit differs from main.");
const remote = git("remote", "get-url", "--push", "--all", "origin");
if (remote.includes("\n")) throw new Error("Expected one push destination.");
function remoteHead(): string {
  return git("ls-remote", "--exit-code", remote, branch).split("\t")[0]!;
}
const previous = remoteHead();
git("merge-base", "--is-ancestor", previous, head);
console.log("Remote main", previous);
const tree = git("rev-parse", head + "^{tree}");
const count = git("rev-list", "--count", head);
console.log(`main has ${count} commits at ${head}, tree ${tree}`);
if (count === "1") {
  console.log("Already compacted.");
} else if (!apply) {
  console.log(`To replace local and remote main with one root commit, run npm run history:compact -- --apply ${head}`);
} else {
  const backup = "refs/backups/main/" + head;
  git("update-ref", backup, head);
  console.log("Local recovery ref", backup);
  const root = git("commit-tree", tree, "-m", "JSONY project snapshot");
  console.log("New root", root);
  git("push", "--no-follow-tags", "--force-with-lease=" + branch + ":" + previous, "origin", root + ":" + branch);
  if (remoteHead() !== root) throw new Error("Remote changed after push. Inspect main before continuing.");
  git("update-ref", "-m", "Compact main history", branch, root, head);
}
