import {
  computeProjectHeaderDropPreview,
  measureProjectHeaderDragRects,
  type ProjectHeaderDragRect
} from './project-header-drop'
import { measureProjectGroupHeaderDragRects } from './project-group-header-drop'
import {
  computeCrossGroupProjectDropPreview,
  type ProjectHeaderCrossGroupDrop
} from './project-header-cross-group-drop'
import { measureRootProjectHeaderDragRects } from './root-project-header-drop'
import type { ProjectHeaderDragSession } from './project-header-drag-contract'

export type RepoHeaderDropTarget = ProjectHeaderCrossGroupDrop

export function refreshProjectHeaderDragRects(
  container: HTMLElement,
  session: ProjectHeaderDragSession
): ProjectHeaderDragRect[] {
  const rects = session.rootProjectHeaderKeys
    ? measureRootProjectHeaderDragRects(
        container,
        session.rootProjectHeaderKeys,
        session.rootProjectHeaderHostId
      ).map((rect) => ({ ...rect, repoId: rect.key }))
    : measureProjectHeaderDragRects(container, session.bucketKey)
  session.headerRects = rects
  if (session.usesProjectGrouping) {
    session.allProjectHeaderRects = measureProjectHeaderDragRects(container)
    session.groupHeaderRects = measureProjectGroupHeaderDragRects(container)
  }
  return rects
}

export function resolveProjectHeaderDrop(args: {
  container: HTMLElement
  session: ProjectHeaderDragSession
  pointerY: number
  sidebarRepoHeaderIdsByBucket: ReadonlyMap<string, readonly string[]>
}): RepoHeaderDropTarget | null {
  const { container, session, pointerY, sidebarRepoHeaderIdsByBucket } = args
  const containerRect = container.getBoundingClientRect()
  const crossDrop =
    session.usesProjectGrouping &&
    (session.allProjectHeaderRects.length > 0 || session.groupHeaderRects.length > 0)
      ? computeCrossGroupProjectDropPreview({
          pointerY,
          containerTop: containerRect.top,
          scrollTop: container.scrollTop,
          contentBottom: container.scrollHeight,
          projectRects: session.allProjectHeaderRects,
          groupRects: session.groupHeaderRects,
          sidebarRepoHeaderIdsByBucket
        })
      : null
  if (crossDrop && crossDrop.targetBucketKey !== session.bucketKey) {
    return crossDrop
  }
  const legacyDrop = computeProjectHeaderDropPreview({
    pointerY,
    containerTop: containerRect.top,
    scrollTop: container.scrollTop,
    rects: session.headerRects,
    sidebarRepoHeaderIds: session.sidebarRepoHeaderIds,
    contentBottom: container.scrollHeight
  })
  if (legacyDrop) {
    return { ...legacyDrop, targetBucketKey: session.bucketKey }
  }
  return crossDrop
}
