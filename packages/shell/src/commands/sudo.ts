import { accounts } from "../users";
import type { Command } from "./types";

const USAGE = `usage: sudo -h | -K | -k | -V
usage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]
usage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]
            [-u user] [command [arg ...]]
usage: sudo [-ABbEHkNnPS] [-r role] [-t type] [-C num] [-D directory]
            [-g group] [-h host] [-p prompt] [-R directory] [-T timeout]
            [-u user] [VAR=value] [-i | -s] [command [arg ...]]
usage: sudo -e [-ABkNnS] [-r role] [-t type] [-C num] [-D directory]
            [-g group] [-h host] [-p prompt] [-R directory] [-T timeout]
            [-u user] file ...
`;

const sudo: Command = {
  name: "sudo",
  summary: "runs one command as root, or as another user with -u",
  wraps: true,
  spec: {
    flags: { i: "open a shell as root that starts in root's home, until exit", s: "open a shell as root in this folder, until exit" },
    values: { u: "the user to run as, instead of root" },
    long: { user: "u", login: "i", shell: "s" },
    permute: false,
    operand: { label: "command" },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const shellWanted = flags.has("i") || flags.has("s");
    if (!operands.length && !shellWanted) {
      ctx.err(USAGE);
      return 1;
    }
    const acc = accounts(sh.fs);
    const target = values.get("u") ?? "root";
    const user = acc.user(target);
    if (!user) {
      ctx.err(`sudo: unknown user ${target}\nsudo: error initializing audit plugin sudoers_audit\n`);
      return 1;
    }
    const me = sh.who();
    const sudoGroup = acc.groupEntry("sudo")?.gid;
    if (me.uid !== 0 && (sudoGroup === undefined || !me.gids.includes(sudoGroup))) {
      ctx.err(`${sh.user} is not in the sudoers file.\n`);
      return 1;
    }
    if (me.uid !== 0 && !sh.sudoNoted) {
      sh.sudoNoted = true;
      ctx.note(`sudo ran this as ${user.name} without asking for a password: /etc/sudoers.d/90-cloud-init-users lets ${sh.user} do that, as cloud images set up their first user.`);
    }
    if (!operands.length) {
      sh.enterShell(user.name, flags.has("i"));
      ctx.note(`You're ${user.name} until you type exit${user.uid === 0 ? ": every command can now change anything on the machine" : ""}.`);
      return 0;
    }
    return sh.runAs(user.name, operands, ctx);
  },
};

const su: Command = {
  name: "su",
  summary: "switches to another user, root unless you name one, in a new shell",
  spec: { flags: { l: "a login shell: start in the user's home" }, long: { login: "l" }, operand: { label: "user", note: (w) => (w === "-" ? "a login shell: start in the user's home" : `the user ${w}`) } },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    const login = flags.has("l") || operands.includes("-");
    const target = operands.find((o) => o !== "-") ?? "root";
    const user = accounts(sh.fs).user(target);
    if (!user) {
      ctx.err(`su: user ${target} does not exist or the user entry does not contain all the required fields\n`);
      return 1;
    }
    if (sh.who().uid !== 0) {
      ctx.err("Password: \nsu: Authentication failure\n");
      ctx.note(
        user.uid === 0
          ? "su asks for root's password, and root has none on Ubuntu, so su fails. sudo -i opens a root shell instead."
          : `su asks for ${user.name}'s password, which this practice shell doesn't know. As root, su asks for none: sudo su ${user.name}.`,
      );
      return 1;
    }
    if (user.line.endsWith("/nologin")) {
      ctx.err("This account is currently not available.\n");
      return 1;
    }
    sh.enterShell(user.name, login);
    return 0;
  },
};

export const SUDO: Command[] = [sudo, su];
