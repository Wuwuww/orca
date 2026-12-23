import { describe, expect, it } from 'vitest'
import type { Repo } from '../../repository/repo-types'
import {
  buildProjectGroupCoordinatorPrompt,
  getProjectGroupMemberRepos
} from './project-group-coordinator'
import type { ProjectGroup } from './project-group-types'

function group(id: string, parentGroupId: string | null = null): ProjectGroup {
  return {
    id,
    name: `Group ${id}`,
    parentPath: null,
    parentGroupId,
    createdFrom: 'manual',
    tabOrder: 0,
    isCollapsed: false,
    color: null,
    createdAt: 1,
    updatedAt: 1
  }
}

function repo(id: string, hostId: Repo['executionHostId'], projectGroupId: string): Repo {
  return {
    id,
    path: `/repos/${id}`,
    displayName: id,
    badgeColor: '#000',
    addedAt: 1,
    executionHostId: hostId,
    projectGroupId
  }
}

describe('project group coordinator', () => {
  it('lists nested group members with host routing and keeps bots work out of its scope', () => {
    const groups = [group('root'), group('child', 'root'), group('other')]
    const repos = [
      repo('api', 'local', 'root'),
      repo('web', 'runtime:server', 'child'),
      repo('unrelated', 'local', 'other')
    ]
    const members = getProjectGroupMemberRepos(repos, groups, 'root')
    expect(members.map((member) => member.id)).toEqual(['api', 'web'])
    const prompt = buildProjectGroupCoordinatorPrompt({
      group: { id: 'root', name: 'Group root' },
      repos: members,
      hostLabelOf: (hostId) => (hostId === 'runtime:server' ? 'Server' : undefined)
    })
    expect(prompt).toContain('project id: api')
    expect(prompt).toContain('host: Server (runtime:server)')
    expect(prompt).toContain('orca orchestration')
    expect(prompt).toContain('~/.orca/bots')
    expect(prompt).not.toContain('unrelated')
  })
})
