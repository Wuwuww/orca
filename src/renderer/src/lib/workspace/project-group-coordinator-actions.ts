import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { ProjectGroupCoordinatorContext } from '../../../../shared/project/groups/project-group-coordinator-schema'
import { appStoreActions } from '@/store/actions'
import { syncProjectGroupCoordinatorContext } from './project-group-coordinator-sync'

export async function assignProjectGroupCoordinator(args: {
  groupId: string
  botId: string
  context: ProjectGroupCoordinatorContext
  hostId?: ExecutionHostId
  previousBotId?: string | null
}): Promise<boolean> {
  if (args.hostId !== 'local') {
    return false
  }
  return changeBinding(args.botId, args.groupId, args.context, args.previousBotId ?? null)
}

async function changeBinding(
  botId: string,
  groupId: string,
  context: ProjectGroupCoordinatorContext | null,
  previous: string | null
) {
  try {
    return await syncProjectGroupCoordinatorContext(
      botId,
      context,
      context ? 'bind' : 'unbind',
      groupId,
      previous
    )
  } catch (error) {
    console.warn('Coordinator binding failed', error)
    return false
  } finally {
    void appStoreActions
      .fetchProjectGroupsForAllHosts()
      .catch((error) => console.warn('Group refresh failed', error))
  }
}

export async function unbindProjectGroupCoordinator(args: {
  groupId: string
  hostId?: ExecutionHostId
  botId?: string | null
}): Promise<boolean> {
  if (!args.botId || args.hostId !== 'local') {
    return false
  }
  return changeBinding(args.botId, args.groupId, null, args.botId)
}

export async function clearProjectGroupCoordinatorContext(
  botId: string,
  groupId: string
): Promise<void> {
  await syncProjectGroupCoordinatorContext(botId, null, 'clear', groupId).catch((error) =>
    console.warn('Coordinator cleanup failed', error)
  )
}
