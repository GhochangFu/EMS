import type { MimicClassicDrawing } from "@bms/shared";
import { mimicClassicDrawingSchema } from "@bms/shared";

/**
 * `F4.427` / ADR 0145 (proposed) — a layout's stored classic drawing, re-checked on the way out (the
 * `orgSymbolsOf` rule). A document the contract refuses is dropped and `warn`ed by layout id only,
 * so the layout still draws its unit cards; the stored content never reaches a log line.
 */
export function classicOf(stored: unknown, layoutId: string, warn: (message: string) => void): MimicClassicDrawing | undefined {
  if (stored === null || stored === undefined) {
    return undefined;
  }
  const parsed = mimicClassicDrawingSchema.safeParse(stored);
  if (!parsed.success) {
    warn(`mimic layout ${layoutId}: classic drawing omitted, the stored document fails the contract`);
    return undefined;
  }
  return parsed.data;
}
