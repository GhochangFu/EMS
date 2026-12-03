/**
 * The protocols a device profile can describe (ADR 0143 decision 12, `F1.3`).
 *
 * `bms.device_profiles.protocol` is constrained to exactly this list by
 * `device_profiles_protocol_check` (migration `0165`);
 * `tests/f1.3-device-profiles-protocol.test.ts` pins the SQL list equal to this
 * one. A leaf module: it imports nothing from this package. Plan PR 5 adds the
 * shared profile parts (code class, source, reference) beside it.
 */
export const DEVICE_PROFILE_PROTOCOLS = ["modbus_tcp", "bacnet"] as const;

export type DeviceProfileProtocol = (typeof DEVICE_PROFILE_PROTOCOLS)[number];
