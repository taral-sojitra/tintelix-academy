import type { Subject } from "@tintelix/schema";

/** A Linux lesson's stub; builds-on names other Linux lessons by slug, a Computer Networks lesson after "net:", an APIs lesson after "api:". */
const l = (slug: string, topic: string, title: string, summary: string, buildsOn: string[] = []) => ({
  id: `linux-${slug}`,
  slug,
  topic,
  title,
  summary,
  buildsOn: buildsOn.map((b) => (b.startsWith("net:") ? `net-${b.slice(4)}` : b.startsWith("api:") ? `api-${b.slice(4)}` : `linux-${b}`)),
});

/** The 20 Linux lessons in six modules (HLD's "Linux: 20 lessons in 6 modules"); the unbuilt ones show as coming soon. */
export const linux: Subject = {
  id: "linux",
  title: "Linux",
  blurb: "Files, permissions, processes and pipes, in a practice shell that runs in your browser.",
  phase: 2,
  modules: [
    {
      title: "Getting around",
      lessons: [
        l("file-system", "File system hierarchy", "One tree, starting at /", "One tree from /: /home for users, /etc for settings, /var for logs, /usr for programs, /tmp for scratch; a path is a walk down it."),
        l("ls-cd-pwd", "ls, cd, pwd", "Where am I, and what's in here?", "cd moves you through the tree and pwd prints the walk from /; ls -la lists the details and the hidden files.", ["file-system"]),
        l("mkdir-touch", "mkdir, touch", "Make folders and empty files", "New folders and empty files appear in the tree; mkdir -p builds a whole missing path at once; touch on a file that exists only updates its time.", ["ls-cd-pwd"]),
        l("cp-mv-rm", "cp, mv, rm", "Copy, move, delete: there's no undo", "cp makes a second copy, mv renames or moves the same file, rm deletes it with no recycle bin; -r for folders.", ["mkdir-touch"]),
        l("reading-files", "cat, less, head, tail", "Read a whole file, or just its end", "cat pours out a whole file, less pages through it, head and tail show its first and last lines, and tail -f follows the shop's log as lines arrive.", ["ls-cd-pwd"]),
      ],
    },
    {
      title: "Permissions and users",
      lessons: [
        l("users-groups", "Users and groups", "Who you are, and the groups you're in", "Each user has an id and belongs to groups; root can do anything; sudo borrows root's power for one command."),
        l("chmod", "Permissions (chmod)", "Nine switches on every file", "Read, write and run for owner, group and others as nine switches; chmod 755 sets them in one go, shown as bits adding up to 7, 5, 5.", ["users-groups"]),
        l("chown", "Ownership (chown)", "Hand a file to someone else", "A file handed to another user and group: who can open it changes with the new owner.", ["users-groups", "chmod"]),
      ],
    },
    {
      title: "Finding and combining",
      lessons: [
        l("grep", "grep", "Find the lines that match", "Lines of the shop's access log stream past and the matches light up; -i ignores case, -r searches folders, -v shows the lines that don't match.", ["reading-files"]),
        l("find", "find", "Search the tree by name, size or age", "A search walks the tree, keeping files by name, size or age, then runs a command on each match with -exec.", ["ls-cd-pwd"]),
        l("pipes", "Pipes and redirection", "Join small commands into one", "Commands joined by |, each one's output flowing into the next; > writes a file, >> adds to it, 2> catches the errors.", ["grep"]),
      ],
    },
    {
      title: "Processes",
      lessons: [
        l("processes", "Processes (ps, top)", "Every running program has a number", "Each running program is a process with an id, a parent and a share of CPU and memory; top sorts them by CPU."),
        l("signals", "kill and signals", "Ask a program to stop, or make it", "SIGTERM asks a process to tidy up and exit; SIGKILL stops it at once with no tidying; Ctrl+C sends SIGINT.", ["processes"]),
        l("systemd", "systemd and services", "Keep the shop running after a reboot", "The shop API as a service: it starts at boot, restarts after a crash and writes to the journal; systemctl starts, stops and checks it.", ["signals"]),
        l("cron", "cron jobs", "Run the backup at 2:00 every night", "A schedule's five fields (minute, hour, day of month, month, day of week); the shop's backup fires every night at 2:00 as the clock passes.", ["processes"]),
      ],
    },
    {
      title: "Shell environment",
      lessons: [
        l("environment", "Environment variables", "Settings every program inherits", "Each process carries settings such as PATH and HOME; export passes them to child processes, and PATH decides which program a command runs.", ["processes"]),
        l("bash-scripting", "Bash scripting", "Save your commands and run them again", "A script with variables, an if, a loop and exit codes runs line by line; set -e stops it at the first failure.", ["pipes", "environment"]),
        l("packages", "Package managers", "Install a tool and everything it needs", "apt fetches a package and every dependency it needs from a repository, installs them and tracks their versions for updates.", ["users-groups"]),
      ],
    },
    {
      title: "Remote and network",
      lessons: [
        l("ssh", "SSH", "Log in with a key, not a password", "A key pair: the public key sits on the server, the private key stays on your laptop, and logging in proves you hold it over an encrypted channel.", ["users-groups", "net:tls"]),
        l("network-tools", "curl, ping, netstat", "Is the server up, and listening?", "ping measures the round trip to a host, curl sends an HTTP request to the shop API and shows the reply, and ss lists open ports and connections.", ["net:ports-sockets", "net:latency", "api:request-and-response"]),
      ],
    },
  ],
};
