import { describe, it } from "vitest";

import {
  runABadBacnetBindBodyIsRefused,
  runTheBacnetBindBodyPasses,
  runTheBacnetBindIntervalIsTheSharedBound,
  runTheRtuDtoRequiresTheBacnetField,
} from "./rtu-bacnet.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — RTU BACnet bind contracts (ADR 0143, plan C19)", () => {
  it("BC1 — the bind body passes, the host is canonical, omitted fields stay omitted", () => runTheBacnetBindBodyPasses());
  it("BC2 — the bind interval is required and is the shared bound", () => runTheBacnetBindIntervalIsTheSharedBound());
  it("BC3 — a bad scalar, an IPv6 host, a point list or an extra key is refused", () => runABadBacnetBindBodyIsRefused());
  it("BC4 — the RTU DTO requires bacnet; the summary is not strict", () => runTheRtuDtoRequiresTheBacnetField());
});
