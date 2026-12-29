import { z } from "zod";

const label = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u);
const phase = z.enum([
  "working",
  "thinking",
  "reading",
  "editing",
  "tools",
  "compacting",
  "delegating",
  "testing",
  "searching",
]);
const helper = z.strictObject({
  key: label(48),
  name: label(100).optional(),
  phase: phase.optional(),
});
function uniqueKeys(rows: readonly { key: string }[]) {
  return new Set(rows.map((row) => row.key)).size === rows.length;
}
const session = z
  .strictObject({
    key: label(48),
    name: label(100).optional(),
    phase: phase.optional(),
    project: label(100).optional(),
    startedAt: z.number().int().nonnegative().optional(),
    subagents: z.number().int().min(0).max(10000),
    helpers: z.array(helper).max(8).refine(uniqueKeys).optional(),
    returned: z
      .array(
        z.strictObject({
          key: label(48),
          name: label(100).optional(),
          outcome: z.enum(["idle", "failed"]),
        }),
      )
      .max(8)
      .refine(uniqueKeys)
      .optional(),
  })
  .refine((row) => (row.helpers?.length ?? 0) <= row.subagents);
export type WorkSession = z.infer<typeof session>;

export const reportSchema = z
  .strictObject({
    machine: label(48),
    state: z.enum(["idle", "working", "waiting", "error", "sleeping"]),
    activity: label(100).optional(),
    active: z.number().int().min(0).max(10000).optional(),
    answered: z
      .array(z.strictObject({ key: label(48), name: label(100).optional() }))
      .max(8)
      .refine(uniqueKeys)
      .optional(),
    sessions: z.array(session).max(100).refine(uniqueKeys).optional(),
  })
  .refine(
    ({ sessions, active, state }) =>
      !sessions ||
      ((active === undefined || active === sessions.length) &&
        (state === "working") === sessions.length > 0),
    "Session list must match state and active count",
  );
export type Report = z.infer<typeof reportSchema>;
export type Machine = Report & { lastSeen: number; online: boolean };

// Aggregate displays and transient alerts have one 100-character label.
// The session gives way first; only an extreme project name is shortened as well.
export function sessionTitle({ project, name }: Pick<WorkSession, "project" | "name">) {
  if (!project || !name) {
    return name || project;
  }
  const suffix = shorten(project, Math.max(40, 97 - name.length));
  return `${shorten(name, 97 - suffix.length)} (${suffix})`;
}

const shorten = (text: string, limit: number) =>
  text.length <= limit
    ? text
    : text
        .slice(0, limit - 1)
        .replace(/[\uD800-\uDBFF]$/u, "")
        .trimEnd() + "…";
