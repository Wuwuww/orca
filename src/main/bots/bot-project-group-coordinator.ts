import { join } from 'node:path'
import type { BotControllerDependencies } from './bot-controller'
import { lstat } from 'node:fs/promises'
import type { BotHomeFilesystem } from './bot-home'
import { assertBotOwnsHome, botHomeFolder } from './bot-home'
import { requireBotStore, requireStoredBot } from './bot-controller-store'
import {
  PROJECT_GROUP_COORDINATOR_CONTEXT_FILE,
  mergeProjectGroupCoordinatorSoulSection,
  removeProjectGroupCoordinatorSoulSection,
  renderProjectGroupCoordinatorFile,
  type ProjectGroupCoordinatorContext
} from '../../shared/project/groups/project-group-coordinator'

/** Writes or clears the managed project-group coordinator context in a bot's home. */
export async function writeProjectGroupCoordinatorHome(args: {
  fs: BotHomeFilesystem
  folder: string
  botId: string
  context: ProjectGroupCoordinatorContext | null
  ensureSoulBlock?: boolean
}): Promise<boolean> {
  const { fs, folder, botId, context } = args
  await assertBotOwnsHome(fs, folder, botId)
  const filePath = join(folder, PROJECT_GROUP_COORDINATOR_CONTEXT_FILE)
  const soulPath = join(folder, 'SOUL.md')
  for (const path of [filePath, soulPath]) {
    const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        return null
      }
      throw error
    })
    if (info && !info.isFile()) {
      throw new Error('Expected a regular bot home file')
    }
  }
  const existingFile = await fs.readText(filePath)
  if (existingFile !== null && !existingFile.startsWith('<!-- orca:managed-project-group -->\n')) {
    throw new Error('PROJECT-GROUP.md belongs to the user')
  }
  const nextFile = `<!-- orca:managed-project-group -->\n${renderProjectGroupCoordinatorFile(context)}`
  let updated = false
  const soul = await fs.readText(soulPath)
  if (soul !== null) {
    const nextSoul = context
      ? mergeProjectGroupCoordinatorSoulSection(soul, {
          ensureBlock: args.ensureSoulBlock === true
        })
      : removeProjectGroupCoordinatorSoulSection(soul)
    if (nextSoul !== soul) {
      if (!(await fs.replaceText(soulPath, soul, nextSoul))) {
        throw new Error('SOUL.md changed during the update')
      }
      updated = true
    }
    try {
      if ((context || existingFile !== null) && existingFile !== nextFile) {
        const saved =
          existingFile === null
            ? await fs.writeText(filePath, nextFile, { exclusive: true })
            : await fs.replaceText(filePath, existingFile, nextFile)
        if (!saved) {
          throw new Error('PROJECT-GROUP.md changed during the update')
        }
        updated = true
      }
    } catch (error) {
      if (nextSoul !== soul) {
        await fs.replaceText(soulPath, nextSoul, soul)
      }
      throw error
    }
  } else if (context) {
    throw new Error('Missing SOUL.md')
  } else if (existingFile !== null && existingFile !== nextFile) {
    if (!(await fs.replaceText(filePath, existingFile, nextFile))) {
      throw new Error('PROJECT-GROUP.md changed during the update')
    }
    return true
  }
  return updated
}

export function writeBotProjectGroupCoordinatorContext(
  deps: BotControllerDependencies,
  botId: string,
  context: ProjectGroupCoordinatorContext | null,
  ensureSoulBlock = false
): Promise<boolean> {
  const store = requireBotStore(deps.getStore())
  const bot = requireStoredBot(store, botId)
  return writeProjectGroupCoordinatorHome({
    fs: deps.filesystem,
    folder: botHomeFolder(bot, deps.botsRoot()),
    botId: bot.id,
    context,
    ensureSoulBlock
  })
}
