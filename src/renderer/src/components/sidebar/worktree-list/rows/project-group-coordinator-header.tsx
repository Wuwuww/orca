import React from 'react'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import { ProjectGroupCoordinatorChip } from './ProjectGroupCoordinatorChip'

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
