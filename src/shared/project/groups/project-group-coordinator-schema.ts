import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const boundedText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !/\p{Cc}/u.test(value),
      'Project group coordinator text cannot contain control characters'
    )

const boundedPath = lazyZodSchema(() =>
  z
    .string()
    .min(1)
    .max(2048)
    .refine((value) => !/[\p{Cc}]/u.test(value), 'Path cannot contain control characters')
)

/** One project listed in a group coordinator's context. */
export const ProjectGroupCoordinatorProjectSchema = lazyZodSchema(() =>
  z.object({
    id: boundedText(256),
    displayName: boundedText(256),
    path: boundedPath,
    hostId: boundedText(256),
    hostLabel: boundedText(128).optional(),
    kind: z.enum(['git', 'folder']).optional()
  })
)

/** Snapshot of a project group's name and projects, written into a coordinator bot's home. */
export const ProjectGroupCoordinatorContextSchema = lazyZodSchema(() =>
  z.object({
    groupId: boundedText(256),
    groupName: boundedText(128),
    projects: z.array(ProjectGroupCoordinatorProjectSchema).max(500)
  })
)

export type ProjectGroupCoordinatorProject = z.infer<typeof ProjectGroupCoordinatorProjectSchema>
export type ProjectGroupCoordinatorContext = z.infer<typeof ProjectGroupCoordinatorContextSchema>
