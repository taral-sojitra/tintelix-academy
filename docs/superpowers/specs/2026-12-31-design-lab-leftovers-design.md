# Design Lab leftovers

Taral approved this on 31 December 2026 by replying "next" to the proposal. This short design clears the 15 minors deferred by Design Lab PR 3 (#192) and PR 4 (#193).

## Intent

Every open Design Lab item gets fixed before the next project, which is site search, so that nothing known stays wrong for learners.

## The fixes

**Share links and saves**
1. **Box positions count.** A link that matches your design except for where the boxes sit asks before replacing it. This is the implementer's call, approved with the proposal: your layout is part of your design.
2. **Traffic is compared by value,** so extras switched on in another order never cause the question.
3. **Links a chat app has changed still open.** That covers:
   - `%7E` in place of `~`;
   - trailing punctuation (`.,;:!?)]`);
   - a missing final `~` on a design with no links.

   The page treats `#v1%7E…` as a share code too.
4. **Shard counts in a link are clamped to 1–8,** like every other number.
5. **A restored partner comes back linked from the app servers**, on challenges and in free build, so the design runs.

**Saving (challenges and free build)**

6. **Nothing can be edited until the save has loaded:**
   - the editing area is `inert`;
   - edits are ignored before the save loads.

   This replaces PR 1's rule that an edit made while loading wins over the save.
7. **A page restored by the browser's Back button drops its leftover localStorage copy,** so an old copy can't win over newer saves later.
8. **A test proves that a pointer drag of a box writes the save once, on release.**

**What the Lab shows**

9. **With the breaker off,** checkout dots go to the database. Calls to the partner are their own dots, from the app servers to the partner. They follow the checkouts that were taken and add no load.
10. **Emails the workers can't keep up with** are drawn as amber dots that stop at the queue, not red "turned away" dots.
11. **With writes at 0** there are no emails, so the email line and the email goal are left out.
12. **"Workers fall behind" and the other goal details** use a thousands comma, as the boxes do.

**Tidying**

13. The leftover comment on `useDots` is removed.
14. The "Link copied" timer is stopped when the page is left.
15. The split `else`/`if` in a content test helper is fixed.

## Approaches

- **Partner calls:** separate dots for the calls (picked), or checkouts drawn going App → partner → database. The second needs a dot to jump back to the app servers. Rejected.
- **Edits before load:** blocked (picked), or merged with the save. PR 1 merged them, and merging still lost the design. Rejected.

## Constraints

- Challenge numbers are unchanged. Every model change is additive, and the existing tests pin the rest.
- The earlier Design Lab constraints still hold.
