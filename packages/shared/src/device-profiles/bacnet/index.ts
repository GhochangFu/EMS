import { type BacnetDeviceProfile, bacnetDeviceProfileSchema } from "../../ingest-bacnet";
import bacservDemo from "./bacserv-demo.json";

/**
 * The stock BACnet device profiles (ADR 0143 decision 14, `F1.3`).
 *
 * One, for the simulator's device only (`bacserv-demo.json`, plan PR 10 and
 * ruling P3: every object `bacserv` exposes, within the 256-point bound),
 * shipped with `verified: false` and labelled as a demo: a BACnet
 * controller's object map is set by whoever programs it, so a vendor-model
 * profile is rarely true across sites. An organization imports a stock
 * profile as a copy into its own rows; no row is shared.
 *
 * `stock-profiles.spec.ts` validates every entry; the
 * parse below also means a malformed file fails at import rather than
 * reaching an organization.
 */
const STOCK_FILES: readonly unknown[] = [bacservDemo];

export const STOCK_BACNET_PROFILES: readonly BacnetDeviceProfile[] = STOCK_FILES.map((file) =>
  bacnetDeviceProfileSchema.parse(file),
);
