# ADR 0143 — BACnet/IP read adapter on device profiles (`F1.3`)

## Status

**Proposed — 2026-12-03. All questions ruled the same day** (owner, in
chat, asked one at a time; see *Rulings*). Eleven went as recommended; Q3
changed the draft (COV in v1), which brought ADR 0016 Amendment 11 (a
`hybrid` adapter mode, Q3a). Acceptance of this record and of that
amendment is still the owner's. Nothing is built until both are accepted and
a step-3 plan is approved. Lines marked *(drafter)* are drafter calls the plan may refine.

Backlog row `F1.3` (Track A, Wave 1, P0, 10–12, depends on `F1.1` ✅). The
row stays ⬜ while this record is proposed. Code citations are to `main` at
`df7d9cda`.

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

1. **Option C** (Q1). One `bacnet` poll adapter, registered in
   `apps/ingest/src/adapter/registry.ts` and added to
   `INGEST_WIRED_PROTOCOLS` in the same commit. The edge is the field
   deployment; central polling only on a private network.
2. **Read only.** The adapter sends ReadProperty, ReadPropertyMultiple and
   SubscribeCOV (with its cancellation), and receives COV notifications. It
   never sends Who-Is in v1 (Q4), and never sends WriteProperty,
   WritePropertyMultiple, any device-management service, or a priority-array
   write. A static test in `tests/` scans the adapter files for the write
   service names. Writing to a device is the command path (`F3.12`).
3. **Unicast only in v1** (Q4). A device is addressed by `host` (and `port`,
   default 47808) and its `deviceInstance`. The adapter sends no broadcast
   and does not register as a foreign device. Discovery is a later row.
4. **COV in v1, poll as the fallback** (Q3 B), **in a new `hybrid` mode**
   (Q3a; [ADR 0016 Amendment 11](./0016-ingest-adapter-framework.md)). The
   adapter is `mode: "hybrid"` and implements both `subscribe(emit)` and
   `poll()`:
   - On `subscribe`, it sends SubscribeCOV for every point of every bound
     device, with a lifetime of `covLifetimeSeconds` (connection slice,
     default 300, bounded 60–3,600) *(drafter)*, unconfirmed notifications
     *(drafter: a lost notification is repaired by the next poll; confirmed
     notifications would make the device retry against a host that may be
     restarting)*. Each COV notification is emitted at once as samples,
     with the same quality rule as decision 9.
   - The host calls `poll()` at the resolved poll interval (ADR 0016
     Amendment 10 (a)). Each `poll()` renews every subscription that ends
     before the next poll is due (lifetime earlier than two intervals ahead
     *(drafter)*), re-sends SubscribeCOV for any point whose subscription a
     device refused or forgot, and reads with ReadPropertyMultiple every
     point that has no live subscription. It returns those read samples.
   - A point whose object does not support COV (the device answers
     SubscribeCOV with an error) is polled at every interval and is not
     subscribed again until the adapter restarts.
   - When the endpoint is replaced or stopped, the adapter sends
     SubscribeCOV cancellations for its live subscriptions on a best-effort
     basis; an uncancelled subscription expires at its lifetime.
   - **The library's COV handling is beta** (its README). The thin
     transport file is the only place that touches it, and the conformance
     suite gains hybrid-mode cases (ADR 0016 Amendment 11). If the beta code
     fails in the plan's spike, the fallback poll keeps the data flowing and
     the owner is asked before COV is dropped.

### Endpoint, device and reads

5. **One adapter instance per endpoint**, `endpointKey` =
   `bacnet://<host>:<port>`. The connection slice is
   `{ host, port = 47808, timeoutMs = 3000, retries = 1, covLifetimeSeconds = 300 }`
   *(drafter: BACnet confirmed requests are slower than Modbus)*, plus the
   host-read `pollIntervalMs` of ADR 0016 Amendment 10. The adapter binds one
   UDP socket on an ephemeral local port *(drafter)*, so it never competes
   with another BACnet stack for 47808 on the same host.
6. **One binding per device**, `deviceKey` = `rtus.rtu_code` as for every
   adapter. The device slice is
   `{ deviceInstance: 0–4194302, profile?: { code, version }, points: BacnetPoint[] }`.
   Several devices behind one BACnet/IP address (an MS/TP router) are several
   bindings on one endpoint, each with its own instance *(drafter: routed
   MS/TP addressing by DNET/DADR is a later row if the library cannot
   address by instance alone)*.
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
   ReadPropertyMultiple is read one ReadProperty at a time.
9. **Quality.** A point whose `status-flags` has `fault` or `out-of-service`
   set, a property error, a timeout, or a non-finite value is emitted as
   `{ value: 0, good: false }`, as ADR 0141 Amendment 1 (b) does for Modbus.
   `in-alarm` and `overridden` do not mark a value bad *(drafter)*. UDP has
   no connection, so `disconnected` is defined by answers, not by a socket:
   when **every** device of the endpoint failed to answer in one whole poll
   (all timeouts, no reply of any kind), `poll()` rejects and `health()`
   reads `disconnected` until a later poll gets an answer; a failure of the
   local UDP socket itself has the same effect *(drafter)*. The host then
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
    BACnet endpoints unchanged.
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
    controller's maker and model, and `source` with the document the object
    map came from (the site's points list or the integrator's export, with
    its date) *(drafter)*.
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
    property error, a reject and a timeout each become the right samples.
    The decoded fixtures are captured once from the simulator *(drafter:
    ASHRAE 135 is not freely available, so its byte examples cannot be
    copied in)*.
17. **A simulator for the local stack** (Q9): a `bacnet-sim` service under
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

Asked one at a time in chat. Eleven went as recommended; **Q3 changed the
draft**, and its follow-up Q3a was asked because of it.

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
| Q9 | A — `bacnet-stack` `bacserv` in its own container; it must also send COV notifications, confirmed at plan time, else Q9 B | yes |
| Q10 | A — onboarding binds a BACnet profile | yes |
| Q11 | A — the `onboarding.service.ts` split (`F4.405`) is PR 1 | yes |
| Q12 | A — the row closes on a recorded read from a real device | yes |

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
  approval) and stages, in the same commit, this ADR's build-record entry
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
    routed MS/TP addressing if decision 6's drafter note holds.
  - `docs/roadmap.md` — BACnet at ~253, ~276, ~289, ~913, and the §6
    crosswalk at ~5127.
  - ADR 0123 Q14 (`0123-edge-store-and-forward.md:444-446`) — a one-line
    note that `F1.3` no longer waits on A4.
