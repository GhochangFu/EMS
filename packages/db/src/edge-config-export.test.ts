import { describe, it } from "vitest";

import {
  runABacnetEndpointParsesAndCarriesMappedPointsOnly,
  runABacnetRtuNotExportedIsListed,
  runAModbusExportIsByteEqualToBefore,
  runAnRtuNotExportedIsListed,
  runBacnetRtusOnOneHostAndPortShareOneEndpoint,
  runNothingToExportIsNoFile,
  runOneEndpointPerHostAndPort,
  runOnlyMappedRegistersAndNoSourceKeys,
  runTheArgumentsAreStrict,
  runTheBacnetIntervalFallsBackToTheBacnetDefault,
  runTheFileIsOwnerOnlyAndNotOverwritten,
  runTheFileParsesThroughEverySchema,
  runTheIntervalIsTheResolvedValue,
} from "./edge-config-export.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.2 — the edge export (ADR 0141 decision 17, Amendment 1 (d))", () => {
  it("E1 — the file parses through edgeConfigFileSchema and the adapter's schemas", () => runTheFileParsesThroughEverySchema());
  it("E2 — RTUs on one host:port share one endpoint", () => runOneEndpointPerHostAndPort());
  it("E3 — pollIntervalMs is the resolved value", () => runTheIntervalIsTheResolvedValue());
  it("E4 — only mapped registers, and no sourceKeys key", () => runOnlyMappedRegistersAndNoSourceKeys());
  it("E5 — an RTU not exported is listed with its reason", () => runAnRtuNotExportedIsListed());
  it("E6 — nothing to export is no file", () => runNothingToExportIsNoFile());
  it("E7 — the CLI arguments are strict", () => runTheArgumentsAreStrict());
  it("E8 — the file is owner-only and not overwritten without --force", () => runTheFileIsOwnerOnlyAndNotOverwritten());
});

/** `F1.3` (ADR 0143 decision 17, Amendments 1 (a), 2 (b); plan T9.5, builder call C20). */
describe("F1.3 — the edge export carries BACnet endpoints", () => {
  it("E9 — a Modbus-only export is byte-equal to before", () => runAModbusExportIsByteEqualToBefore());
  it("E10 — a BACnet endpoint parses and carries mapped points only", () => runABacnetEndpointParsesAndCarriesMappedPointsOnly());
  it("E11 — BACnet RTUs on one host:port share one endpoint; Modbus endpoints first", () =>
    runBacnetRtusOnOneHostAndPortShareOneEndpoint());
  it("E12 — the BACnet interval falls back to the BACnet adapter's 60 s", () => runTheBacnetIntervalFallsBackToTheBacnetDefault());
  it("E13 — a BACnet RTU not exported is listed, incl. differing endpoint settings", () => runABacnetRtuNotExportedIsListed());
});
