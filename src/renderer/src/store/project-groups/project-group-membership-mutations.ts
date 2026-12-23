import type { StateCreator } from 'zustand'
import type { AppState } from '../types'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'
import {
  applyProjectGroupMembershipOverrideToRepo,
  projectGroupMembershipOverrideKey,
  removeProjectGroupMembershipOverridesForGroups,
  upsertProjectGroupMembershipOverride
} from '../../../../shared/project/groups/project-group-membership-overrides'
import {
  getNextProjectGroupOrder,
  getProjectGroupSubtreeIds
} from '../../../../shared/project/groups/project-groups'
import { isSameRepoRow } from '../repos/repo-host-identity'
import { applyProjectGroupDeleteCascade } from './project-group-removal-state'
import { catalogOwnsHost } from './project-group-owner-routing'

type SetState = Parameters<StateCreator<AppState>>[0]
type GetState = Parameters<StateCreator<AppState>>[1]

export function moveProjectToCrossHostGroup(args: {
  set: SetState
  get: GetState
  repo: Repo
  repoHostId: ExecutionHostId
  groupId: string
  order?: number
}): void {
  const { set, get, repo, repoHostId, groupId } = args
  // Why: a cross-host group lives on its owner's store; keep this project's membership as sidebar metadata only.
  const effectiveOrder =
    typeof args.order === 'number' && Number.isFinite(args.order)
      ? args.order
      : getNextProjectGroupOrder(get().repos, groupId)
  const nextOverrides = upsertProjectGroupMembershipOverride(
    get().projectGroupMembershipOverrides,
    { hostId: repoHostId, repoId: repo.id, groupId, order: effectiveOrder }
  )
  const override = nextOverrides.find(
    (candidate) => candidate.hostId === repoHostId && candidate.repoId === repo.id
  )
  get().setProjectGroupMembershipOverrides(nextOverrides)
  set((s) => ({
    repos: s.repos.map((candidate) =>
      isSameRepoRow(candidate, repo)
        ? applyProjectGroupMembershipOverrideToRepo(candidate, override)
        : candidate
    ),
    folderWorkspacePathStatuses: {}
  }))
}

export function deleteProjectGroupWithMemberships(args: {
  set: SetState
  get: GetState
  groupId: string
  ownerHostId: ExecutionHostId | null
}): void {
  const { set, get, groupId, ownerHostId } = args
  const groups = get().projectGroups
  const deletedGroupIds = getProjectGroupSubtreeIds(
    groups.filter(
      (group) => !ownerHostId || catalogOwnsHost(ownerHostId, getRepoExecutionHostId(group))
    ),
    groupId
  )
  const overrides = get().projectGroupMembershipOverrides ?? []
  const affectedKeys = new Set(
    overrides
      .filter((override) => override.groupId && deletedGroupIds.has(override.groupId))
      .map((override) => projectGroupMembershipOverrideKey(override.hostId, override.repoId))
  )
  const nextOverrides = removeProjectGroupMembershipOverridesForGroups(overrides, deletedGroupIds)
  if (nextOverrides.length !== overrides.length) {
    get().setProjectGroupMembershipOverrides(nextOverrides)
  }
  set((s) => {
    const cascaded = applyProjectGroupDeleteCascade(s, groupId, ownerHostId)
    return {
      ...cascaded,
      repos: cascaded.repos.map((repo) => {
        if (
          !affectedKeys.has(
            projectGroupMembershipOverrideKey(getRepoExecutionHostId(repo), repo.id)
          )
        ) {
          return repo
        }
        if (!repo.projectGroupId || !deletedGroupIds.has(repo.projectGroupId)) {
          return repo
        }
        const { projectGroupOrder: _projectGroupOrder, ...rest } = repo
        return { ...rest, projectGroupId: null }
      })
    }
  })
}
