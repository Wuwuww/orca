import React from 'react'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import { ProjectGroupHeaderMenu } from './project-group-header-actions'
import { ProjectGroupCoordinatorChip } from './ProjectGroupCoordinatorChip'
import type { SectionHeaderRowContext } from './section-header-row-context'

function getProjectGroupCoordinatorBotId(row: GroupHeaderRow): string | undefined {
  if (!row.projectGroup || !('coordinatorBotId' in row.projectGroup)) {
    return undefined
  }
  const botId = row.projectGroup.coordinatorBotId?.trim()
  return botId || undefined
}

export function ProjectGroupCoordinatorHeaderChip({
  row
}: {
  row: GroupHeaderRow
}): React.JSX.Element | null {
  const projectGroup = row.projectGroup
  if (row.repo || !projectGroup || typeof projectGroup.id !== 'string') {
    return null
  }
  const botId = getProjectGroupCoordinatorBotId(row)
  if (!botId) {
    return null
  }
  return <ProjectGroupCoordinatorChip group={{ id: projectGroup.id, coordinatorBotId: botId }} />
}

export function ProjectGroupHeaderMenuSlot({
  row,
  ctx,
  label,
  folderBackedProjectGroup
}: {
  row: GroupHeaderRow
  ctx: SectionHeaderRowContext
  label: string
  folderBackedProjectGroup: ProjectGroup | null
}): React.JSX.Element | null {
  if (ctx.groupBy !== 'repo' || row.repo || typeof row.projectGroup?.id !== 'string') {
    return null
  }
  const projectGroupIdForHeader = row.projectGroup.id
  const projectGroupHostIdForHeader =
    'createdFrom' in row.projectGroup ? getRepoExecutionHostId(row.projectGroup) : undefined
  return (
    <ProjectGroupHeaderMenu
      groupId={projectGroupIdForHeader}
      hostId={projectGroupHostIdForHeader}
      label={label}
      projectGroup={folderBackedProjectGroup}
      onRefreshProjectGroup={ctx.onRefreshProjectGroup}
      coordinatorBotId={getProjectGroupCoordinatorBotId(row)}
      onCreateCoordinator={ctx.onCreateProjectGroupCoordinator}
      onAssignCoordinator={ctx.onAssignProjectGroupCoordinator}
      onOpenCoordinator={ctx.onOpenProjectGroupCoordinator}
      onUnbindCoordinator={ctx.onUnbindProjectGroupCoordinator}
      onRename={ctx.onRenameProjectGroup}
      onDelete={ctx.onDeleteProjectGroup}
    />
  )
}
