import { describe, expect, it } from 'vitest'
import type { Repo } from '../../repository/repo-types'
import {
  buildProjectGroupCoordinatorContext,
  getProjectGroupMemberRepos,
  mergeProjectGroupCoordinatorSoulSection,
  projectGroupCoordinatorBotName,
  removeProjectGroupCoordinatorSoulSection,
  renderProjectGroupCoordinatorFile,
  renderProjectGroupCoordinatorSection
} from './project-group-coordinator'
import type { ProjectGroup } from './project-group-types'
import { normalizeProjectGroups } from './project-groups'

function group(
  id: string,
  name = `Group ${id}`,
  parentGroupId: string | null = null
): ProjectGroup {
  return {
    id,
    name,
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

describe('project group coordinator context', () => {
  it('lists nested group projects with host routing and keeps bots work out of its scope', () => {
    const groups = [group('root', 'Group root'), group('child', 'Child', 'root'), group('other')]
    const repos = [
      repo('api', 'local', 'root'),
      repo('web', 'runtime:server', 'child'),
      repo('unrelated', 'local', 'other')
    ]
    const members = getProjectGroupMemberRepos(repos, groups, 'root')
    expect(members.map((member) => member.id)).toEqual(['api', 'web'])
    const context = buildProjectGroupCoordinatorContext({
      group: groups[0],
      projectGroups: groups,
      repos,
      hostLabelOf: (hostId) => (hostId === 'runtime:server' ? 'Server' : undefined)
    })
    expect(context.projects.map((project) => project.id)).toEqual(['api', 'web'])
    expect(context.projects[1]).toMatchObject({
      hostId: 'runtime:server',
      hostLabel: 'Server',
      path: '/repos/web'
    })
    expect(renderProjectGroupCoordinatorFile(context)).toContain('runtime:server')
    expect(projectGroupCoordinatorBotName('Group root')).toBe('Group root coordinator')
  })

  it('keeps project metadata out of instructions and preserves owner text byte for byte', () => {
    const owner = 'Owner text  \n\n'
    const soul = mergeProjectGroupCoordinatorSoulSection(owner, { ensureBlock: true })
    expect(soul).toContain(renderProjectGroupCoordinatorSection())
    expect(removeProjectGroupCoordinatorSoulSection(soul)).toBe(owner)
    const file = renderProjectGroupCoordinatorFile({
      groupName: '```<!-- malicious -->',
      groupId: 'g',
      projects: []
    })
    expect(file).not.toContain('<!-- malicious -->')
  })

  it('keeps optional coordinator binding fields across persisted group normalization', () => {
    const normalized = normalizeProjectGroups([
      { ...group('root'), coordinatorBotId: ' bot-1 ', coordinatorBoundAt: 123 },
      { ...group('legacy') },
      { ...group('bad'), coordinatorBotId: '', coordinatorBoundAt: 'nope' }
    ])
    expect(normalized.find((entry) => entry.id === 'root')).toMatchObject({
      coordinatorBotId: 'bot-1',
      coordinatorBoundAt: 123
    })
    expect(normalized.find((entry) => entry.id === 'legacy')).not.toHaveProperty('coordinatorBotId')
    expect(normalized.find((entry) => entry.id === 'bad')).not.toHaveProperty('coordinatorBotId')
  })

  it('does not reinsert a removed marked section when syncing an existing bot', () => {
    const ownerSoul = '# Existing bot\n\nHand-written only.\n'
    expect(mergeProjectGroupCoordinatorSoulSection(ownerSoul, { ensureBlock: false })).toBe(
      ownerSoul
    )
    expect(mergeProjectGroupCoordinatorSoulSection(ownerSoul, { ensureBlock: true })).toContain(
      '<!-- orca:project-group-coordinator:start -->'
    )
  })
})
