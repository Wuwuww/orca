import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import type { ProjectGroupCoordinatorContext } from '../../shared/project/groups/project-group-coordinator-schema'
import { writeBotHome, localBotHomeFilesystem as fs } from './bot-home'
import { writeProjectGroupCoordinatorHome } from './bot-project-group-coordinator'

function makeBot(): Bot {
  return {
    id: 'bot-coordinator',
    name: 'Group coordinator',
    hostId: 'local',
    folder: 'group-coordinator',
    folderWorkspaceId: 'fw-1',
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    chatSessionId: null,
    linear: null,
    github: null,
    createdAt: 1,
    updatedAt: 1
  }
}

function context(groupName: string): ProjectGroupCoordinatorContext {
  return {
    groupId: 'group-1',
    groupName,
    projects: [
      {
        id: 'repo-a',
        displayName: 'API',
        path: '/repos/api',
        hostId: 'local'
      }
    ]
  }
}

describe('project group coordinator bot home', () => {
  let root: string
  let folder: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'orca-coordinator-home-'))
    folder = join(root, 'group-coordinator')
    await writeBotHome(fs, folder, makeBot())
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('writes the managed context section and file while keeping the owner SOUL text', async () => {
    await writeFile(join(folder, 'SOUL.md'), '# Group coordinator\n\nOwner note.\n')
    await writeProjectGroupCoordinatorHome({
      fs,
      folder,
      botId: 'bot-coordinator',
      context: context('Billing'),
      ensureSoulBlock: true
    })
    const soul = await readFile(join(folder, 'SOUL.md'), 'utf8')
    expect(soul).toContain('Owner note.')
    expect(soul).toContain('<!-- orca:project-group-coordinator:start -->')
    expect(soul).toContain('Billing')
    expect(soul).toContain('repo id: `repo-a`')
    expect(await readFile(join(folder, 'PROJECT-GROUP.md'), 'utf8')).toContain('Billing')

    await writeProjectGroupCoordinatorHome({
      fs,
      folder,
      botId: 'bot-coordinator',
      context: context('Billing v2')
    })
    const updated = await readFile(join(folder, 'SOUL.md'), 'utf8')
    expect(updated).toContain('Owner note.')
    expect(updated).toContain('Billing v2')
    expect(updated).not.toContain('Billing\n')
  })

  it('leaves user-edited SOUL alone when its markers were removed and clears them on unbind', async () => {
    await writeFile(join(folder, 'SOUL.md'), '# Custom\n\nUser replaced everything.\n')
    await writeProjectGroupCoordinatorHome({
      fs,
      folder,
      botId: 'bot-coordinator',
      context: context('Billing')
    })
    expect(await readFile(join(folder, 'SOUL.md'), 'utf8')).toBe(
      '# Custom\n\nUser replaced everything.\n'
    )
    expect(await readFile(join(folder, 'PROJECT-GROUP.md'), 'utf8')).toContain('Billing')

    await writeFile(
      join(folder, 'SOUL.md'),
      '# Custom\n\nUser text.\n\n<!-- orca:project-group-coordinator:start -->old<!-- orca:project-group-coordinator:end -->\n'
    )
    await writeProjectGroupCoordinatorHome({
      fs,
      folder,
      botId: 'bot-coordinator',
      context: null
    })
    expect(await readFile(join(folder, 'SOUL.md'), 'utf8')).toBe('# Custom\n\nUser text.\n')
    expect(await readFile(join(folder, 'PROJECT-GROUP.md'), 'utf8')).toContain(
      'No project group is currently bound'
    )
  })
})
