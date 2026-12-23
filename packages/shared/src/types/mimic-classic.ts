import type { z } from "zod";

import type * as Mim from "../contracts/mimic";
import type * as Mcl from "../contracts/mimic-classic";

/** `F4.427` / ADR 0145 (proposed) — the classic-SCADA drawing. */
export type MimicClassicDrawing = z.infer<typeof Mcl.mimicClassicDrawingSchema>;
export type MimicClassicItem = z.infer<typeof Mcl.mimicClassicItemSchema>;
export type MimicClassicEquipment = z.infer<typeof Mcl.mimicClassicEquipmentSchema>;
export type MimicClassicVessel = z.infer<typeof Mcl.mimicClassicVesselSchema>;
export type MimicClassicPlate = z.infer<typeof Mcl.mimicClassicPlateSchema>;
export type MimicClassicBreaker = z.infer<typeof Mcl.mimicClassicBreakerSchema>;
export type MimicClassicPlateRow = z.infer<typeof Mcl.mimicClassicPlateRowSchema>;
export type MimicClassicLampCode = z.infer<typeof Mcl.mimicClassicLampSchema>;
export type MimicClassicFlow = z.infer<typeof Mcl.mimicClassicFlowSchema>;
export type MimicClassicPipe = z.infer<typeof Mcl.mimicClassicPipeSchema>;
export type MimicClassicMedium = z.infer<typeof Mcl.mimicClassicMediumSchema>;
export type MimicClassicFluid = z.infer<typeof Mcl.mimicClassicFluidSchema>;
export type MimicClassicArt = z.infer<typeof Mcl.mimicClassicArtSchema>;
export type MimicClassicBinding = z.infer<typeof Mcl.mimicClassicBindingSchema>;
export type MimicClassicSignal = z.infer<typeof Mcl.mimicClassicSignalSchema>;
export type MimicClassicSource = z.infer<typeof Mcl.mimicClassicSourceSchema>;
export type MimicClassicPalette = z.infer<typeof Mcl.mimicClassicPaletteSchema>;

/** One open alarm of a shown asset, as the classic drawing marks it. */
export type MimicOpenAlarm = z.infer<typeof Mim.mimicOpenAlarmSchema>;
