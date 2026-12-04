# ADR 0143 — BACnet/IP read adapter on device profiles (`F1.3`)

## Status

**Accepted — 2026-12-03** (owner, in chat: "Accept ADR 0143 and ADR 0016
Amendment 11"; proposed the same day). All questions were ruled the same
day (owner, in chat, asked one at a time; see *Rulings*). Eleven of the
twelve original questions went as recommended; Q3 changed the draft (COV in
v1), which brought ADR 0016 Amendment 11 (a `hybrid` adapter mode, Q3a),
accepted with this record. The review of the drafted record raised two more
questions, R1 and R2, ruled the same day as recommended. Nothing is built
until a step-3 plan is approved. Lines marked *(drafter)* are drafter calls the plan may refine.

Backlog row `F1.3` (Track A, Wave 1, P0, 10–12, depends on `F1.1` ✅). The
row stays ⬜ until the plan is approved and the build starts. Code citations are to `main` at
`df7d9cda`.

**Built 2026-12-03 (#1510–#1523), defect fix #1524, local stack check
2026-12-04** — see *Build record*. The row is 🔵; it closes on the
real-device read (decision 18, Q12).

**Promotes out of AGENTS.md §6** the BACnet line of "Real protocol adapters
for BACnet, SNMP, OPC-UA, REST polling, DCS". SNMP, OPC-UA, REST polling and
DCS stay in §6. The `chore(agents):` edit is owed separately (§9.10, §10.1).

**Lifts the A4 park for `F1.3` only**, on the same product grounds as
[ADR 0141](./0141-modbus-tcp-adapter-and-device-profiles.md) lifted it for
`F1.2`: no client in the fleet speaks BACnet today, and the product needs the
adapter before a client asks. `F1.4`–`F1.6` and `F1.14` stay parked.

**Adds one npm dependency** under the recommended Q2: `@bacnet-js/client` in
`apps/ingest` (§9.4, see *Dependencies*). **Adds one migration** (Q5): it
widens the `bms.device_profiles` protocol check. **Adds no table, no column
and no database role.**

**Amends** ADR 0016 through its Amendment 11 (a `hybrid` adapter mode, Q3a),
proposed in the same pull request.

**Builds on** [ADR 0016](./0016-ingest-adapter-framework.md) (the frozen
adapter interface, poll mode, the registry) and its Amendment 10 (the
interval resolution, the reload reasons, the restart of a disconnected poll
adapter), [ADR 0141](./0141-modbus-tcp-adapter-and-device-profiles.md) and
its Amendments 1–2 (device profiles, the bind-time copy, the host
allow-list, onboarding binds a profile, one organization per endpoint) and
[ADR 0123](./0123-edge-store-and-forward.md) (the edge runtime).

## Context

### What exists

- **The protocol is declared, not wired.** `bacnet` is in `INGEST_PROTOCOLS`
  (`packages/shared/src/ingest-protocols.ts`) and has a catalog entry that
  says "Adapter F1.3 is not wired yet: config only", with
  `optionalFields: ["host", "port", "deviceInstance"]` and
  `draftConfigSchema: anyConfig` (`packages/shared/src/protocol-catalog.ts:116-125`).
  It is not in `INGEST_WIRED_PROTOCOLS`.
- **Every seam F1.2 built is protocol-neutral, except two.** The poll-interval
  resolution, the reload reasons, the restart of a disconnected poll adapter
  (ADR 0016 Amendment 10), the edge runtime and the edge export all take any
  poll adapter. The two exceptions:
  - `bms.device_profiles` refuses every protocol but Modbus:
    `CONSTRAINT device_profiles_protocol_check CHECK (protocol = 'modbus_tcp')`
    (`packages/db/drizzle/0164_device_profiles_and_poll_interval.sql:83`).
    Its point list lives in the `registers jsonb` column.
  - The bind route, the profile API and the editor validate the point list
    with the Modbus register schema only.
- **`onboarding.service.ts` is at 998 of 1,000 lines** (`F4.405`). ADR 0141
  Amendment 1 (f) made onboarding bind a Modbus profile; doing the same for
  BACnet edits that file, which the cap forbids until it is split.

### What BACnet is, and why it is not Modbus with other numbers

- **A point is an object property, not a register.** A device has an
  instance number (0–4,194,302) and holds objects such as
  `analog-input:3`; the value is that object's `present-value` property. The
  device also reports `status-flags` (in-alarm, fault, overridden,
  out-of-service) and, for analog objects, `units`.
- **Transport is UDP**, port 47808 by default. Devices announce themselves to
  a broadcast `Who-Is` with `I-Am`. **Routers do not forward broadcasts**, so
  discovery does not cross a subnet without a BBMD, and a host outside the
  site reaches a device only through a VPN, a port forward, or registration
  as a *foreign device* with the site's BBMD. A directed (unicast)
  `ReadProperty` needs only the device's address and an open route.
  Sources: Chipkin, *BACnet discovery network architecture*; BACnet
  International, *Building Wide Area Networks with BACnet, Part 2*; ASHRAE
  135 Addendum 2008o (NAT in Annex J). Read as summaries, not as the standard.
- **Reads are batched by the protocol.** `ReadPropertyMultiple` reads many
  properties of many objects in one request; a large reply may be segmented.
- **Devices can push.** `SubscribeCOV` asks a device to send a notification
  when a value changes by more than its COV increment.
- **The protocol is large.** An own client on `node:dgram`, as ADR 0141 did
  for Modbus on `node:net`, would mean writing APDU encoding, BVLC, the
  confirmed-request state machine, segmentation and retries. That is a
  library's job.

### Libraries (measured 2026-12-03, npm registry and GitHub)

| Package | Latest | Licence | Last commit | Status |
|---|---|---|---|---|
| `@bacnet-js/client` | 3.3.2 (2026-05-07) | MIT | 2026-10-01 | **Maintained**; pure TypeScript, types bundled, 2 runtime deps (`debug`, `iconv-lite`), Node ≥ 20 |
| `node-bacnet` | 0.2.4 (2020-06-02) | MIT | 2025-06-07 | Stale: no publish since 2020, no types |
| `bacstack` | 0.0.1-beta.14 (2021) | MIT | 2023-09-25 | Abandoned |
| `@innovation-system/node-bacnet` | 2.1.3 | MIT | — | Deprecated: "renamed to @bacnet-js/client" |

`@bacnet-js/client` documents Who-Is/I-Am, ReadProperty,
ReadPropertyMultiple, SubscribeCOV and foreign-device registration. Its
README marks the handling of incoming COV notifications "Beta (untested,
undocumented, breaking interface)". Segmentation code exists in its client;
it was not tested against a segmenting device.

Checked against the 3.3.2 package source at review (2026-12-03):
`subscribeCov(receiver, objectId, subscribeId, cancel, issueConfirmedNotifications, lifetime)`
(`dist/lib/client.d.ts:46`; `cancel=true` omits lifetime and confirmation,
as the standard asks); notifications arrive as the `covNotifyUnconfirmed`
and `covNotify` events with a `CovNotifyPayload` (`types.d.ts:448`), and a
confirmed one is not acknowledged unless the application calls
`simpleAckResponse`; `readProperty` and `readPropertyMultiple` return
promises that reject with `BacnetError`, `BacnetAbort` (also used for a
Reject) or `ERR_TIMEOUT`; segmented replies are reassembled. The README's
beta footnote is on the *Handle* column. The client drops any service
request whose sender is exactly `127.0.0.1:47808` (`client.js:262`), which
matters only to a test that runs the simulator on the adapter's own host.

## Options considered — where the read runs

The same three options as ADR 0141, and the network facts make the choice
sharper:

- **A. Central polling.** The cloud host reaches a site's BACnet device only
  through a VPN (`E7.4`, not built), a port forward of UDP 47808 (no
  authentication in BACnet/IP; not acceptable), or foreign-device
  registration with a BBMD the site exposes (the same exposure).
- **B. Edge polling.** The edge box sits on the site LAN; unicast reads need
  no BBMD and no inbound route; only outbound HTTPS leaves the site.
- **C. Both, edge as the field default** *(recommended, Q1)*. One adapter file
  runs under `main.ts` and `edge-main.ts` unchanged, as Modbus does. Central
  polling is for a host on the same private network as the devices
  (on-prem, lab, the local stack).

## Decision

Each numbered item states the recommended answer. Items that depend on a
question name it.

### Deployment and scope

1. **Option C** (Q1). One `bacnet` hybrid adapter (decision 4), registered in
   `apps/ingest/src/adapter/registry.ts` and added to
   `INGEST_WIRED_PROTOCOLS` in the same commit. The edge is the field
   deployment; central polling only on a private network.
2. **Read only.** The adapter sends ReadProperty, ReadPropertyMultiple and
   SubscribeCOV (with its cancellation), and receives COV notifications. It
   never sends Who-Is in v1 (Q4), and never sends WriteProperty,
   WritePropertyMultiple, any device-management service, or a priority-array
   write. A static test in `tests/` scans the adapter files for the write
   service names. Writing to a device is the command path (`F3.12`).
   SubscribeCOV changes no value, but it does hold an entry in the device's
   subscription table, which on many controllers is small. The adapter
   therefore subscribes at most `covMaxSubscriptions` points per device
   (device slice, default 32 *(drafter)*) and reads the rest by poll only;
   a "no space" refusal is retried from inside `poll()` no sooner than one
   `covLifetimeSeconds` later, and is not treated as "COV not supported".
3. **Unicast only in v1** (Q4). A device is addressed by `host` (and `port`,
   default 47808) and its `deviceInstance`. The adapter sends no broadcast
   and does not register as a foreign device. Discovery is a later row.
4. **COV in v1, poll as the fallback** (Q3 B), **in a new `hybrid` mode**
   (Q3a; [ADR 0016 Amendment 11](./0016-ingest-adapter-framework.md)). The
   adapter is `mode: "hybrid"` and implements both `subscribe(emit)` and
   `poll()`:
   - **Every `poll()` reads every point** (R1). The host calls `poll()` at
     the resolved poll interval (ADR 0016 Amendment 10 (a)); each call reads
     `present-value` and `status-flags` of every point of every bound device
     with ReadPropertyMultiple (decision 8), subscribed or not, and returns
     those samples. COV only delivers a change sooner, between polls. So a
     lost notification is repaired by the next poll, a point that never
     changes still yields one sample per interval (the host's stale and
     `dark` checks see a live point), and every poll sends at least one
     request per device, which decision 9 judges.
   - **`subscribe(emit)` attaches the sink and sends nothing.** It resolves
     at once. Every SubscribeCOV — the first, each renewal, and each retry —
     is sent from inside `poll()`, after its reads, so the adapter owns no
     timer (ADR 0016 §5 rule 4) and a dark device cannot hold up the
     start of the poll loop.
   - **Subscriptions ask for unconfirmed notifications** *(drafter:
     confirmed notifications would make the device retry against a host
     that may be restarting, and the library does not acknowledge them
     itself)*. Each notification is emitted at once as samples, with the
     same quality rule as decision 9. A notification for an object the
     adapter did not subscribe, or from an address that is not a bound
     device's, is dropped and counted.
   - **Lifetime and renewal** *(drafter)*. The lifetime sent is
     `max(covLifetimeSeconds, 3 × the resolved interval)`, capped at 3,600 s
     (`covLifetimeSeconds`: connection slice, default 300, bounded 60–3,600).
     A subscription is renewed by the first `poll()` that finds it ending
     earlier than now + 2 × the interval. Above a 1,200 s interval the
     adapter does not subscribe and the endpoint is poll-only. The adapter
     learns the interval by measuring the time between its own `poll()`
     calls, since the host removes `pollIntervalMs` from the slice (ADR 0016
     Amendment 10 (a)); before the second poll it uses
     `defaultPollIntervalMs`.
   - A point whose object does not support COV (the device answers
     SubscribeCOV with an error other than "no space") is not subscribed
     again until the adapter restarts; it is still read by every poll.
   - When the endpoint is replaced or stopped, `disconnect()` sends
     SubscribeCOV cancellations for its live subscriptions on a best-effort
     basis: it sends them without the context signal (the host aborts that
     signal before it calls `disconnect()`), in parallel, and waits at most
     min(`timeoutMs`, 4,000 ms) in total, inside the host's 5,000 ms
     disconnect bound (`supervisor.ts:87`); an uncancelled subscription expires
     at its lifetime. A restart binds a new local socket (decision 5), so a
     subscription left by the old instance notifies a port nobody holds
     until it expires; the device bears that, not the host.
   - **The library's COV handling is beta** (its README). The thin
     transport file is the only place that touches it, and the conformance
     suite gains hybrid-mode cases (ADR 0016 Amendment 11). If the beta code
     fails in the plan's spike, the fallback poll keeps the data flowing and
     the owner is asked before COV is dropped.

### Endpoint, device and reads

5. **One adapter instance per endpoint**, `endpointKey` =
   `bacnet://<host>:<port>`. The connection slice is
   `{ host, port = 47808, timeoutMs = 3000, retries = 1, covLifetimeSeconds = 300 }`
   *(drafter: BACnet confirmed requests are slower than Modbus)*. The stored
   row may also hold `pollIntervalMs` (ADR 0016 Amendment 10); the host
   reads it and removes it before the adapter's schema sees the slice. The
   adapter's `defaultPollIntervalMs` is 60,000 *(drafter)*.
   **The local socket.** Each adapter instance binds its own UDP socket, so
   it never competes with another BACnet stack, or another endpoint of the
   same host, for 47808. `@bacnet-js/client` 3.3.2 cannot do that by itself:
   it turns a local `port` of `0` into 47808 (`client.js:110`,
   `transport.js:81`). The transport file therefore passes the library its
   own `transport` (a `ClientOptions` member) bound to an ephemeral port
   *(drafter; the plan's spike confirms it)*. Replies come back to that port,
   since BACnet/IP answers the source address of the request.
6. **One binding per device**, `deviceKey` = `rtus.rtu_code` as for every
   adapter. The device slice is
   `{ deviceInstance: 0–4194302, covMaxSubscriptions = 32, profile?: { code, version }, points: BacnetPoint[] }`.
   Several devices behind one BACnet/IP address (an MS/TP router) are several
   bindings on one endpoint, each with its own instance. The library can
   address a routed device by network number and MAC (`BACNetAddress.net`
   and `adr`, `types.d.ts:7-14`), but v1 does not configure them: routed
   MS/TP addressing is a later row.
7. **A point entry** (`packages/shared/src/ingest-bacnet.ts`, Zod):

   ```
   {
     sourceKey: string,                 // = bms.asset_points.source_data_key
     objectType: "analog-input" | "analog-output" | "analog-value"
               | "binary-input" | "binary-output" | "binary-value"
               | "multi-state-input" | "multi-state-output" | "multi-state-value",
     objectInstance: 0–4194302,
     scale: number = 1,
     offset: number = 0,
     unit?: string,                     // display hint for onboarding only
   }
   ```

   The property read is always `present-value` (Q6). A binary value is 0 or
   1; a multi-state value is its state number. Two entries in one device may
   not share a `sourceKey`, or the same object.
8. **Reads are batched.** Each device's points are read with
   ReadPropertyMultiple, asking `present-value` and `status-flags` of each
   object, in chunks of at most 20 objects per request *(drafter: keeps a
   reply under one APDU on small devices)*. A device that refuses
   ReadPropertyMultiple is read one ReadProperty at a time. The library
   reports a BACnet Reject and an Abort as the same error
   (`BacnetAbort - Reason:<n>`, `client.js:360-363`), and the two reason
   tables overlap, so the rule is by number *(drafter)*: reason 9 (a
   Reject's unrecognized-service, an Abort's out-of-resources) switches that
   device to ReadProperty for the life of the instance; reasons 4 and 11
   (segmentation not supported, APDU too long) halve the chunk, down to one
   object, before that fallback. The plan's spike records which codes the
   library really surfaces.
9. **Quality.** A point whose `status-flags` has `fault` or `out-of-service`
   set, a property error, a timeout, or a non-finite value is emitted as
   `{ value: 0, good: false }`, as ADR 0141 Amendment 1 (b) does for Modbus.
   `in-alarm` and `overridden` do not mark a value bad *(drafter)*. UDP has
   no connection, so `disconnected` is defined by answers, not by a socket:
   when **every** device of the endpoint failed to answer in one whole poll
   (all timeouts, no reply of any kind), `poll()` rejects and `health()`
   reads `disconnected` until a later poll gets an answer; a failure of the
   local UDP socket itself has the same effect *(drafter)*. Every poll sends
   at least one request per device (decision 4), so this test is never
   vacuous, and a COV notification does not count as an answer for it. The host then
   restarts the adapter through its backoff (ADR 0016 Amendment 10 (c)). A
   poll where some devices answer is not a disconnection: the silent
   devices' points are `good: false`. No sample carries `at`;
   the host stamps receive time (ADR 0061).
10. **The cloud host dials only allow-listed BACnet hosts** (Q7):
    `BACNET_HOSTS`, read in `host/config.ts`, the same format and parser as
    `MODBUS_TCP_HOSTS` (ADR 0141 Amendment 1 (e)); unset or empty means the
    cloud host reads no BACnet endpoint. Skip reason
    `bacnet-host-not-allowed`. The edge is not affected.
11. **One organization per endpoint** (ADR 0141 Amendment 2 (a)) applies to
    BACnet endpoints. The guard today runs for `mode === "poll"` only
    (`apps/ingest/src/host/bindings.ts:860`); ADR 0016 Amendment 11 (b)
    extends it, and every other poll-only branch, to `hybrid`.
11a. **The catalog entry changes with the wiring.** In
    `packages/shared/src/protocol-catalog.ts` the `bacnet` entry loses "not
    wired yet: config only", gets `requiredFields: ["host"]`, a nested
    `exampleConfig` (`deviceInstance` under `device`, as decision 6 puts it,
    not at the top level as today), and a real `draftConfigSchema` in place
    of `anyConfig`. Specs that use `bacnet` as "a protocol with no adapter"
    move to `snmp`, as the F1.2 sweep moved `modbus_tcp` ones.

### Device profiles

12. **BACnet profiles use `bms.device_profiles`** (Q5). One forward
    migration widens the check to
    `CHECK (protocol IN ('modbus_tcp', 'bacnet'))`. The point list lives in
    the existing `registers jsonb` column *(the column name stays; a rename
    would touch every Modbus reader for no behaviour)*, validated by the
    schema of the row's protocol on every write. The API, the bind route,
    the editor and the edge export dispatch on `protocol`. Versions stay
    append-only (ADR 0141 Amendment 2 (b)) and an edit or a copy resets
    `verified` (plan ruling P2, as built in
    `apps/api/src/admin/device-profiles/device-profiles.service.ts:83`). The
    existing `registers` check (1 to 256 entries) also bounds a BACnet
    profile. The table's tenancy (organization-scoped, RLS and
    `FORCE ROW LEVEL SECURITY`, the `0164` revokes) does not change, so ADR
    0043 and ADR 0045 hold unchanged.
    `vendor`, `model` and `source` are `NOT NULL`
    (`0164_device_profiles_and_poll_interval.sql:71-73`). For a site-programmed
    BACnet controller, the operator fills `vendor` and `model` with the
    controller's maker and model, and `source` (today the strict
    `{ document, revision, pages }` of `packages/shared/src/ingest-modbus.ts:292-294`)
    with `document` = the site's points list or the integrator's export,
    `revision` = its date, `pages` = the pages it covers *(drafter)*. The
    `source` schema becomes shared across protocols; the point schema is
    per protocol.
13. **The editor shows BACnet points as table rows** with object type,
    instance, scale, offset and source key, in the same screen as Modbus
    profiles; the protocol is chosen when a profile is created and never
    changes.
14. **Stock profiles** (Q8): one, for the simulator's device only, marked
    `verified: false` and labelled as a demo, in a new directory
    `packages/shared/src/device-profiles/bacnet/`. A BACnet controller's object
    map is set by whoever programs it, so a vendor-model profile is rarely
    true across sites.
15. **Onboarding binds a BACnet profile** (Q10), on the ADR 0141 Amendment 1
    (f) path, after `onboarding.service.ts` is split (`F4.405`, Q11).

### Test and acceptance

16. **No hardware in CI.** The ADR 0016 conformance suite with a fake
    transport. The library does the encoding, so our tests cover the mapping:
    the library's decoded result for a ReadPropertyMultiple reply, a
    property error, a reject or abort and a timeout each become the right
    samples; a COV notification becomes samples at once; a subscription is
    renewed by the poll that finds it inside two intervals of its end; a
    point refused COV stays read by poll and is not re-subscribed; a "no
    space" refusal is retried; the per-device subscription cap holds;
    `disconnect()` cancels live subscriptions; a notification after
    `disconnect()`, or for an unsubscribed object, is not emitted. A static
    test in `tests/` holds that the adapter files call no `setInterval`,
    no self-scheduling `setTimeout` and no write service (§5 rule 4,
    decision 2), and that only the transport file imports the library.
    The decoded fixtures are captured once from the simulator *(drafter:
    ASHRAE 135 is not freely available, so its byte examples cannot be
    copied in)*.
17. **A simulator for the local stack** (Q9, R2): `bacnet-stack`'s
    `bacserv`, built from the pinned tag `bacnet-stack-1.7.0` (the repo's own
    Dockerfile builds `1.0.0`, so we write our own), plus a small value
    driver in the same container that writes changing present values to the
    simulator's analog-value and binary-value objects every few seconds.
    `bacserv` sends COV notifications, confirmed and unconfirmed, including
    one at subscribe (`h_cov.c` `cov_send_request`), but its objects never
    change by themselves (`Device_Timer` drives no analog or binary object),
    so without the driver COV fires once and stays silent. The driver writes
    with out-of-service left false, through the objects' write-enabled
    present value, so its samples are not `good: false` under decision 9
    *(the plan's spike confirms which objects accept that)*. The driver's
    writes are the simulator's own; they never come from, and never pass
    through, the adapter. The service is `bacnet-sim` under
    compose profile `bacnet`, on its own internal network `bacnet-sim`
    joined by `ingest` alone (the ADR 0016 Amendment 10 (b) pattern),
    publishing no port. Container-to-container UDP on one bridge network
    needs no published port *(drafter)*. The `bacnet-sim-ci` README
    (github.com/Rise-Building-Technology/bacnet-sim-ci) reports that
    docker-proxy drops BACnet/IP UDP across a published port in the GitHub
    Actions `services:` pattern, which is why the simulator is not used in
    CI and publishes nothing locally.
18. **The row closes on a real device** (Q12): one read through the product
    from a real BACnet/IP device or controller, recorded, as ADR 0141
    decision 21.

## Rulings (owner, 2026-12-03)

Asked one at a time in chat. Eleven of the twelve original questions went
as recommended; **Q3 changed the draft**, and its follow-up Q3a was asked
because of it. R1 and R2 were asked after the review of this record (PR
review, 2026-12-03); both went as recommended.

| Q | Ruling | As recommended |
|---|---|---|
| Q1 | C — both; the edge is the field default, central only on a private network | yes |
| Q2 | A — `@bacnet-js/client`, pinned, behind one transport file | yes |
| Q3 | **B — COV in v1, poll as the fallback** | **no** (recommended poll only) |
| Q3a | A new `hybrid` adapter mode (ADR 0016 Amendment 11) | yes |
| Q4 | A — no discovery in v1 | yes |
| Q5 | A — reuse `bms.device_profiles`, widen the check, keep `registers` | yes |
| Q6 | A — `present-value` and `status-flags` | yes |
| Q7 | A — its own `BACNET_HOSTS`, empty = fail closed | yes |
| Q8 | A — one demo profile for the simulator | yes |
| Q9 | A — `bacnet-stack` `bacserv` in its own container; it must also send COV notifications, confirmed at plan time, else Q9 B | yes, with a condition (met: see R2) |
| Q10 | A — onboarding binds a BACnet profile | yes |
| Q11 | A — the `onboarding.service.ts` split (`F4.405`) is PR 1 | yes |
| Q12 | A — the row closes on a recorded read from a real device | yes |
| R1 | A — every poll reads every point; COV only delivers changes sooner | yes |
| R2 | A — `bacserv` `bacnet-stack-1.7.0` plus a value driver in the simulator container | yes |

**Q1. Where does the read run?** A. Central only. B. Edge only. C. Both, edge
as the field default, central only on a private network. **Recommend C** —
the adapter is one file either way, and BACnet's broadcast and UDP rules make
the edge even more the natural place than for Modbus. **Ruled C.**

**Q2. Which BACnet client?** A. `@bacnet-js/client` (MIT, maintained, pure
TypeScript, types bundled, 2 runtime deps). B. Write our own on
`node:dgram`. C. `node-bacnet` (stale since 2020, no types). **Recommend A**,
pinned to an exact version, behind a thin transport file so tests inject a
fake and a later swap touches one file. B would multiply the effort; C is
the abandoned line A replaced. **Ruled A.**

**Q3. Poll or COV?** A. Poll only in v1 (ReadPropertyMultiple at the resolved
interval); COV a later row. B. COV in v1, poll as the fallback. **Recommend
A** — the library marks COV notification handling beta, and a subscription
lifetime needs a renewal timer the frozen interface gives to the host.
**Ruled B** (decision 4).

**Q3a. How does COV fit the frozen interface?** (asked after Q3 B, because
ADR 0016 makes an adapter push *or* poll and lets no adapter own a timer.)
A. A new `hybrid` mode that requires both `subscribe(emit)` and `poll()`;
COV samples are emitted at once and the host calls `poll()` at the interval
to renew subscriptions and read the uncovered points. B. Stay in poll mode
and drain buffered COV values in `poll()` (no faster updates). C. Push mode
with an adapter-owned timer (breaks §5 rule 4). **Recommend A.** **Ruled A**
— [ADR 0016 Amendment 11](./0016-ingest-adapter-framework.md).

**Q4. Discovery?** A. None in v1: the operator types host, port and device
instance. B. Who-Is on the local subnet from the edge, and a "scan device"
that reads `object-list` to draft a profile. **Recommend A for v1**, with B
as its own row: it is the most useful onboarding feature for BACnet, but it
needs a broadcast-capable network, which the cloud host never has. **Ruled
A.**

**Q5. Profiles: reuse the table?** A. Reuse `bms.device_profiles`, widen its
protocol check, keep the `registers` column name, dispatch on `protocol`.
B. Rename `registers` to `points` in the same migration. C. A separate
`bms.bacnet_profiles` table. **Recommend A** — one table and one editor for
every protocol, and no Modbus reader changes. **Ruled A.**

**Q6. Which properties?** A. `present-value` (and `status-flags` for
quality) only. B. Also `units` read from the device on each bind. C. Any
property per point. **Recommend A** — the asset point already carries its
unit, and a property per point turns the editor into a BACnet browser.
**Ruled A.**

**Q7. Host allow-list?** A. `BACNET_HOSTS`, its own list, same parser, empty
= fail closed. B. One list shared by every protocol (rename to
`POLL_HOSTS`). **Recommend A** — no change to the Modbus deployment, and an
operator can open one protocol without the other. **Ruled A.**

**Q8. Stock profiles?** A. One demo profile for the simulator only. B. Vendor
profiles (for example common VAV or AHU controllers), as for Modbus.
**Recommend A** — a BACnet object map belongs to the site's programming, not
to the controller model. **Ruled A.**

**Q9. The simulator?** A. Steve Karg's `bacnet-stack` `bacserv` demo, built
from a pinned tag in its own container (GPL-2.0-or-later with the GCC
exception; a separate program we run, never linked into ours). B.
`quentinnippert/bacnet-simulator` (MIT, Docker, 7 devices, REST API; young
project, 23 stars). C. Our own Node server on `@bacnet-js/client`, if the
library can answer as a device *(not confirmed)*. **Recommend A** — the
reference implementation, maintained, with a Dockerfile; the licence binds
only that container, which we never distribute. **Ruled A**, with one
condition from Q3 B: the simulator must also send COV notifications. The
plan confirms that `bacserv` does; if it does not, the plan uses Q9 B, whose
README states COV support.

**Q10. Onboarding binds a BACnet profile?** A. Yes, as for Modbus (ADR 0141
Amendment 1 (f)). B. Onboarding stores the connection with ingest off; the
operator binds on the RTUs page. **Recommend A**, for one behaviour across
protocols. **Ruled A.**

**Q11. `F4.405` first?** A. The split of `onboarding.service.ts` is PR 1 of
the `F1.3` plan. B. Leave it to whichever change needs the file first.
**Recommend A** — Q10 A needs the file, and the cap stops the build cold.
**Ruled A.**

**Q12. What closes the row?** A. A recorded read from one real BACnet/IP
device or controller. B. The simulator only. **Recommend A.** The device
(or access to one on a site LAN) is the owner's to arrange. **Ruled A.**

**R1. What does each poll read?** (asked after the review: with polls
reading only unsubscribed points, a lost notification was never repaired, a
steady point went stale under the host's checks, and a poll with every
point subscribed sent nothing, so decision 9 could not judge it.) A. Every
poll reads every point; COV only delivers changes sooner between polls.
B. Covered points are read every Nth poll as a heartbeat. C. Keep polls to
uncovered points, with extra rules for renewal-as-heartbeat and an empty
poll. **Recommend A** — it fixes all three, at the read cost of a poll-only
adapter. **Ruled A** (decision 4).

**R2. Which simulator, given the Q9 condition?** (asked after the check of
`bacnet-stack`: `bacserv` sends COV notifications, but its objects change
only when written.) A. `bacserv` from tag `bacnet-stack-1.7.0` plus a value driver in the
simulator container that writes changing values. B. `bacserv` as is
(one notification per subscribe). C. Q9 B. **Recommend A.** **Ruled A**
(decision 17).

## Dependencies

- **`@bacnet-js/client`** (Q2 A), exact version pinned (3.3.2 at drafting;
  re-check at build time), in `apps/ingest` `dependencies`. MIT; pure
  TypeScript, no native addon, so the arm64 edge image needs nothing extra.
  Only `apps/ingest/src/adapters/bacnet-transport.ts` *(drafter)* may import
  it; a static test holds that.
- **Transitive footprint** (npm registry, 2026-12-03; lockfile on `main`
  `df7d9cda`): `debug ^4.3.4` (MIT; `debug@4.3.7` and `4.4.3` are already in
  the lockfile, so likely no new version) and `iconv-lite ^0.6.3` (MIT;
  **new** — the lockfile holds only `0.4.24`), which needs `safer-buffer`
  (MIT, already present). No native addon anywhere in the tree.
- **Mechanics.** ADR 0016's author checklist (§7) keeps a dependency out of
  the adapter PR, and the pre-commit dependency gate needs a
  `docs/adr/*.md` file staged in the same commit as the manifest change. So
  the plan opens one small PR before the adapter PR that adds only the
  pinned dependency (applied with `pnpm add`/`pnpm pkg set`, the owner's
  approval) and stages, in the same commit, a new *Build record* section of this ADR
  naming the version and the lockfile change.
- **Schema:** one forward migration (next free number at build time) widens
  `device_profiles_protocol_check`. It goes through the `migration-reviewer`.
- **The simulator** (Q9 A) is a container built from a pinned upstream tag;
  it is not an npm dependency and nothing of it enters our images.

## Consequences

- **Most of F1.2's work is reused.** The interval, reload, restart, edge
  runtime, edge export, allow-list pattern and the profile table carry over;
  the new work is the transport, the point schema, the per-protocol dispatch
  in the profile API and editor, and the simulator.
- **First third-party protocol library in the ingest host.** Its quality
  sets the adapter's. The thin transport file and the conformance suite
  contain it; a fork or a swap touches one file.
- **No discovery in v1** makes BACnet onboarding manual: the operator needs
  the device instance and object numbers from the site's BMS programmer.
  Q4 B is the follow-up that removes that work.
- **A cloud host cannot read a site's BACnet devices** without a VPN or a
  BBMD; that is stated, not solved, here.
- **Owed after acceptance, separately** (line numbers measured on
  `df7d9cda`; re-measure at sweep time):
  - `chore(agents):` — AGENTS.md status line (~2043), the ingest-adapter row
    (~2268), the §6 adapter line (~5588) and the §6 paragraph (~5598–5608).
  - `docs/BACKLOG.md` — `F1.3` (~432) to 🟡, retitled; the A4 park text that
    names `F1.3` at ~114, ~220, ~1668 and ~1690, and `F1.14` (~451, "parked
    exactly as F1.3–F1.6"); new rows for discovery (Q4 B) and
    routed MS/TP addressing (decision 6).
  - `docs/roadmap.md` — BACnet at ~253, ~276, ~289, ~913, and the §6
    crosswalk at ~5127.
  - ADR 0123 Q14 (`0123-edge-store-and-forward.md:444-446`) — a one-line
    note that `F1.3` no longer waits on A4.

## Amendment 1 — read set, host names, device identity (plan rulings, 2026-12-03)

**Status:** Accepted 2026-12-03 (owner, in chat: "Approve the plan, accept Amendment 1, merge 1511 if CI is green";
proposed the same day). The owner ruled plan questions P5, P7 and P8 of
[the F1.3 plan](../plans/f1.3-bacnet-ip-read-adapter.md) on 2026-12-03,
asked one at a time; each changes or adds to a decision above.

**(a) The read set (P5).** Decision 4's "every point of every bound
device" becomes: every point whose `sourceKey` is in the binding's
`sourceKeys` (the points mapped to an asset point); when the binding lists
none (the edge), every point. Subscriptions follow the same set. The edge
export writes only the mapped points. This is the Modbus rule of the F1.2
plan (P8 there, ADR 0141 decision 6) and stops an unmapped-key drop being
counted for every unmapped point on every poll. R1 is unchanged: every poll
reads every point of that set.

**(b) Host names (P7).** Decision 5's `host` is an IPv4 literal or a host
name; an IPv6 literal is refused in v1 (the library opens a `udp4` socket
and splits an address on `:`). `connect()` resolves a name once, IPv4
only; the result is the address of every request and the expected sender
of every notification (decision 4). A failed lookup rejects `connect()`, so
the host's backoff applies. A name whose address changes is picked up at
the next restart.

**(c) Device identity (P8).** Unicast with no routing addresses a device by
IP alone, so decision 6's `deviceInstance` becomes an identity check: the
first poll after `connect()` reads the Device object's
`object-identifier` (wildcard instance 4,194,303); a mismatch marks that
binding's points `good: false` (decision 9), is logged once, and is checked
again on each later poll until it matches. A COV notification is accepted
only when its `initiatingDeviceId` equals the binding's `deviceInstance`
(with decision 4's sender and object checks). So two bindings with
different instances on one address cannot both read in v1; that waits for
the routed-addressing row (decision 6).


## Amendment 2 — identity until matched, one connection's settings (PR 6 review, 2026-12-03)

**Status:** Accepted 2026-12-03 (owner, in chat, two questions asked one
at a time while PR 6 was in review; both as recommended). Each tightens a
decision above; neither adds scope.

**(a) A device reads only once its identity matches.** Amendment 1 (c)
says a mismatch marks the binding's points bad. It now reads: until the
Device object's `object-identifier` answer **matches** the binding's
`deviceInstance`, that binding's points are `good: false` (decision 9). Any
other outcome of the wildcard read — an Error PDU, a Reject or Abort, a
property error, an answer that is not a Device identifier, or no answer —
counts as not matched: it is logged once per device (fixed text, no host)
and asked again on each later poll. The cost is accepted: a controller that
does not answer the wildcard instance never reads; the real-device read
(decision 18) finds that, and a per-RTU opt-out would be a new row. The
reason is P8's: no silent read of the wrong controller after an address
change.

**(b) RTUs on one BACnet endpoint share one connection's settings.** Two
RTUs whose `host` and `port` match share one adapter and one connection
(decision 5). They must also agree on `timeoutMs`, `retries` and
`covLifetimeSeconds`; a second RTU that differs is skipped by name when the
host plans its endpoints, instead of silently running on the first RTU's
values. This is ADR 0141's rule for Modbus request settings, carried to
BACnet.

## Build record (`F1.3`)

### PR 2 — the dependency (2026-12-03)

- **`@bacnet-js/client` 3.3.2**, exact, in `apps/ingest` `dependencies`.
  Applied with `pnpm --filter ingest add @bacnet-js/client@3.3.2 --save-exact`
  (run by the session at the owner's request in chat, 2026-12-03). Published
  integrity
  `sha512-hzMQg/4WthSwXpMQrJTIgf/SYk3fpDeJjrU4eyEzsZ48vyzWalKfGkAPsaOa8YI+Ni3dL2WjSQJpvVOg2+voFg==`.
  Lockfile additions: the package, and `iconv-lite@0.6.3` (new; needs
  `safer-buffer@2.1.2`, already present). `debug` resolves to `4.4.3`,
  already present. Nothing else changed.
- **S1, import shape** (Node 22 ESM — the session's container; the repository pins Node ≥ 24.22.1, so a re-check on 24 is owed with PR 6's first local run; `tsc` 5.7 with `module: NodeNext`):
  the default import is the CommonJS exports object, so the class is
  `(await import("@bacnet-js/client")).default.default`; write
  `import bacnet from "@bacnet-js/client"; const BACnetClient = bacnet.default;`.
  `new BACnetClient(...)` on the bare default import is TS2351. Every enum
  (`ObjectType`, `PropertyIdentifier`, `ErrorClass`, `ErrorCode`,
  `AbortReason`, `RejectReason`, `StatusFlags`, `ApplicationTag`,
  `ASN1_ARRAY_ALL`, …) resolves as a named import. A property reference
  needs an `index` (`{ id, index: ASN1_ARRAY_ALL }`).
- **S2, an injected transport on port 0** (decision 5): confirmed. The
  client calls `open()` (from its constructor), `on("message" | "error" |
  "listening")`, `send(buffer, length, receiver?)` (the second argument is
  the byte length), `getMaxPayload()` and `close()` on `ClientOptions.transport`.
  Our `node:dgram` `udp4` socket bound to port 0 received the device's
  ReadPropertyMultiple reply on its ephemeral port (3 ms on loopback), and a
  plain socket held 47808 throughout, so nothing in the client binds it.
  The `message` event's sender string is `"<ip>:<port>"`, or the bare
  `"<ip>"` when the port is 47808; the client drops a service request whose
  sender string is exactly `"127.0.0.1"` (`client.js:262`), so a test device
  never listens on 47808 on loopback.
- **S3, failures** (each a plain `Error`, no fields): an Error PDU is
  `"BacnetError - Class:<c> - Code:<n>"`; no answer is `"ERR_TIMEOUT"`
  after up to about twice `apduTimeout` (one shared sweep timer; 598 ms at
  500); a property error inside a ReadPropertyMultiple acknowledgement
  decodes as a value of `type 105` (`ApplicationTag.ERROR`) carrying
  `{ errorClass, errorCode }`; an Abort (reason 4) is
  `"BacnetAbort - Reason:4"` and a **Reject (reason 9) is
  `"BacnetAbort - Reason:9"`** — the client decodes both through one
  path, confirming decision 8's rule by number. The library has no API to
  send a Reject or an Abort; the spike built them by hand. `close()` rejects
  pending requests with `ERR_TIMEOUT`, not a closed error (read, not run).
- **S4, COV against `bacserv`** (2026-12-03): **passed**, so P4's stop
  rule did not fire. Run in the session's container against `bacserv` built
  natively (`make server`) from `bacnet-stack-1.7.0` (commit `03acade7`),
  device instance 1234 on port 47808, with the client on the injected
  transport at an ephemeral port. `subscribeCov` (unconfirmed, lifetime 300)
  is acknowledged and an initial `covNotifyUnconfirmed` arrives on the
  ephemeral port at once; its `header.sender.address` is the bare IPv4
  string (device on 47808); `values` carry present-value (85) and
  status-flags (111), each with an extra `priority` field. **The client
  decodes `initiatingDeviceId` as an object `{ type: 8, instance }`, not the
  number its `CovNotifyPayload` type declares** — the identity check
  compares `.instance`. A cancellation (`cancel = true`) is acknowledged.
  Refusals: the Device object has no COV, `BacnetError - Class:1 - Code:45`
  (object / optional-functionality-not-supported); a missing object,
  `Class:1 - Code:31` (unknown-object); a full table ("no space", decision
  2), `Class:3 - Code:19` (resources / no-space-to-add-list-element), after
  128 live subscriptions (`bacserv`'s table, shared by every subscriber).
  The wildcard Device read (instance 4,194,303) answers with the device's
  identifier (Amendment 1 (c)). `readProperty` takes the property id as a
  number (`readProperty(receiver, objectId, propertyId, options?)`), unlike
  `readPropertyMultiple`'s `{ id, index }`. Still owed: S1 re-checked on
  Node 24 (this container has Node 22).

### The pull requests (2026-12-03/04)

Fifteen merged pull requests, plus this one. "Plan PR" is the numbering of
[the plan](../plans/f1.3-bacnet-ip-read-adapter.md) §4.

| PR | Plan PR | What |
|---|---|---|
| #1510 | — | This ADR and ADR 0016 Amendment 11 (docs). |
| #1511 | — | The plan and Amendment 1 (docs). |
| #1512 | 1 | Split `onboarding.service.ts` (`F4.405`): `onboarding-upload.ts`, `onboarding-restore.ts`; 998 → 830 lines; no spec changed. |
| #1513 | 4 | Migration `0165_device_profiles_bacnet_protocol.sql` (journal idx 166): `device_profiles_protocol_check` widened to `('modbus_tcp', 'bacnet')`; `DEVICE_PROFILE_PROTOCOLS`. |
| #1514 | 3 | The `hybrid` adapter mode in the host (ADR 0016 Amendment 11): types, supervisor, bindings, edge config, conformance suite. |
| #1515 | 2 | `@bacnet-js/client` 3.3.2, exact; S1–S3. |
| #1516 | 5 | Shared BACnet schemas, shared profile parts, `BACNET_HOSTS` parser, the stock index. |
| #1517 | 7 | Device profile contracts, API and web client dispatch on `protocol`. |
| #1518 | — | Amendment 2 and the S4 record (docs). |
| #1519 | 6 | The adapter: read plan, COV table, transport, `BACNET_HOSTS` guard, registry and wired list, static read-only test, loopback test device. |
| #1520 | 8 | Profile editor and page dispatch on protocol. |
| #1521 | 10 | The local `bacserv` simulator, its compose service and network, the `bacserv-demo` profile; S5, S6. |
| #1522 | 9 | `PUT /admin/rtus/:id/bacnet`, the RTU row and dialog, `rtu-poll-endpoint.ts`, the BACnet edge export. |
| #1523 | 11 | Onboarding binds a BACnet profile (chat, workbook, validate, commit); the endpoint lock and cross-organization check on every BACnet RTU of a draft. |
| #1524 | — | Fix found by the local check below: a Modbus or BACnet RTU with ingest on and no `rtuCode` is refused by the validator. |
| PR 12 | 12 | This record, `docs/ingest-host.md`, `docs/edge-gateway.md`, `docs/bacnet-device-profiles.md`, `docs/local-setup.md`, the plan's error notes, the backlog rows. |

### As built — where the code differs from this record or its plan

- **The library's typings are wrong in three places.** `initiatingDeviceId`
  decodes as `{ type, instance }`, not the number `CovNotifyPayload` declares
  (the identity check compares `.instance`; S4). `readProperty` takes the
  property id as a number, unlike `readPropertyMultiple`'s `{ id, index }` (S4).
  In Node ESM the class is reached as `.default` of the default import, in
  Vitest as the default import itself; `bacnetClientClassOf` accepts both, and
  a test runs both ways with a `node --input-type=module` probe (S1, PR 6).
- **A Reject and an Abort look the same to our code** (S3): both are
  `BacnetAbort - Reason:<n>`, so decision 8's ladder goes by reason number, and
  the adapter's log line is `reject-or-abort-<n>`. The library has no API to send
  either; the tests build them by hand.
- **The library matches a reply to a request by invoke id alone**, from any
  sender, so anything that could reach the adapter's port could answer for a
  device (PR 6 security review, blocking). The transport therefore keeps its own
  UDP socket (bound to port 0, as decision 5 says) **and its own peer filter**: a
  datagram whose sender is not exactly the configured device's address and port
  is dropped before the library sees it (`bacnet-transport.ts`,
  `BacnetLibraryTransport`).
- **The PR 3 hybrid conformance suite assumed a push before the first poll.**
  A hybrid adapter that subscribes lazily (decision 4: every SubscribeCOV is sent
  from inside `poll()`) could not pass it. PR 6 changed
  `runHybridCases` in `adapter-contract.spec.ts` to run one `poll()` after
  connect, before the push checks; PR 3's meta suite still catches every defect.
- **Onboarding could save a BACnet RTU on another organization's device
  address until PR 11.** The bind route and reactivation had the endpoint lock
  and the cross-organization check (decision 11) from PR 9; the onboarding commit
  could still store a `bacnet` row without them (PR 9 security review S1).
  PR 11 locks and checks every BACnet RTU of a draft, with or without a profile
  (integration case OB5, a 409).
- **The simulator is pinned by git commit, not by a tarball SHA-256** (owner
  ruling P10, amended 2026-12-03). The build proxy refused the archive URL, so a
  hash of the archive could not be computed; the Dockerfile fetches
  `refs/tags/bacnet-stack-1.7.0` and stops unless it is commit
  `03acade70f4586b4f9aacd77c13d63f6192a021c` (the S4 commit). **The write tool
  is `bacwpm`, not `bacwp`:** 1.7.0 has no buildable `bacwp` (S6). The plan carries
  a dated note.
- **The workbook never handled BACnet rows before PR 11.** A BACnet row got an
  MQTT-shaped config that validation refused. PR 11 gives it a BACnet-shaped
  config, a trailing `device_instance` column, and refuses a blank host or a port
  that is not a whole number (XB6).
- **Raw points with no profile** (owner ruling 2026-12-03, as Modbus): a BACnet
  draft may carry its own `device.points`; it is stored parsed and committed with
  ingest off, and the endpoint check still applies.
- **Same-organization RTUs on one endpoint with different settings** (owner
  ruling 2026-12-03): the bind accepts them and the host skips one by name; it may
  be the older RTU. Filed as a follow-up row for `F1.2` and `F1.3` together.

### Verification layers (AGENTS.md §4.6)

**Cloud sessions, from the PR bodies.** Unit, contract and jsdom suites green in
every code PR (the full `pnpm test`: 21,582 passed and none failed at PR 9; at
PR 11 green except the known `supervisor-buffer` flake, `F4.356`), with a named mutation per assertion (PR 6 ran every plan mutation plus
the review ones; each failed its named test). The static tests
`tests/f1.3-device-profiles-protocol.test.ts` (PR 4),
`tests/f1.3-bacnet-read-only.test.ts` (PR 6),
`tests/f1.3-edge-export-bacnet.test.ts` (PR 9) and the extended
`tests/f4.61-ingest-network-isolation.test.ts` (PR 10) hold the migration, the
read-only rule, the edge file and the simulator's shape. The real-socket loopback
round trip (PR 6, `host/bacnet-roundtrip.spec.ts`) and the native S4–S6 runs
against `bacserv` 1.7.0 are the only reads of a real UDP peer in the cloud. Code,
security and compliance reviewers ran on every code PR; the findings are in each
PR body. **The cloud sessions had no Docker and no database:** the Postgres
integration suites (PR 4, 7, 9, 11) ran in CI, and the stack, API, ingest and
browser layers of every PR were owed locally.

**Local Docker stack, 2026-12-04, on `main` `d8da77e0`** (PRs 1–11 merged;
`bacnet-sim` image built here):

- **Image and build.** The simulator image runs as uid 10001. The migration's
  CHECK is widened on the local database. `hybrid` is in the ingest image's
  `dist`.
- **Ingest, COV and poll.** With a 60 s poll interval, each driven point stored
  51 samples in 2.5 minutes (about every 3 s, by COV); the static analog input
  stored one sample per poll. The MQTT endpoint was not replaced at a reload.
- **Disconnect and recovery.** With `bacnet-sim` stopped the endpoint read
  `disconnected` and the host made 7 backoff restarts; after the simulator
  started the endpoint recovered.
- **API, from a signed-in browser tab.** A BACnet profile create answered 201; a
  new version 201 with `verified` reset; a Modbus-protocol version on a BACnet
  profile 400. The bind answered 200 (9 points); a bind from another organization
  to the same endpoint 409. The edge export wrote only the mapped point and
  listed 8 left out; `edge-main.js` on that file read the simulator and buffered.
  The onboarding commit answered 200, and the cross-organization commit 409.
- **Browser.** The profiles and RTUs pages show the BACnet rows (DOM reads). The
  profile editor's click-through was **not done**; the jsdom specs of PR 8 cover
  it.

**AWS demo, T6.0 (deployed `d8da77e0`, 2026-12-04):** 0 BACnet connection
configs, 0 BACnet device profiles, 0 BACnet onboarding drafts; the widened CHECK
is applied. So nothing on AWS is a BACnet device, and no real-device test is
possible there.

**Defect found by the local check, and fixed (#1524).** An onboarding commit
accepted a `modbus_tcp` or `bacnet` RTU with a bound profile, ingest on and no
`rtuCode`. It stored `rtus.rtu_code = NULL` with ingest on, and the host skipped
it as `missing-rtu-code` with nothing to tell the operator (the device key is
`rtus.rtu_code`, ADR 0016 §3). Owner ruling 2026-12-04, option A: the validator
refuses it at `rtus.N.rtuCode` (the commit runs the validator, so it answers 400
and writes nothing); the guided chat's `ingest on` fills `rtuCode` with the RTU
code. No ADR amendment: decision 15 already rests on the device key. Re-tested
locally on `main` `eb032d24`: the commit was refused with 400 naming both paths
(`rtus.0.rtuCode`, `rtus.1.rtuCode`) and nothing was written; then, with codes
set, it answered 200, both endpoints were connected, samples were arriving, and
the host skipped none (`skipped=0`). The RTUs-page create and patch still accept
the same combination for any protocol (pre-existing; filed).

### Owed

- **The real-device read (decision 18, Q12).** One read through the product from
  a real BACnet/IP controller, recorded as the plan's §7 describes, with spike
  S7 (the Docker NAT window of P9). **The row `F1.3` stays 🔵 until then**, and
  `bacserv-demo` is never flipped to `verified: true`.
- **S1 re-checked on Node 24** (the S4 container ran Node 22).
- **The `chore(agents):` sweep** of this ADR's *Consequences* list (separate PR,
  §9.10), `docs/roadmap.md`, the A4 park text, and ADR 0123 Q14's one-line note.
- **Follow-up rows** `F4.407`–`F4.418` in `docs/BACKLOG.md` (same-endpoint settings
  409; a draft's unbound `device.profile`; Modbus workbook blank cells; workbook
  error order; no BACnet template row; the chat's placeholder device instance;
  splitting `onboarding-excel.service.spec.ts`; the RTUs page's ingest-on with no
  `rtu_code`; `rtuCode` `.trim()`; splitting `bindings.ts`; the uplink receiver's
  bind address; the ingest Dockerfile's unlocked install), and a note on `F4.356`.
  Rows for discovery, routed MS/TP addressing, a CSV paste, IPv6, a subscription
  count on the health body, confirmed notifications and re-applying an edited
  profile to bound devices are still to be filed with the sweep.
- **The `edge:export` script line**, owed to the owner since `F1.2`.
