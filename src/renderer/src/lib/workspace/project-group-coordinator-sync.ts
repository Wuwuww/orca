import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { ProjectGroupCoordinatorContext } from '../../../../shared/project/groups/project-group-coordinator-schema'

/** Writes or clears a native bot's managed project-group coordinator context on this computer. */
export async function syncProjectGroupCoordinatorContext(
  botId: string,
  context: ProjectGroupCoordinatorContext | null,
  ensureSoulBlock = false
): Promise<boolean> {
  const { updated } = await callRuntimeRpc<{ updated: boolean }>(
    { kind: 'local' },
    'projectGroup.syncCoordinatorContext',
    { botId, context, ensureSoulBlock },
    { timeoutMs: 15_000 }
  )
  return updated
}
