import type { AppState } from '../../types'
import type { ManualRepoOrderEntry } from '../../../../../shared/ui-chrome/ui-chrome-types'
import type { PersistedUIState } from '../../../../../shared/orca-profiles/persisted-ui-state-types'
import {
  applyManualRepoOrder,
  normalizeManualRepoOrder
} from '../../../../../shared/repository/manual-repo-order'
import {
  applyProjectGroupMembershipOverrides,
  normalizeProjectGroupMembershipOverrides,
  type ProjectGroupMembershipOverride
} from '../../../../../shared/project/groups/project-group-membership-overrides'

export function hydrateProjectGroupMembership(
  repos: AppState['repos'],
  ui: Pick<PersistedUIState, 'manualRepoOrder' | 'projectGroupMembershipOverrides'>
): {
  manualRepoOrder: ManualRepoOrderEntry[]
  projectGroupMembershipOverrides: ProjectGroupMembershipOverride[]
  orderedRepos: AppState['repos']
} {
  const manualRepoOrder = normalizeManualRepoOrder(ui.manualRepoOrder)
  const projectGroupMembershipOverrides = normalizeProjectGroupMembershipOverrides(
    ui.projectGroupMembershipOverrides
  )
  return {
    manualRepoOrder,
    projectGroupMembershipOverrides,
    orderedRepos: applyProjectGroupMembershipOverrides(
      applyManualRepoOrder(repos, manualRepoOrder),
      projectGroupMembershipOverrides
    )
  }
}
