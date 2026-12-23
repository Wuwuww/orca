import { getRepoExecutionHostId, type ExecutionHostId } from '../../execution-host/execution-host'
import type { Repo } from '../../repository/repo-types'
import type { ProjectGroup } from './project-group-types'
import { getDistinctProjectGroups, getProjectGroupSubtreeIds } from './project-groups'
import type {
  ProjectGroupCoordinatorContext,
  ProjectGroupCoordinatorProject
} from './project-group-coordinator-schema'

export type {
  ProjectGroupCoordinatorContext,
  ProjectGroupCoordinatorProject
} from './project-group-coordinator-schema'

export const PROJECT_GROUP_COORDINATOR_SECTION_START =
  '<!-- orca:project-group-coordinator:start -->'
export const PROJECT_GROUP_COORDINATOR_SECTION_END = '<!-- orca:project-group-coordinator:end -->'
export const PROJECT_GROUP_COORDINATOR_CONTEXT_FILE = 'PROJECT-GROUP.md'
export const PROJECT_GROUP_COORDINATOR_FILE_CLEARED =
  '# Project group\n\nNo project group is currently bound to this bot.\n'

const COORDINATOR_BOT_NAME_SUFFIX = ' coordinator'
const BOT_NAME_MAX_LENGTH = 64

export type CoordinatorContextRepo = Pick<
  Repo,
  'id' | 'displayName' | 'path' | 'connectionId' | 'executionHostId' | 'kind'
> & { projectGroupId?: string | null }

export function getProjectGroupMemberRepos<T extends CoordinatorContextRepo>(
  repos: readonly T[],
  projectGroups: readonly Pick<ProjectGroup, 'id' | 'name' | 'parentGroupId'>[],
  groupId: string
): T[] {
  const subtreeIds = getProjectGroupSubtreeIds(getDistinctProjectGroups(projectGroups), groupId)
  return repos.filter((repo) => {
    const membership = repo.projectGroupId ?? null
    return membership !== null && subtreeIds.has(membership)
  })
}

export function buildProjectGroupCoordinatorContext(args: {
  group: Pick<ProjectGroup, 'id' | 'name'>
  projectGroups: readonly Pick<ProjectGroup, 'id' | 'name' | 'parentGroupId'>[]
  repos: readonly CoordinatorContextRepo[]
  hostLabelOf?: (hostId: ExecutionHostId) => string | undefined
}): ProjectGroupCoordinatorContext {
  const projects = getProjectGroupMemberRepos(args.repos, args.projectGroups, args.group.id)
    .map((repo): ProjectGroupCoordinatorProject => {
      const hostId = getRepoExecutionHostId(repo)
      const hostLabel = args.hostLabelOf?.(hostId)?.trim()
      return {
        id: repo.id,
        displayName: repo.displayName.trim() || repo.id,
        path: repo.path,
        hostId,
        ...(hostLabel ? { hostLabel } : {}),
        ...(repo.kind ? { kind: repo.kind } : {})
      }
    })
    .sort(
      (left, right) =>
        left.displayName.localeCompare(right.displayName) ||
        left.hostId.localeCompare(right.hostId) ||
        left.id.localeCompare(right.id)
    )
  return {
    groupId: args.group.id,
    groupName: args.group.name.trim() || 'Project group',
    projects
  }
}

export function projectGroupCoordinatorContextSignature(
  context: ProjectGroupCoordinatorContext
): string {
  return JSON.stringify(context)
}

export function projectGroupCoordinatorBotName(groupName: string): string {
  const base = groupName.trim().replace(/\s+/g, ' ') || 'Project group'
  const room = BOT_NAME_MAX_LENGTH - COORDINATOR_BOT_NAME_SUFFIX.length
  return `${base.slice(0, room).trim()}${COORDINATOR_BOT_NAME_SUFFIX}`
}

export function projectGroupCoordinatorBotPurpose(groupName: string): string {
  return `Coordinates the "${groupName.trim() || 'project'}" project group and delegates work across its projects and machines.`
}

function code(text: string): string {
  return `\`${text.replaceAll('`', "'")}\``
}

function strong(text: string): string {
  return `**${text.replaceAll('*', '\\*').replaceAll('_', '\\_')}**`
}

export function renderProjectGroupCoordinatorSection(
  context: ProjectGroupCoordinatorContext
): string {
  const lines: string[] = [
    PROJECT_GROUP_COORDINATOR_SECTION_START,
    '## Project group coordinator',
    '',
    `You are the coordinator bot for the Orca project group ${strong(context.groupName)} (${code(context.groupId)}).`,
    'Coordinate this group only and delegate work to workers on the machine where each project runs.',
    '',
    '### Projects in this group',
    ''
  ]
  if (context.projects.length === 0) {
    lines.push('No projects are currently in this group.')
  } else {
    for (const project of context.projects) {
      const host = project.hostLabel
        ? `${code(project.hostId)} (${project.hostLabel})`
        : code(project.hostId)
      lines.push(
        `- ${strong(project.displayName)}`,
        `  - project id: ${code(project.id)}`,
        `  - repo id: ${code(project.id)}`,
        `  - host: ${host}`,
        `  - path: ${code(project.path)}`
      )
    }
  }
  lines.push(
    '',
    '### Routing across hosts',
    '',
    '- Each project host is the machine where that project runs. A remote path is on that host, never a local path here.',
    '- Before starting work, confirm the target with `orca host list --json` and `orca project setups --environment <environment-id> --json`, matching by project id or repo id.',
    '- Delegate code work with `orca orchestration` (`run-create`, `task-create`, `worker-start`, `check`). On a paired server pass `worker-start --on <environment>`; on this computer omit `--on`. For a new workspace pass `--repo id:<repoId>` with `--worktree new-top-level`; to reuse an existing workspace pass its worktree selector without `--repo`.',
    '- Only message another bot (`orca orchestration send --to bot:<name>`) when the owner asks for cross-bot coordination; respect that bot’s own home and work.',
    '',
    '### Boundaries',
    '',
    '- Coordinate only this project group and work the owner explicitly gives you. Do not claim, reply to, modify, or automate another bot’s chats, items, or automations.',
    '- Do not edit, move, or delete other bots’ home files under `~/.orca/bots`; only your own home is yours. Never copy secrets into this home or your MEMORY.md.',
    '- Project groups are sidebar organization only: never move project folders, change repository paths, or alter git worktree lineage.',
    '- Do not change files in a project unless the owner asks or a worker is dispatched to do that work.',
    PROJECT_GROUP_COORDINATOR_SECTION_END
  )
  return lines.join('\n')
}

export function renderProjectGroupCoordinatorSoul(
  name: string,
  purpose: string | undefined,
  context: ProjectGroupCoordinatorContext
): string {
  const purposeText =
    purpose?.trim().replace(/\s+/g, ' ') || projectGroupCoordinatorBotPurpose(context.groupName)
  return `# ${name}\n\n${purposeText}\n\n${renderProjectGroupCoordinatorSection(context)}\n`
}

export function renderProjectGroupCoordinatorFile(
  context: ProjectGroupCoordinatorContext | null
): string {
  if (!context) {
    return PROJECT_GROUP_COORDINATOR_FILE_CLEARED
  }
  return [
    `# Coordinating project group ${context.groupName}`,
    '',
    'This file is managed by Orca for the bound project group. Edit SOUL.md for the bot’s own personality; Orca preserves text outside its marked section there.',
    '',
    renderProjectGroupCoordinatorSection(context),
    ''
  ].join('\n')
}

/** Replaces only Orca's marked section, preserving every other byte of the owner's SOUL.md. */
export function mergeProjectGroupCoordinatorSoulSection(
  soul: string,
  context: ProjectGroupCoordinatorContext,
  options: { ensureBlock: boolean }
): string {
  const block = renderProjectGroupCoordinatorSection(context)
  const start = soul.indexOf(PROJECT_GROUP_COORDINATOR_SECTION_START)
  const end = start === -1 ? -1 : soul.indexOf(PROJECT_GROUP_COORDINATOR_SECTION_END, start)
  if (start !== -1) {
    if (end === -1) {
      return soul
    }
    const next = `${soul.slice(0, start)}${block}${soul.slice(end + PROJECT_GROUP_COORDINATOR_SECTION_END.length)}`
    return next === soul ? soul : next
  }
  if (!options.ensureBlock) {
    return soul
  }
  const prefix = soul.trimEnd()
  return prefix ? `${prefix}\n\n${block}\n` : `${block}\n`
}

/** Removes only Orca's marked section, preserving the owner's text around it. */
export function removeProjectGroupCoordinatorSoulSection(soul: string): string {
  const start = soul.indexOf(PROJECT_GROUP_COORDINATOR_SECTION_START)
  const end = start === -1 ? -1 : soul.indexOf(PROJECT_GROUP_COORDINATOR_SECTION_END, start)
  if (start === -1 || end === -1) {
    return soul
  }
  const before = soul.slice(0, start).trimEnd()
  const after = soul.slice(end + PROJECT_GROUP_COORDINATOR_SECTION_END.length).trimStart()
  const joined = before && after ? `${before}\n\n${after}` : before || after
  return joined && !joined.endsWith('\n') ? `${joined}\n` : joined
}
