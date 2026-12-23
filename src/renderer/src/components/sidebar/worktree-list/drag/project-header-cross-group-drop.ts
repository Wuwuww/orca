import { computeWorktreeSidebarHeaderDropPreview } from './worktree-sidebar-header-drop-preview'
import type { ProjectHeaderDragRect } from './project-header-drop'
import type { ProjectGroupHeaderDragRect } from './project-group-header-drop'

export const UNGROUPED_PROJECT_HEADER_BUCKET = 'ungrouped'

export type ProjectHeaderCrossGroupDrop = {
  targetBucketKey: string
  dropIndex: number
  dropIndicatorY: number
}

export function getProjectGroupBucketKey(groupId: string | null): string {
  return groupId ? `group:${groupId}` : UNGROUPED_PROJECT_HEADER_BUCKET
}

const INDICATOR_GAP_PX = 4

type RectRange = { top: number; bottom: number; sectionBottom?: number }

function sectionEnd(rect: RectRange): number {
  return Math.max(rect.bottom, rect.sectionBottom ?? rect.bottom)
}

function pickInnermost<T extends RectRange>(rects: readonly T[], localY: number): T | null {
  let chosen: T | null = null
  for (const rect of rects) {
    if (localY < rect.top || localY > sectionEnd(rect)) {
      continue
    }
    if (!chosen || rect.top >= chosen.top) {
      chosen = rect
    }
  }
  return chosen
}

function getBucketDropPreview(args: {
  targetBucketKey: string
  targetProjectRects: readonly ProjectHeaderDragRect[]
  targetIds: readonly string[]
  pointerY: number
  containerTop: number
  scrollTop: number
  groupHeaderRect: ProjectGroupHeaderDragRect | null
}): ProjectHeaderCrossGroupDrop | null {
  const sortedRects = [...args.targetProjectRects].sort(
    (left, right) => left.headerIndex - right.headerIndex || left.top - right.top
  )
  if (sortedRects.length > 0) {
    const preview = computeWorktreeSidebarHeaderDropPreview({
      pointerY: args.pointerY,
      containerTop: args.containerTop,
      scrollTop: args.scrollTop,
      rects: sortedRects,
      headerCount: Math.max(args.targetIds.length, sortedRects.length),
      getId: (rect) => rect.repoId
    })
    if (preview) {
      return { targetBucketKey: args.targetBucketKey, ...preview }
    }
  }
  if (args.groupHeaderRect) {
    return {
      targetBucketKey: args.targetBucketKey,
      dropIndex: 0,
      dropIndicatorY: Math.max(args.scrollTop, args.groupHeaderRect.bottom + INDICATOR_GAP_PX)
    }
  }
  return null
}

export function computeCrossGroupProjectDropPreview(args: {
  pointerY: number
  containerTop: number
  scrollTop: number
  contentBottom?: number
  projectRects: readonly ProjectHeaderDragRect[]
  groupRects: readonly ProjectGroupHeaderDragRect[]
  sidebarRepoHeaderIdsByBucket: ReadonlyMap<string, readonly string[]>
}): ProjectHeaderCrossGroupDrop | null {
  const { projectRects, groupRects, sidebarRepoHeaderIdsByBucket } = args
  if (projectRects.length === 0 && groupRects.length === 0) {
    return null
  }
  const localY = args.pointerY - args.containerTop + args.scrollTop
  if (args.contentBottom !== undefined && localY > args.contentBottom) {
    return null
  }

  const activeProject = pickInnermost(projectRects, localY)
  const activeGroup = pickInnermost(groupRects, localY)
  let targetBucketKey: string | null = null
  let targetGroupHeader: ProjectGroupHeaderDragRect | null = null

  if (activeProject) {
    targetBucketKey = activeProject.bucketKey
    targetGroupHeader = activeGroup
  } else if (activeGroup) {
    targetBucketKey = getProjectGroupBucketKey(activeGroup.groupId)
    targetGroupHeader = activeGroup
  } else {
    const projectAbove = projectRects.findLast((rect) => rect.top <= localY)
    const projectBelow = projectRects.find((rect) => rect.top > localY)
    const groupAbove = groupRects.findLast((rect) => rect.top <= localY)
    const groupBelow = groupRects.find((rect) => rect.top > localY)
    const candidates: {
      distance: number
      kind: 'project' | 'group'
      project?: ProjectHeaderDragRect
      group?: ProjectGroupHeaderDragRect
    }[] = []
    if (projectAbove) {
      candidates.push({
        distance: Math.abs(localY - sectionEnd(projectAbove)),
        kind: 'project',
        project: projectAbove
      })
    }
    if (projectBelow) {
      candidates.push({
        distance: Math.abs(projectBelow.top - localY),
        kind: 'project',
        project: projectBelow
      })
    }
    if (groupAbove) {
      candidates.push({
        distance: Math.abs(localY - sectionEnd(groupAbove)),
        kind: 'group',
        group: groupAbove
      })
    }
    if (groupBelow) {
      candidates.push({
        distance: Math.abs(groupBelow.top - localY),
        kind: 'group',
        group: groupBelow
      })
    }
    if (candidates.length === 0) {
      return null
    }
    candidates.sort((left, right) => left.distance - right.distance)
    const nearest = candidates[0]!
    if (nearest.kind === 'group' && nearest.group) {
      targetBucketKey = getProjectGroupBucketKey(nearest.group.groupId)
      targetGroupHeader = nearest.group
    } else if (nearest.project) {
      targetBucketKey = nearest.project.bucketKey
    }
  }

  if (!targetBucketKey) {
    return null
  }
  const targetIds = sidebarRepoHeaderIdsByBucket.get(targetBucketKey) ?? []
  const targetProjectRects = projectRects.filter((rect) => rect.bucketKey === targetBucketKey)
  const groupId = targetBucketKey.startsWith('group:')
    ? targetBucketKey.slice('group:'.length)
    : null
  if (!targetGroupHeader && groupId) {
    targetGroupHeader = groupRects.find((rect) => rect.groupId === groupId) ?? null
  }
  if (targetProjectRects.length === 0 && !targetGroupHeader) {
    return null
  }
  return getBucketDropPreview({
    targetBucketKey,
    targetProjectRects,
    targetIds,
    pointerY: args.pointerY,
    containerTop: args.containerTop,
    scrollTop: args.scrollTop,
    groupHeaderRect: targetGroupHeader
  })
}
