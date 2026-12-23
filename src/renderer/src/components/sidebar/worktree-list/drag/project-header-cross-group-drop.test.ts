import { describe, expect, it, vi } from 'vitest'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { commitProjectHeaderDragDrop } from './project-header-drag-commit'
import { computeCrossGroupProjectDropPreview } from './project-header-cross-group-drop'
import type { ProjectHeaderDragRect } from './project-header-drop'
import type { ProjectGroupHeaderDragRect } from './project-group-header-drop'

const groupRects: ProjectGroupHeaderDragRect[] = [
  { groupId: 'g1', bucketKey: 'root', headerIndex: 0, top: 0, bottom: 28, sectionBottom: 200 },
  { groupId: 'g2', bucketKey: 'root', headerIndex: 1, top: 200, bottom: 228, sectionBottom: 300 }
]

const projectRects: ProjectHeaderDragRect[] = [
  { repoId: 'a', bucketKey: 'group:g1', headerIndex: 0, top: 28, bottom: 56, sectionBottom: 100 },
  { repoId: 'b', bucketKey: 'group:g1', headerIndex: 1, top: 100, bottom: 128, sectionBottom: 200 },
  { repoId: 'u', bucketKey: 'ungrouped', headerIndex: 0, top: 300, bottom: 328, sectionBottom: 400 }
]

const buckets = new Map<string, readonly string[]>([
  ['group:g1', ['a', 'b']],
  ['group:g2', []],
  ['ungrouped', ['u']]
])

function crossDrop(pointerY: number) {
  return computeCrossGroupProjectDropPreview({
    pointerY,
    containerTop: 0,
    scrollTop: 0,
    contentBottom: 400,
    projectRects,
    groupRects,
    sidebarRepoHeaderIdsByBucket: buckets
  })
}

describe('computeCrossGroupProjectDropPreview', () => {
  it('targets a group header and inserts at the start of an empty group', () => {
    expect(crossDrop(212)).toEqual({
      targetBucketKey: 'group:g2',
      dropIndex: 0,
      dropIndicatorY: 232
    })
  })

  it('targets the bucket of a hovered project header', () => {
    const drop = crossDrop(40)
    expect(drop?.targetBucketKey).toBe('group:g1')
    expect(drop?.dropIndex).toBe(0)
  })

  it('targets the ungrouped bucket over an ungrouped project and rejects content outside the list', () => {
    expect(crossDrop(310)?.targetBucketKey).toBe('ungrouped')
    expect(crossDrop(450)).toBeNull()
  })
})

describe('commitProjectHeaderDragDrop cross-group move', () => {
  it('moves a project into another group using the target bucket order', () => {
    const repo = (id: string, projectGroupId: string | null): Repo => ({
      id,
      path: `/repos/${id}`,
      displayName: id,
      badgeColor: '#000',
      addedAt: 1,
      projectGroupId
    })
    const dragged = repo('u', null)
    const onCommitProjectGroupOrder = vi.fn()
    const onCommitRootProjectOrder = vi.fn()
    commitProjectHeaderDragDrop({
      session: {
        repo: dragged,
        bucketKey: 'ungrouped',
        sidebarRepoHeaderIds: ['u'],
        sidebarRepoHeaderIdsByBucket: buckets,
        usesProjectGrouping: true,
        rootProjectHeaderKeys: ['group:g1', 'group:g2', 'repo:u'],
        headerRects: [],
        allProjectHeaderRects: projectRects,
        groupHeaderRects: groupRects,
        handleEl: {} as HTMLElement,
        pointerId: 1,
        pointerType: 'mouse',
        aliasedPointerId: null,
        ignoredPenPointerIds: new Set(),
        startX: 0,
        startY: 0,
        latestPointerY: 40,
        promoted: true
      },
      sidebarDropIndex: 1,
      targetBucketKey: 'group:g1',
      orderedRepoIds: ['a', 'u', 'b'],
      repoById: new Map([
        ['a', repo('a', 'g1')],
        ['b', repo('b', 'g1')],
        ['u', dragged]
      ]),
      liveRepos: [dragged],
      usesProjectGroupOrdering: true,
      onCommitRepoOrder: vi.fn(),
      onCommitProjectGroupOrder,
      onCommitRootProjectOrder
    })
    expect(onCommitProjectGroupOrder).toHaveBeenCalledWith(dragged, 'g1', expect.any(Number))
    expect(onCommitRootProjectOrder).not.toHaveBeenCalled()
  })
})
