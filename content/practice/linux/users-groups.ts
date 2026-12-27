import type { Question } from "@tintelix/schema";

export const usersGroupsQuestions: Question[] = [
  {
    id: "ug-nologin",
    lesson: "linux-users-groups",
    step: "passwd-line",
    level: 1,
    type: "choice",
    prompt: "www-data's line in /etc/passwd ends in /usr/sbin/nologin. What does that mean?",
    options: ["No one may log in as it", "It has no home folder", "Its password is left blank"],
    answer: 0,
    why: "The last field is the login shell, and nologin turns away anyone who tries. Its home is /var/www, and the x means the password is kept elsewhere.",
  },
  {
    id: "ug-sudo-redirect",
    lesson: "linux-users-groups",
    step: "sudo-redirect",
    level: 2,
    type: "choice",
    prompt: 'sudo echo "127.0.0.1 shop.local" >> /etc/hosts fails with Permission denied. Why?',
    options: ["Your shell, still dev, opens the file first", "sudo needed a password, and none was given", "echo can print to the screen but not to files"],
    answer: 0,
    why: "The >> belongs to your own shell, which opens /etc/hosts before sudo even starts. Only the command after sudo runs as root, and this server's sudo asks no password.",
  },
  {
    id: "ug-check-as-api",
    lesson: "linux-users-groups",
    step: "as-www",
    level: 2,
    type: "tradeoff",
    prompt: "The shop's API runs as www-data. How do you check whether the API may read a file?",
    options: [
      { text: "Run sudo -u www-data cat on it", why: "It runs as the API's own user, so it gets exactly the API's access, and no root." },
      { text: "Run sudo cat on it, which reads as root", why: "Root may read anything, so it works whatever the API may do: it answers a different question." },
      { text: "Run cat on it yourself, as dev", why: "dev is in groups www-data isn't, like adm, so dev's answer can differ from the API's." },
    ],
    answer: 0,
  },
];
