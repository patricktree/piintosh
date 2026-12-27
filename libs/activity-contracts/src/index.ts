import { z } from "zod";

const label = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u);
export const reportSchema = z.strictObject({
  machine: label(48),
  state: z.enum(["idle", "working", "waiting", "error", "sleeping"]),
  activity: label(100).optional(),
  active: z.number().int().min(0).max(10000).optional(),
});
export type Report = z.infer<typeof reportSchema>;
export type Machine = Report & { lastSeen: number; online: boolean };
