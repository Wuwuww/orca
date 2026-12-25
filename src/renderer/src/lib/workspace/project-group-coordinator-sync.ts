import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { ProjectGroupCoordinatorContext } from '../../../../shared/project/groups/project-group-coordinator-schema'

/** Writes or clears a native bot's managed project-group coordinator context on this computer. */
export async function syncProjectGroupCoordinatorContext(
  botId: string,
  context: ProjectGroupCoordinatorContext | null,
  action: 'sync' | 'bind' | 'unbind' | 'clear' = 'sync',
  groupId = context?.groupId,
  expectedBotId?: string | null
): Promise<boolean> {
  if (!groupId) {
    throw new Error('Missing group id')
  }
  const { updated } = await callRuntimeRpc(
    { kind: 'local' },
    'projectGroup.syncCoordinatorContext',
    { botId, context, action, groupId, expectedBotId },
    { timeoutMs: 15_000 }
  )
  return updated
}
