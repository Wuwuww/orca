import { describe, expect, it } from 'vitest'
import type { Repo } from '../../repository/repo-types'
import {
  applyProjectGroupMembershipOverrides,
  normalizeProjectGroupMembershipOverrides,
  removeProjectGroupMembershipOverride,
  removeProjectGroupMembershipOverridesForGroups,
  upsertProjectGroupMembershipOverride
} from './project-group-membership-overrides'

function repo(
  id: string,
  executionHostId: Repo['executionHostId'],
  projectGroupId?: string | null
): Repo {
  return {
    id,
    path: `/repos/${id}`,
    displayName: id,
    badgeColor: '#000',
    addedAt: 1,
    executionHostId,
    ...(projectGroupId !== undefined ? { projectGroupId, projectGroupOrder: 1 } : {})
  }
}

describe('project group membership overrides', () => {
  it('normalizes a persisted list and keeps the last entry per host-qualified repo', () => {
    expect(
      normalizeProjectGroupMembershipOverrides([
        { hostId: 'runtime:server', repoId: 'repo-a', groupId: 'group-1', order: 2 },
        { hostId: 'runtime:server', repoId: 'repo-a', groupId: 'group-2', order: 4 },
        { hostId: 'not-a-host', repoId: 'repo-b', groupId: 'group-1' },
        { hostId: 'local', repoId: 'repo-c', groupId: null }
      ])
    ).toEqual([
      { hostId: 'runtime:server', repoId: 'repo-a', groupId: 'group-2', order: 4 },
      { hostId: 'local', repoId: 'repo-c', groupId: null }
    ])
  })

  it('applies membership by host and repo id without touching another host copy', () => {
    const local = repo('shared-id', 'local')
    const remote = repo('shared-id', 'runtime:server')
    const other = repo('repo-b', 'runtime:server', 'host-group')
    const applied = applyProjectGroupMembershipOverrides(
      [local, remote, other],
      [
        { hostId: 'runtime:server', repoId: 'shared-id', groupId: 'group-local', order: 5 },
        { hostId: 'runtime:server', repoId: 'repo-b', groupId: null }
      ]
    )
    expect(applied[0]).toBe(local)
    expect(applied[1]).toMatchObject({
      projectGroupId: 'group-local',
      projectGroupOrder: 5
    })
    expect(applied[2]).toMatchObject({ projectGroupId: null })
    expect(applied[2].projectGroupOrder).toBeUndefined()
  })

  it('keeps override edits idempotent and drops memberships of deleted groups', () => {
    const entry = { hostId: 'runtime:server' as const, repoId: 'repo-a', groupId: 'group-1' }
    const first = upsertProjectGroupMembershipOverride([], entry)
    expect(upsertProjectGroupMembershipOverride(first, entry)).toHaveLength(1)
    const second = upsertProjectGroupMembershipOverride(first, {
      ...entry,
      groupId: 'group-2',
      order: 9
    })
    expect(second).toEqual([{ ...entry, groupId: 'group-2', order: 9 }])
    expect(removeProjectGroupMembershipOverride(first, 'runtime:server', 'repo-a')).toEqual([])
    expect(
      removeProjectGroupMembershipOverridesForGroups(
        [
          ...second,
          { hostId: 'local', repoId: 'repo-c', groupId: null },
          { hostId: 'local', repoId: 'repo-d', groupId: 'group-1' }
        ],
        new Set(['group-1', 'group-2'])
      )
    ).toEqual([{ hostId: 'local', repoId: 'repo-c', groupId: null }])
  })
})
