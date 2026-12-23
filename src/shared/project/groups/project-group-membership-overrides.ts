import {
  getRepoExecutionHostId,
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../execution-host/execution-host'
import type { Repo } from '../../repository/repo-types'

/** Client-local sidebar grouping for a project whose host cannot store the group (e.g. cross-host groups). */
export type ProjectGroupMembershipOverride = {
  hostId: ExecutionHostId
  repoId: string
  /** null keeps the project locally ungrouped even when its host row belongs to a group. */
  groupId: string | null
  order?: number
}

export function projectGroupMembershipOverrideKey(hostId: string, repoId: string): string {
  return `${hostId}\0${repoId}`
}

export function normalizeProjectGroupMembershipOverrides(
  value: unknown
): ProjectGroupMembershipOverride[] {
  if (!Array.isArray(value)) {
    return []
  }
  const byKey = new Map<string, ProjectGroupMembershipOverride>()
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') {
      continue
    }
    const raw = candidate as {
      hostId?: unknown
      repoId?: unknown
      groupId?: unknown
      order?: unknown
    }
    const hostId = typeof raw.hostId === 'string' ? normalizeExecutionHostId(raw.hostId) : null
    const repoId = typeof raw.repoId === 'string' ? raw.repoId.trim() : ''
    const rawGroupId = raw.groupId
    const groupId =
      rawGroupId === null
        ? null
        : typeof rawGroupId === 'string' && rawGroupId.trim().length > 0
          ? rawGroupId.trim()
          : undefined
    if (!hostId || !repoId || groupId === undefined) {
      continue
    }
    const order =
      typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : undefined
    byKey.set(projectGroupMembershipOverrideKey(hostId, repoId), {
      hostId,
      repoId,
      groupId,
      ...(order !== undefined ? { order } : {})
    })
  }
  return [...byKey.values()]
}

export function upsertProjectGroupMembershipOverride(
  overrides: readonly ProjectGroupMembershipOverride[],
  entry: ProjectGroupMembershipOverride
): ProjectGroupMembershipOverride[] {
  const normalized = normalizeProjectGroupMembershipOverrides(overrides)
  const key = projectGroupMembershipOverrideKey(entry.hostId, entry.repoId)
  const next = { ...entry }
  const existing = normalized.find(
    (candidate) => projectGroupMembershipOverrideKey(candidate.hostId, candidate.repoId) === key
  )
  if (existing && existing.groupId === next.groupId && existing.order === next.order) {
    return [...overrides]
  }
  const byKey = new Map(
    normalized.map((candidate) => [
      projectGroupMembershipOverrideKey(candidate.hostId, candidate.repoId),
      candidate
    ])
  )
  byKey.set(key, next)
  return [...byKey.values()]
}

export function removeProjectGroupMembershipOverride(
  overrides: readonly ProjectGroupMembershipOverride[],
  hostId: string,
  repoId: string
): ProjectGroupMembershipOverride[] {
  const key = projectGroupMembershipOverrideKey(hostId, repoId)
  const normalized = normalizeProjectGroupMembershipOverrides(overrides)
  return normalized.filter(
    (candidate) => projectGroupMembershipOverrideKey(candidate.hostId, candidate.repoId) !== key
  )
}

export function removeProjectGroupMembershipOverridesForGroups(
  overrides: readonly ProjectGroupMembershipOverride[],
  groupIds: ReadonlySet<string>
): ProjectGroupMembershipOverride[] {
  return normalizeProjectGroupMembershipOverrides(overrides).filter(
    (candidate) => candidate.groupId === null || !groupIds.has(candidate.groupId)
  )
}

export function findProjectGroupMembershipOverride(
  overrides: readonly ProjectGroupMembershipOverride[] | undefined,
  hostId: string,
  repoId: string
): ProjectGroupMembershipOverride | undefined {
  if (!overrides || overrides.length === 0) {
    return undefined
  }
  const key = projectGroupMembershipOverrideKey(hostId, repoId)
  return overrides.find(
    (candidate) => projectGroupMembershipOverrideKey(candidate.hostId, candidate.repoId) === key
  )
}

export function applyProjectGroupMembershipOverrideToRepo(
  repo: Repo,
  override: ProjectGroupMembershipOverride | undefined
): Repo {
  if (!override) {
    return repo
  }
  if (override.groupId === null) {
    if ((repo.projectGroupId ?? null) === null && repo.projectGroupOrder === undefined) {
      return repo
    }
    const { projectGroupOrder: _projectGroupOrder, ...rest } = repo
    return { ...rest, projectGroupId: null }
  }
  if (override.order !== undefined) {
    if (repo.projectGroupId === override.groupId && repo.projectGroupOrder === override.order) {
      return repo
    }
    return { ...repo, projectGroupId: override.groupId, projectGroupOrder: override.order }
  }
  if (repo.projectGroupId === override.groupId) {
    return repo
  }
  const { projectGroupOrder: _projectGroupOrder, ...rest } = repo
  return { ...rest, projectGroupId: override.groupId }
}

export function withProjectGroupMembershipOverride(
  repo: Repo,
  overrides: readonly ProjectGroupMembershipOverride[] | undefined,
  hostId: string,
  repoId: string
): Repo {
  return applyProjectGroupMembershipOverrideToRepo(
    repo,
    findProjectGroupMembershipOverride(overrides, hostId, repoId)
  )
}

export function applyProjectGroupMembershipOverrides(
  repos: readonly Repo[],
  overrides: readonly ProjectGroupMembershipOverride[] | undefined
): readonly Repo[] {
  if (!overrides || overrides.length === 0) {
    return repos
  }
  const byKey = new Map(
    overrides.map((override) => [
      projectGroupMembershipOverrideKey(override.hostId, override.repoId),
      override
    ])
  )
  let changed = false
  const next = repos.map((repo) => {
    const override = byKey.get(
      projectGroupMembershipOverrideKey(getRepoExecutionHostId(repo), repo.id)
    )
    const patched = applyProjectGroupMembershipOverrideToRepo(repo, override)
    if (patched !== repo) {
      changed = true
    }
    return patched
  })
  return changed ? next : repos
}
