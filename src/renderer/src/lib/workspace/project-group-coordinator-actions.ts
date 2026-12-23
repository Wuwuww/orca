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
  try {
    await syncProjectGroupCoordinatorContext(args.botId, args.context, true)
  } catch (error) {
    console.error('Failed to write project group coordinator context:', error)
    return false
  }
  const updated = await appStoreActions.updateProjectGroup(
    args.groupId,
    { coordinatorBotId: args.botId, coordinatorBoundAt: Date.now() },
    { hostId: args.hostId }
  )
  if (!updated) {
    await syncProjectGroupCoordinatorContext(args.botId, null).catch(() => false)
    return false
  }
  if (args.previousBotId && args.previousBotId !== args.botId) {
    await syncProjectGroupCoordinatorContext(args.previousBotId, null).catch(() => false)
  }
  return true
}

export async function unbindProjectGroupCoordinator(args: {
  groupId: string
  hostId?: ExecutionHostId
  botId?: string | null
}): Promise<boolean> {
  const updated = await appStoreActions.updateProjectGroup(
    args.groupId,
    { coordinatorBotId: null, coordinatorBoundAt: null },
    { hostId: args.hostId }
  )
  if (!updated) {
    return false
  }
  if (args.botId) {
    await syncProjectGroupCoordinatorContext(args.botId, null).catch(() => false)
  }
  return true
}

export async function clearProjectGroupCoordinatorContext(botId: string): Promise<void> {
  await syncProjectGroupCoordinatorContext(botId, null).catch(() => false)
}
