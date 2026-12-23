import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { openBotHomeTab, readHostBots } from '@/lib/bot-catalog'
import { unbindProjectGroupCoordinator } from '@/lib/workspace/project-group-coordinator-actions'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { ProjectGroupCoordinatorDialogState } from './ProjectGroupCoordinatorDialogs'

export function useProjectGroupCoordinatorDialogs(projectGroups: readonly ProjectGroup[]) {
  const [coordinatorDialog, setCoordinatorDialog] =
    useState<ProjectGroupCoordinatorDialogState | null>(null)
  const findProjectGroup = useCallback(
    (groupId: string, hostId?: ExecutionHostId): ProjectGroup | undefined =>
      projectGroups.find(
        (group) => group.id === groupId && (!hostId || getRepoExecutionHostId(group) === hostId)
      ) ?? projectGroups.find((group) => group.id === groupId),
    [projectGroups]
  )
  const handleCreateProjectGroupCoordinator = useCallback(
    (groupId: string, hostId?: ExecutionHostId) => {
      setCoordinatorDialog({ type: 'create', groupId, hostId })
    },
    []
  )
  const handleAssignProjectGroupCoordinator = useCallback(
    (groupId: string, hostId?: ExecutionHostId) => {
      setCoordinatorDialog({ type: 'assign', groupId, hostId })
    },
    []
  )
  const handleOpenProjectGroupCoordinator = useCallback(
    (groupId: string, hostId?: ExecutionHostId) => {
      const group = findProjectGroup(groupId, hostId)
      const botId = group?.coordinatorBotId?.trim()
      const bot = botId
        ? readHostBots(LOCAL_EXECUTION_HOST_ID).find((candidate) => candidate.id === botId)
        : null
      if (!bot) {
        toast.error(
          translate(
            'auto.components.sidebar.WorktreeList.coordinatorMissing',
            'Coordinator unavailable'
          ),
          {
            description: translate(
              'auto.components.sidebar.WorktreeList.coordinatorMissingTip',
              'Bound coordinator bot is not available on this computer'
            )
          }
        )
        return
      }
      void openBotHomeTab(bot)
    },
    [findProjectGroup]
  )
  const handleUnbindProjectGroupCoordinator = useCallback(
    (groupId: string, hostId?: ExecutionHostId) => {
      const group = findProjectGroup(groupId, hostId)
      void unbindProjectGroupCoordinator({
        groupId,
        hostId: group ? getRepoExecutionHostId(group) : hostId,
        botId: group?.coordinatorBotId
      }).then((ok) => {
        if (!ok) {
          toast.error(
            translate(
              'auto.components.sidebar.WorktreeList.coordinatorUnbindFailed',
              'Could not unbind the coordinator bot'
            )
          )
        }
      })
    },
    [findProjectGroup]
  )
  return {
    coordinatorDialog,
    setCoordinatorDialog,
    findProjectGroup,
    handleCreateProjectGroupCoordinator,
    handleAssignProjectGroupCoordinator,
    handleOpenProjectGroupCoordinator,
    handleUnbindProjectGroupCoordinator
  }
}
