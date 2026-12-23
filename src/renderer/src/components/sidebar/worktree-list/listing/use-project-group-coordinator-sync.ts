import { useEffect } from 'react'
import {
  getLocalExecutionHostLabel,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { getHostDisplayLabelOverrides } from '../../../../../../shared/execution-host/host-setting-overrides'
import {
  buildProjectGroupCoordinatorContext,
  projectGroupCoordinatorContextSignature
} from '../../../../../../shared/project/groups/project-group-coordinator'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { AppState } from '@/store/types'
import { syncProjectGroupCoordinatorContext } from '@/lib/workspace/project-group-coordinator-sync'

const syncedSignatures = new Map<string, string>()
const syncingKeys = new Set<string>()

/** Keeps each bound native coordinator bot's SOUL.md/PROJECT-GROUP.md in sync with its group. */
export function useProjectGroupCoordinatorSync(args: {
  projectGroups: readonly ProjectGroup[]
  repos: readonly Repo[]
  settings: AppState['settings']
}): void {
  const { projectGroups, repos, settings } = args
  useEffect(() => {
    const hostLabels = getHostDisplayLabelOverrides(settings)
    const localHostLabel = getLocalExecutionHostLabel()
    const hostLabelOf = (hostId: ExecutionHostId): string | undefined =>
      hostLabels.get(hostId) ?? (hostId === LOCAL_EXECUTION_HOST_ID ? localHostLabel : undefined)
    const activeKeys = new Set<string>()
    for (const group of projectGroups) {
      const botId = group.coordinatorBotId?.trim()
      if (!botId) {
        continue
      }
      const context = buildProjectGroupCoordinatorContext({
        group,
        projectGroups,
        repos,
        hostLabelOf
      })
      const key = `${group.id}\0${botId}`
      activeKeys.add(key)
      const signature = projectGroupCoordinatorContextSignature(context)
      if (syncedSignatures.get(key) === signature || syncingKeys.has(key)) {
        continue
      }
      syncingKeys.add(key)
      void syncProjectGroupCoordinatorContext(botId, context)
        .then(() => {
          syncedSignatures.set(key, signature)
        })
        .catch((error: unknown) => {
          console.warn('[project-groups] Could not sync coordinator context:', error)
        })
        .finally(() => {
          syncingKeys.delete(key)
        })
    }
    for (const key of syncedSignatures.keys()) {
      if (!activeKeys.has(key)) {
        syncedSignatures.delete(key)
      }
    }
  }, [projectGroups, repos, settings])
}
