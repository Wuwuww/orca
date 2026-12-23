import React from 'react'
import { Layers, RefreshCw, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { applyMultiRepoProjectUpgradeResult } from '@/lib/workspace/project-group-upgrade'
import { getRepoWorkspaceCreationTargetHint } from '@/lib/workspace/creation/project-host-workspace-target'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getHostDisplayLabelOverrides } from '../../../../../../shared/execution-host/host-setting-overrides'
import {
  buildProjectGroupCoordinatorPrompt,
  getProjectGroupMemberRepos
} from '../../../../../../shared/project/groups/project-group-coordinator'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { getFolderProjectGroupRefreshHandler } from './project-group-folder-refresh'
import { stopRepoHeaderMenuEvent } from './header-event-guards'

export function ProjectGroupHeaderMenuContent({
  groupId,
  hostId,
  label,
  projectGroup,
  onRefreshProjectGroup,
  onRename,
  onDelete
}: {
  groupId: string
  hostId?: ExecutionHostId
  label: string
  projectGroup: ProjectGroup | null
  onRefreshProjectGroup?: (projectGroup: ProjectGroup) => void
  onRename: (groupId: string, currentName: string, hostId?: ExecutionHostId) => void
  onDelete: (groupId: string, groupName: string, hostId?: ExecutionHostId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStoreKey('repos')
  const projectGroups = useAppStoreKey('projectGroups')
  const projectHostSetups = useAppStoreKey('projectHostSetups')
  const settings = useAppStoreKey('settings')
  const onRefresh = getFolderProjectGroupRefreshHandler(projectGroup, onRefreshProjectGroup)
  const storedGroup =
    projectGroups.find(
      (candidate) =>
        candidate.id === groupId && (!hostId || getRepoExecutionHostId(candidate) === hostId)
    ) ??
    projectGroups.find((candidate) => candidate.id === groupId) ??
    projectGroup
  const coordinatorMembers = storedGroup
    ? getProjectGroupMemberRepos(repos, projectGroups, storedGroup.id)
    : []
  const canStartCoordinator = Boolean(
    storedGroup && (storedGroup.parentPath || coordinatorMembers.length > 0)
  )
  const handleStartCoordinator = (): void => {
    if (!storedGroup) {
      return
    }
    const hostLabels = getHostDisplayLabelOverrides(settings)
    const defaultAgent =
      settings?.defaultTuiAgent && settings.defaultTuiAgent !== 'blank'
        ? settings.defaultTuiAgent
        : null
    const note = buildProjectGroupCoordinatorPrompt({
      group: storedGroup,
      repos: coordinatorMembers,
      hostLabelOf: (hostId) => hostLabels.get(hostId)
    })
    const firstMember = coordinatorMembers[0]
    const workspaceTarget = firstMember
      ? getRepoWorkspaceCreationTargetHint(firstMember, projectHostSetups)
      : undefined
    if (!storedGroup.parentPath && !workspaceTarget) {
      toast.error(
        t(
          'auto.components.sidebar.WorktreeList.coordinatorNeedsProject',
          'Add a project to this group before starting a coordinator'
        )
      )
      return
    }
    appStoreActions.openModal('new-workspace-composer', {
      ...(storedGroup.parentPath
        ? { initialProjectGroupId: storedGroup.id }
        : { initialWorkspaceTarget: workspaceTarget }),
      recovery: { note, agent: defaultAgent },
      telemetrySource: 'sidebar'
    })
  }
  const canUpgradeToMultiRepo = Boolean(
    projectGroup &&
    projectGroup.createdFrom === 'folder-scan' &&
    projectGroup.parentPath &&
    !projectGroup.parentGroupId &&
    !projectGroup.connectionId &&
    (!hostId || hostId === LOCAL_EXECUTION_HOST_ID)
  )
  const handleUpgrade = (): void => {
    void window.api.projectGroups
      .upgradeToMultiRepoProject({ groupId })
      .then(async (result) => {
        if (result.upgraded) {
          await applyMultiRepoProjectUpgradeResult(result)
          if (result.sessionRekeyFailed) {
            toast.warning(
              t(
                'settings.projectGroup.upgradedToMultiRepoSessionRekeyWarning',
                'Upgraded "{{name}}" to a Multi-Repo Project, but existing chats could not be re-linked yet. Restart Orca to finish linking them.',
                { name: label }
              )
            )
          } else {
            toast.success(
              t(
                'settings.projectGroup.upgradedToMultiRepo',
                'Upgraded "{{name}}" to a Multi-Repo Project',
                { name: label }
              )
            )
          }
        }
      })
      .catch((error: unknown) => {
        toast.error(readIpcErrorDetail(error) ?? String(error))
      })
  }
  return (
    <DropdownMenuContent
      align="end"
      side="bottom"
      sideOffset={6}
      // Why: Radix portals keep React bubbling through the project header; block menu events from arming row drag/collapse.
      onPointerDown={stopRepoHeaderMenuEvent}
      onMouseDown={stopRepoHeaderMenuEvent}
      onPointerUp={stopRepoHeaderMenuEvent}
      onMouseUp={stopRepoHeaderMenuEvent}
      onClick={stopRepoHeaderMenuEvent}
      onKeyDown={stopRepoHeaderMenuEvent}
    >
      {canUpgradeToMultiRepo ? (
        <DropdownMenuItem onSelect={handleUpgrade}>
          <Layers className="size-3.5" />
          {t('settings.projectGroup.upgradeButton', 'Upgrade to Multi-Repo Project')}
        </DropdownMenuItem>
      ) : null}
      {onRefresh ? (
        <DropdownMenuItem onSelect={onRefresh}>
          <RefreshCw className="size-3.5" />
          {t('auto.components.sidebar.WorktreeList.refreshProjectGroup', 'Refresh projects')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem disabled={!canStartCoordinator} onSelect={handleStartCoordinator}>
        <Sparkles className="size-3.5" />
        {t('auto.components.sidebar.WorktreeList.startGroupCoordinator', 'Start group coordinator')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => onRename(groupId, label, hostId)}>
        {t('auto.components.sidebar.WorktreeList.4d7b73658c', 'Rename group')}
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={() => onDelete(groupId, label, hostId)}>
        {t('auto.components.sidebar.WorktreeList.902115cdbe', 'Delete group')}
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}
