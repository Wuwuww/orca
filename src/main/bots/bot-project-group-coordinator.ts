import { join } from 'node:path'
import type { BotController } from './bot-controller'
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
  let updated = false
  const soulPath = join(folder, 'SOUL.md')
  const soul = await fs.readText(soulPath)
  if (soul !== null) {
    const nextSoul = context
      ? mergeProjectGroupCoordinatorSoulSection(soul, context, {
          ensureBlock: args.ensureSoulBlock === true
        })
      : removeProjectGroupCoordinatorSoulSection(soul)
    if (nextSoul !== soul) {
      // Compare-and-swap keeps an owner edit that raced this read instead of overwriting it.
      if (await fs.replaceText(soulPath, soul, nextSoul)) {
        updated = true
      }
    }
  }
  const filePath = join(folder, PROJECT_GROUP_COORDINATOR_CONTEXT_FILE)
  const existingFile = await fs.readText(filePath)
  if (context !== null || existingFile !== null) {
    const nextFile = renderProjectGroupCoordinatorFile(context)
    if (existingFile !== nextFile) {
      await fs.writeText(filePath, nextFile)
      updated = true
    }
  }
  return updated
}

/** Runs a bot's managed coordinator-context write through the controller's home write queue. */
export function writeBotProjectGroupCoordinatorContext(
  controller: BotController,
  botId: string,
  context: ProjectGroupCoordinatorContext | null,
  options: { ensureSoulBlock?: boolean } = {}
): Promise<boolean> {
  return controller.serialize(async () => {
    const store = requireBotStore(controller.deps.getStore())
    const bot = requireStoredBot(store, botId)
    return writeProjectGroupCoordinatorHome({
      fs: controller.deps.filesystem,
      folder: botHomeFolder(bot, controller.deps.botsRoot()),
      botId: bot.id,
      context,
      ensureSoulBlock: options.ensureSoulBlock === true
    })
  })
}
