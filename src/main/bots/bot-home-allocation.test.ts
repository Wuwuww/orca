import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import { localBotHomeFilesystem as fs } from './bot-home'
import { allocateBotHome, type HomeStore } from './bot-home-allocation'

type BotDraft = Omit<Bot, 'folder' | 'folderWorkspaceId'>

function draft(): BotDraft {
  return {
    id: 'coordinator-1',
    name: 'Group coordinator',
    hostId: 'local',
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

describe('allocateBotHome coordinator context', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'orca-coordinator-alloc-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('creates a native bot home whose seeded SOUL and context file carry the group projects', async () => {
    const botsGroup: ProjectGroup = {
      id: 'bots-group',
      name: 'Bots',
      parentPath: root,
      parentGroupId: null,
      createdFrom: 'manual',
      tabOrder: 0,
      isCollapsed: false,
      color: null,
      createdAt: 1,
      updatedAt: 1
    }
    const store = {
      getProjectGroups: () => [botsGroup],
      createProjectGroup: vi.fn()
    } as unknown as HomeStore
    const createFolderWorkspace = vi.fn(async () => ({ id: 'fw-1' }) as unknown as FolderWorkspace)
    const home = await allocateBotHome(
      { botsRoot: () => root, filesystem: fs, createFolderWorkspace },
      store,
      draft(),
      {
        name: 'Group coordinator',
        seed: { purpose: 'Coordinates the Billing project group.' },
        coordinatorContext: {
          groupId: 'group-1',
          groupName: 'Billing',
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
    )
    const path = join(root, home.folder)
    const soul = await readFile(join(path, 'SOUL.md'), 'utf8')
    expect(soul).toContain('Coordinates the Billing project group.')
    expect(soul).toContain('repo id: `repo-a`')
    expect(soul).toContain('orca orchestration')
    expect(await readFile(join(path, 'PROJECT-GROUP.md'), 'utf8')).toContain('Billing')
    expect(await readFile(join(path, 'MEMORY.md'), 'utf8')).toContain('# Memory')
    expect(createFolderWorkspace).toHaveBeenCalledWith(
      expect.objectContaining({
        projectGroupId: 'bots-group',
        agentLaunchMode: 'structured'
      })
    )
  })
})
