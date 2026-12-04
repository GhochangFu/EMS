# Writing a BACnet device profile

A BACnet controller does not publish a fixed register map. Its **object list is
set by whoever programmed it**: the same make and model carries different
objects on different sites. The reader must therefore be told which objects to
read, and that knowledge lives in the site's points list (the BMS programmer's
export, the front end's object table, or the integrator's EDE file). A **device
profile** is that points list as data: a list of points an operator can write,
copy and bind to an RTU (ADR 0143 decisions 7 and 12–15). This guide is how to
write one from a site's points list. The adapter itself is in
[`ingest-host.md`](./ingest-host.md) (*BACnet/IP*); the edge box that reads it on
site is in [`edge-gateway.md`](./edge-gateway.md). The Modbus equivalent is
[`modbus-device-profiles.md`](./modbus-device-profiles.md).

**There is no discovery in v1.** The adapter sends no Who-Is and never reads a
device's `object-list`, so every point is typed in. Get from the site: the
controller's **IP address and UDP port** (default 47808), its **Device object
instance**, and the **object type and instance** of each value you need.

## Where profiles live

- **Admin → Reference Data → Device Profiles** (`/admin/device-profiles`), the
  same screen as the Modbus profiles. **New profile** asks the protocol once
  (Modbus TCP or BACnet/IP); it cannot be changed on an existing profile. The tab
  is shown to the roles that can write profiles (see the Modbus guide).
- A profile belongs to **one organization** (`bms.device_profiles`, row-level
  security). The same `code` may exist under both protocols; they version
  independently. API: `apps/api/src/admin/device-profiles/`.
- **Bind** an RTU to a profile from its row on the RTUs page (the *BACnet
  settings* action: host, port, device instance, profile, and the optional
  timeout, retries, COV lifetime, COV subscription cap and poll interval), or name
  the profile in an onboarding draft (the guided chat line `profile: <code>`, or
  the `profile_code` and `device_instance` columns of the workbook). Either way
  the API **copies the points** into the RTU's connection config
  (`rtu_connection_configs.config.device.points`) and records
  `profile: { code, version }`. The ingest host and the edge never read the
  profile. The RTUs page shows a `BACnet: <code> v<n>` pill.
- **The device instance is checked, not only stored.** Before a point is read the
  adapter reads the Device object and compares its instance; a mismatch or no
  answer leaves every point of that RTU `good: false`. The guided chat writes a
  placeholder instance (1234) and does not ask for yours: set the real one on the
  RTUs page after the chat.

## A point entry

One entry per value. The property read is **always `present-value`** (plus
`status-flags` for quality); no other property is read. `value = present-value ×
scale + offset` for an analog object.

| Field | Meaning |
|---|---|
| `sourceKey` | The key the value is stored under: the point's `source_data_key` (1–128 characters). Unique within one profile. |
| `objectType` | One of nine: `analog-input`, `analog-output`, `analog-value`, `binary-input`, `binary-output`, `binary-value`, `multi-state-input`, `multi-state-output`, `multi-state-value`. Any other BACnet object type (accumulator, schedule, trend log, …) is refused. |
| `objectInstance` | The object's instance number, 0–4,194,302. It counts **per type**: `analog-input:3` and `binary-input:3` are different objects. |
| `scale`, `offset` | Defaults 1 and 0. **Applied to analog objects only.** A binary value is 0 or 1 and a multi-state value is its state number, whatever `scale` says. |
| `unit` | Display hint only (at most 32 characters). |

A profile holds 1 to 256 points. Two points may not share a `sourceKey`, and two
points may not read the same object (the editor marks the second row). The
schema is `bacnetPointsSchema` in `packages/shared/src/ingest-bacnet.ts`; the
editor runs the same check on each row as the API does.

## The traps

1. **Device instance is not object instance.** The device instance names the
   controller (the Device object, set on the RTU when you bind). Object instances
   name the points. 4,194,303 is the wildcard and is refused as an instance.
2. **Object instances count per type.** Read both the type and the number from the
   points list. Mixing up an input and a value object with the same number reads
   the neighbouring quantity.
3. **Binary and multi-state values.** A binary object reads 1 for `active` and 0
   for `inactive`; map polarity in the asset point, not with `scale`. A
   multi-state value is a **state number starting at 1**, not its text; a value
   below 1 is stored as not good. Look the state texts up in the controller.
4. **Scale and units.** The analog value arrives in the object's engineering unit,
   not the unit a front end may show. A controller in °F feeding a point in °C
   needs `scale: 0.5556` and an offset that you work out; confirm against the
   device's own display. `unit` changes nothing.
5. **Quality.** A point whose `status-flags` shows `fault` or `out-of-service`, or
   whose read fails, is emitted as `{ value: 0, good: false }`. `in-alarm` and
   `overridden` do **not** mark it bad. **Do not set `accept_bad` on a BACnet
   point:** the `0` is a placeholder and would be stored as a reading.
6. **COV only helps a changing value.** A controller notifies when a value moves
   by more than the object's COV increment, so small changes arrive with the next
   poll, not as a notification. Every poll reads every mapped point either way.
7. **A device with a small subscription table** refuses more subscriptions than it
   holds ("no space"). Lower the RTU's COV subscription cap (default 32; 0 is poll
   only); the unsubscribed points are still read by every poll.
8. **256 points per device.** There is no way in v1 to read more than 256 objects
   of one device through one RTU. Choose the points you need.
9. **Several devices behind one address** (an MS/TP router) are not supported in
   v1: one address, one device instance.

## `sourceKey` and the asset template

Use the **point keys of the stock asset template** the device will feed, so that
mapping needs no hand work (as ADR 0141 decision 16 does for Modbus). A point is
**read only if its `source_data_key` equals a profile point's `sourceKey`**: set
`source_data_key` on each asset point you want, or map it in the asset mapping
step. A point that no asset point maps is not read by the cloud host, and the
edge export writes only the mapped points ([`edge-gateway.md`](./edge-gateway.md)).

## Versions and `verified`

- **A saved version is never edited.** Every save is a new row at the next
  `version`; the database refuses UPDATE and DELETE on the table for the
  application roles (ADR 0141 Amendment 2 (b), ADR 0143 decision 12). A bound
  RTU's `{ code, version }` therefore always names what was copied. A save must
  start from the newest version, or it is refused (409). A save that names the
  other protocol than the row's is refused (400) and writes nothing.
- **An edit or a copy sets `verified: false`.** Only a stock file can carry
  `true`, and only after a real device has been read against it (ADR 0143
  decision 18). A copy takes a new `code`, version 1. **Nothing in the product
  sets `verified` to `true`.**
- **A bound RTU keeps what it copied.** Editing a profile does not change an RTU
  already bound to an older version; re-binding does. The host picks the change up
  at its next reload (`device-config-changed`).
- A profile has `vendor`, `model` and `source: { document, revision, pages }`.
  For a site-programmed controller, fill `vendor` and `model` with the
  controller's maker and model, and `source` with the points list or the
  integrator's export: its name, its date as `revision`, and the pages it covers.

## Stock profiles: only a demo

**There are no vendor stock profiles** (ADR 0143 Q8): an object map is set by the
site, so a model profile is rarely true across sites. One demo ships:

| Code | Device | Points |
|---|---|---|
| `bacserv-demo` | The local simulator (`bacserv` from bacnet-stack 1.7.0, device instance 1234; [`local-setup.md`](./local-setup.md)) | 9: instance 1 of each object type; `packages/shared/src/device-profiles/bacnet/bacserv-demo.json` |

It is `verified: false` and is never flipped to `true`. On the Device Profiles tab,
**Import** copies it into the
organization's own rows; if the organization already holds the code, the import is
saved as the next version, and the screen asks first.

## Writing your own, step by step

1. Get the site's points list and the controller's address, port and **Device
   instance**. Note the document name, its date and its pages.
2. For each value you need, note the object type, the object instance, the unit
   and the engineering unit you want. Work out `scale` and `offset` for an analog
   point (trap 4).
3. Choose the `sourceKey` from the asset template's point keys.
4. Create the profile on the Device Profiles tab: choose **BACnet/IP**, then one
   row per point. The same checks as the API run on each row.
5. Bind a test RTU on the RTUs page (host, port, device instance, profile). Set
   the RTU's and the organization's ingest on. Within one reload the host plans
   the endpoint `bacnet://<host>:<port>`; a skip reason of
   `bacnet-host-not-allowed` means the host is not on `BACNET_HOSTS`.
6. Compare **several** values against the controller's own display or the site's
   front end. A wrong object type or instance shows as the neighbouring quantity;
   `bacnet device identity not confirmed` in the log means the device instance is
   wrong or the controller does not answer the wildcard read. Save a corrected
   version (a new row) and bind again until they match.
7. `verified` stays `false` in the product. It becomes `true` only in a stock
   file, by a code change, after the real-device read.
