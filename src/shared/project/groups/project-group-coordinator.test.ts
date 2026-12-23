import { describe, expect, it } from 'vitest'
import type { Repo } from '../../repository/repo-types'
import { proposalCreateParams } from '../../bots/bot-proposal'
import {
  buildProjectGroupCoordinatorContext,
  getProjectGroupMemberRepos,
  mergeProjectGroupCoordinatorSoulSection,
  projectGroupCoordinatorBotName,
  removeProjectGroupCoordinatorSoulSection,
  renderProjectGroupCoordinatorFile,
  renderProjectGroupCoordinatorSection,
  renderProjectGroupCoordinatorSoul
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
    const section = renderProjectGroupCoordinatorSection(context)
    expect(section).toContain('project id: `api`')
    expect(section).toContain('host: `runtime:server` (Server)')
    expect(section).toContain('orca orchestration')
    expect(section).toContain('~/.orca/bots')
    expect(section).not.toContain('unrelated')
    expect(projectGroupCoordinatorBotName('Group root')).toBe('Group root coordinator')
  })

  it('creates a coordinator SOUL and rewrites only its marked section on later changes', () => {
    const context = buildProjectGroupCoordinatorContext({
      group: group('root', 'Group root'),
      projectGroups: [group('root', 'Group root')],
      repos: [repo('api', 'local', 'root')]
    })
    const soul = renderProjectGroupCoordinatorSoul('Root coordinator', undefined, context)
    expect(soul).toContain('# Root coordinator')
    expect(soul).toContain('project id: `api`')
    const ownerEdited = `${soul.trimEnd()}\n\n## Owner notes\n\nKeep this line.\n`
    const renamed = { ...context, groupName: 'Renamed group' }
    const synced = mergeProjectGroupCoordinatorSoulSection(ownerEdited, renamed, {
      ensureBlock: true
    })
    expect(synced).toContain('Renamed group')
    expect(synced).toContain('## Owner notes\n\nKeep this line.')
    expect(removeProjectGroupCoordinatorSoulSection(synced)).toBe(
      '# Root coordinator\n\nCoordinates the "Group root" project group and delegates work across its projects and machines.\n\n## Owner notes\n\nKeep this line.\n'
    )
    expect(renderProjectGroupCoordinatorFile(renamed)).toContain('Renamed group')
    expect(renderProjectGroupCoordinatorFile(null)).toContain('No project group is currently bound')
  })

  it('passes a coordinator context through native bot proposal creation without putting it in the SOUL seed', () => {
    const context = buildProjectGroupCoordinatorContext({
      group: group('root', 'Group root'),
      projectGroups: [group('root', 'Group root')],
      repos: [repo('api', 'local', 'root')]
    })
    const params = proposalCreateParams(
      { name: 'Root coordinator', purpose: 'Coordinates Group root.', coordinatorContext: context },
      'claude',
      { templatePackages: false }
    )
    expect(params.coordinatorContext).toEqual(context)
    expect(params.seed).toEqual({ purpose: 'Coordinates Group root.' })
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
    const context = buildProjectGroupCoordinatorContext({
      group: group('root', 'Group root'),
      projectGroups: [group('root', 'Group root')],
      repos: []
    })
    const ownerSoul = '# Existing bot\n\nHand-written only.\n'
    expect(
      mergeProjectGroupCoordinatorSoulSection(ownerSoul, context, { ensureBlock: false })
    ).toBe(ownerSoul)
    expect(
      mergeProjectGroupCoordinatorSoulSection(ownerSoul, context, { ensureBlock: true })
    ).toContain('<!-- orca:project-group-coordinator:start -->')
  })
})
