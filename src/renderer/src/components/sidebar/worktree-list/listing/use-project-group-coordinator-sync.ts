import { useEffect, useRef } from 'react'
import {
  getLocalExecutionHostLabel,
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { getHostDisplayLabelOverrides } from '../../../../../../shared/execution-host/host-setting-overrides'
import {
  buildProjectGroupCoordinatorContext,
  projectGroupCoordinatorContextSignature
} from '../../../../../../shared/project/groups/project-group-coordinator'
import type { AppState } from '@/store/types'
import { syncProjectGroupCoordinatorContext } from '@/lib/workspace/project-group-coordinator-sync'

import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { isSecondaryAppWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { sidebarRepos } from '../../../../../../shared/project/groups/project-group-membership-overrides'

// Only persisted membership is authoritative. Drag previews and host filters never reach a bot.
export function useProjectGroupCoordinatorSync(settings: AppState['settings']): void {
  const projectGroups = useAppStoreKey('projectGroups')
  const nativeRepos = useAppStoreKey('repos')
  const overrides = useAppStoreKey('projectGroupMembershipOverrides')
  const last = useRef(new Map<string, string>())
  useEffect(() => {
    if (isWebClientLocation() || isSecondaryAppWindow()) {
      return
    }
    const bound = projectGroups.filter(
      (g) => g.coordinatorBotId && getRepoExecutionHostId(g) === 'local'
    )
    if (!bound.length) {
      last.current.clear()
      return
    }
    const repos = sidebarRepos({
      repos: nativeRepos,
      projectGroups,
      projectGroupMembershipOverrides: overrides
    })
    const hostLabels = getHostDisplayLabelOverrides(settings)
    const localHostLabel = getLocalExecutionHostLabel()
    const hostLabelOf = (hostId: ExecutionHostId): string | undefined =>
      hostLabels.get(hostId) ?? (hostId === LOCAL_EXECUTION_HOST_ID ? localHostLabel : undefined)
    const activeKeys = new Set<string>()
    for (const group of bound) {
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
      const key = JSON.stringify([group.id, botId, group.coordinatorBoundAt])
      activeKeys.add(key)
      const signature = projectGroupCoordinatorContextSignature(context)
      if (last.current.get(key) === signature) {
        continue
      }
      last.current.set(key, signature)
      void syncProjectGroupCoordinatorContext(botId, context).catch((error: unknown) => {
        if (last.current.get(key) === signature) {
          last.current.delete(key)
        }
        console.warn('Coordinator context sync failed', error)
      })
    }
    for (const key of last.current.keys()) {
      if (!activeKeys.has(key)) {
        last.current.delete(key)
      }
    }
  }, [projectGroups, nativeRepos, overrides, settings])
}
