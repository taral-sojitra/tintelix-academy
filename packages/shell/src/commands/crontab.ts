import { crontabErrors, SPOOL } from "../cron";
import { accounts } from "../users";
import type { Command } from "./types";

const ROOT = { uid: 0, gids: [0] };

/** crontab: each user's table of jobs, kept in /var/spool/cron/crontabs (setgid crontab, so users needn't own the folder). */
const crontab: Command = {
  name: "crontab",
  summary: "lists, installs or removes your table of cron jobs",
  spec: {
    flags: { l: "list your crontab", r: "remove your crontab", e: "edit it in an editor" },
    values: { u: "whose crontab (root only)" },
    operand: { label: "file", note: (w) => (w === "-" ? "read the new crontab from what's piped in" : "the file to install as your crontab") },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const acc = accounts(sh.fs);
    let user = sh.user;
    const asked = values.get("u");
    if (asked !== undefined) {
      if (sh.who().uid !== 0) {
        ctx.err("must be privileged to use -u\n");
        return 1;
      }
      if (acc.uid(asked) === undefined) {
        ctx.err(`crontab:  user \`${asked}' unknown\n`);
        return 1;
      }
      user = asked;
    }
    const path = `${SPOOL}/${user}`;
    const mine = sh.fs.read(path, ROOT);
    if (flags.has("l")) {
      if (!mine.ok) {
        ctx.err(`no crontab for ${user}\n`);
        return 1;
      }
      ctx.out(mine.content);
      return 0;
    }
    if (flags.has("r")) {
      if (!mine.ok) {
        ctx.err(`no crontab for ${user}\n`);
        return 1;
      }
      sh.fs.remove(path, ROOT, sh.now, { dir: false });
      return 0;
    }
    if (flags.has("e")) {
      ctx.note("crontab -e opens your crontab in an editor, and this practice shell has none. Install one from a line instead: echo '0 2 * * * /home/dev/shop/scripts/backup.sh' | crontab -");
      return 1;
    }
    const source = operands[0] ?? "-";
    let text: string;
    if (source === "-") {
      if (ctx.stdin === null) ctx.note("crontab - reads the new crontab from the keyboard, which this practice shell can't type into. Pipe it in: echo '…' | crontab -");
      text = ctx.stdin ?? "";
    } else {
      const r = sh.fs.read(sh.resolve(source), sh.who());
      if (!r.ok) {
        ctx.err(`${source}: ${r.error.code === "EACCES" ? "Permission denied" : "No such file or directory"}\n`);
        return 1;
      }
      text = r.content;
    }
    const errors = crontabErrors(text, source);
    if (errors.length) {
      ctx.err(`${errors[0]}\nerrors in crontab file, can't install.\n`);
      return 1;
    }
    sh.fs.write(path, text, ROOT, sh.now, { umask: 0o077 });
    const uid = acc.uid(user)!;
    const gid = acc.groupEntry("crontab")?.gid ?? 0;
    sh.fs.chown(path, ROOT, uid, gid);
    return 0;
  },
};

export const CRONTAB: Command[] = [crontab];
