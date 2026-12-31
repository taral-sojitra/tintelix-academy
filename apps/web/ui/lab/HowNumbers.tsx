"use client";

import { PARTS, RATE_LIMIT } from "@tintelix/content/lab";
import type { LabChallenge, LabPartKind, LabTraffic } from "@tintelix/schema";
import { capacityOf, num, unitOf, workMsOf } from "./wires";

/** "How the numbers work": the parts on offer, how p99 is worked out, and a paragraph for each goal or extra in play. */
export function HowNumbers({ kinds, traffic: t, goals }: { kinds: LabPartKind[]; traffic: LabTraffic; goals?: LabChallenge["goals"] }) {
  return (
    <details className="lab-how">
      <summary>How the numbers work</summary>
      <ul>
        {kinds.map((k: LabPartKind) => (
          <li key={k}>
            {PARTS[k].name}: about {num(capacityOf(k, t))} {unitOf(k, t)} a second per machine, working on {PARTS[k].workers} at once, {workMsOf(k, t)} ms each on average. {PARTS[k].source}
          </li>
        ))}
        {t.partner && (
          <li>
            {PARTS.partner.name}: {num(t.partner.slowMs)} ms an answer today, and it isn&apos;t yours, so it has no machines to add. {PARTS.partner.source}
          </li>
        )}
      </ul>
      <p>
        Each machine is a queue with workers, as in the Queueing lesson: requests arrive at random, and the busier a machine is, the longer they wait. p99 is worked out by sending 20,000 requests through your design, each part&apos;s time drawn from its queue, and taking the
        time 99 in 100 finish within. The same design always gives the same number. It&apos;s time inside your servers: the trip over the internet isn&apos;t counted.
      </p>
      <p>
        A database can be split into shards by key. Writes spread evenly across the shards&apos; primaries and reads across the shards; inside a shard, its read replicas share its reads. A database box shows its busiest shard.
      </p>
      {goals?.oneDown && (
        <p>
          Works with any one machine down: the Lab runs your design again once for each part on the path with one of its machines down, and each run must still serve every request with p99 under the limit. A dead app server behind a load balancer stops getting
          requests (Health checks lesson); without a balancer, nothing moves users off it. A cache machine takes its share of cached items with it, and those reads fall through to the database. A shard that loses its only machine leaves part of the data
          with nowhere to go.
        </p>
      )}
      {goals?.freshReads && <p>Every read is fresh: a cache and a read replica can both be a moment behind the primary, so any read through either fails this goal.</p>}
      {(t.job || t.partner) && (
        <p>
          Different work on one app server: a request that waits on something takes longer, and busy counts all of that time. For waiting, the Lab treats each machine as one queue whose work is the average of the mix, and draws each request&apos;s own time around
          its own average. That&apos;s an approximation, close enough to show the effect.
        </p>
      )}
      {t.job && (
        <p>
          Jobs: every order starts a {t.job.ms} ms {t.job.noun}. With App server → Message queue → Workers, the app server hands it to the queue (about 1 ms, counted in p99) and workers send it on their own time, which p99 doesn&apos;t count. Without a queue, the
          app server sends it before it answers. Workers that fall behind don&apos;t slow requests down, but the queue grows without end.
        </p>
      )}
      {t.flood && (
        <p>
          Rate limit: with its limit on, an API gateway lets each client send {RATE_LIMIT} requests a second and turns the rest away at once; turning one away still takes the gateway its usual work. The flooding client&apos;s requests add to every part&apos;s
          load they reach, but never count toward served or p99.
        </p>
      )}
      {t.partner && (
        <p>
          Circuit breaker: while the partner keeps failing, the breaker stops app servers calling it, so a checkout gets the fallback in the app server&apos;s usual {PARTS.app.workMs} ms instead of waiting {num(t.partner.slowMs)} ms. Without it, each checkout
          holds one of an app server&apos;s 8 workers for the whole wait.
        </p>
      )}

    </details>
  );
}
