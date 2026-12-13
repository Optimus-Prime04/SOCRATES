import { UnifiedModuleSpecSchema, type UnifiedModuleSpec } from "@contracts/moduleSpec";
import projectileRaw from "@fixtures/projectile_motion.json";
import rcEmFieldRaw from "@fixtures/rc_em_field.json";
import enzymeKineticsRaw from "@fixtures/enzyme_kinetics.json";

export const CACHED_DEMO_PRESETS: UnifiedModuleSpec[] = [
  UnifiedModuleSpecSchema.parse(projectileRaw),
  UnifiedModuleSpecSchema.parse(rcEmFieldRaw),
  UnifiedModuleSpecSchema.parse(enzymeKineticsRaw),
];

export function getPresetById(moduleId: string): UnifiedModuleSpec | undefined {
  return CACHED_DEMO_PRESETS.find((preset) => preset.module_id === moduleId);
}
