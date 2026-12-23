import { getRepoExecutionHostId, type ExecutionHostId } from '../../execution-host/execution-host'
import type { Repo } from '../../repository/repo-types'
import type { ProjectGroup } from './project-group-types'
import { getDistinctProjectGroups, getProjectGroupSubtreeIds } from './project-groups'

type CoordinatorGroup = Pick<ProjectGroup, 'id' | 'name' | 'parentGroupId'>
type CoordinatorRepo = Pick<
  Repo,
  'id' | 'displayName' | 'path' | 'connectionId' | 'executionHostId'
> & {
  projectGroupId?: string | null
}

export function getProjectGroupMemberRepos<T extends CoordinatorRepo>(
  repos: readonly T[],
  projectGroups: readonly CoordinatorGroup[],
  groupId: string
): T[] {
  const subtreeIds = getProjectGroupSubtreeIds(getDistinctProjectGroups(projectGroups), groupId)
  return repos.filter((repo) => {
    const membership = repo.projectGroupId ?? null
    return membership !== null && subtreeIds.has(membership)
  })
}

export function buildProjectGroupCoordinatorPrompt(args: {
  group: Pick<ProjectGroup, 'id' | 'name'>
  repos: readonly CoordinatorRepo[]
  hostLabelOf?: (hostId: ExecutionHostId) => string | undefined
}): string {
  const lines: string[] = [
    `You are the coordinator for the Orca project group "${args.group.name}".`,
    'Coordinate the projects in this group and delegate work to workers on the machine each project runs on.',
    '',
    'Projects in this group:'
  ]
  if (args.repos.length === 0) {
    lines.push('- (No projects are currently in this group.)')
  }
  for (const repo of args.repos) {
    const hostId = getRepoExecutionHostId(repo)
    const hostLabel = args.hostLabelOf?.(hostId)
    lines.push(
      `- ${repo.displayName}`,
      `  project id: ${repo.id}`,
      `  repo id: ${repo.id}`,
      `  host: ${hostLabel ? `${hostLabel} (${hostId})` : hostId}`,
      `  path: ${repo.path}`
    )
  }
  lines.push(
    '',
    'Routing:',
    '- Treat each project host as the machine where its work must run.',
    '- Use `orca orchestration` (run-create, task-create, worker-start, check) to split work into tasks and start workers.',
    '- Before starting a worker, confirm the target with `orca host list --json` and `orca project setups --environment <environment-id> --json`, matching by project id or repo id.',
    '- For a paired server pass `worker-start --on <environment>`; for this computer omit `--on`.',
    '- For a new workspace pass `--repo id:<repoId>` with `--worktree new-top-level`; to reuse an existing workspace use its worktree selector without `--repo`.',
    '- Start one task per unit of work, name the target project and host in the task spec, and report each result back here.',
    '',
    'Boundaries:',
    '- Only coordinate work the user explicitly gives you in this conversation. Do not claim, reply to, modify, or automate Orca Bots items, bot chats, bot home folders under ~/.orca/bots, or automations owned by bots or other runs.',
    '- Project groups are sidebar organization only: never move project folders, change repository paths, or alter git worktree lineage.'
  )
  return lines.join('\n')
}
