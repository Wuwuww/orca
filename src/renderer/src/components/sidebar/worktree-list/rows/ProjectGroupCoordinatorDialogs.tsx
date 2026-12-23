import React, { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/class-names'
import { useHostBots } from '@/lib/bot-catalog'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import {
  getLocalExecutionHostLabel,
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { getHostDisplayLabelOverrides } from '../../../../../../shared/execution-host/host-setting-overrides'
import {
  buildProjectGroupCoordinatorContext,
  projectGroupCoordinatorBotName,
  projectGroupCoordinatorBotPurpose
} from '../../../../../../shared/project/groups/project-group-coordinator'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { assignProjectGroupCoordinator } from '@/lib/workspace/project-group-coordinator-actions'

const LazyNewBotDialog = lazyWithRetry(
  () =>
    import('@/components/bots/NewBotDialog').then((module) => ({ default: module.NewBotDialog })),
  { reloadKey: 'project-group-coordinator-new-bot-dialog' }
)

export type ProjectGroupCoordinatorDialogState =
  | { type: 'create'; groupId: string; hostId?: ExecutionHostId }
  | { type: 'assign'; groupId: string; hostId?: ExecutionHostId }

export function ProjectGroupCoordinatorDialogs({
  state,
  onChange,
  onClose,
  projectGroups,
  repos
}: {
  state: ProjectGroupCoordinatorDialogState | null
  onChange: (state: ProjectGroupCoordinatorDialogState | null) => void
  onClose: () => void
  projectGroups: readonly ProjectGroup[]
  repos: readonly Repo[]
}): React.JSX.Element | null {
  const t = useTranslate()
  const settings = useAppStoreKey('settings')
  const localBots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const [busy, setBusy] = useState(false)
  const group = useMemo(() => {
    if (!state) {
      return null
    }
    return (
      projectGroups.find(
        (candidate) =>
          candidate.id === state.groupId &&
          (!state.hostId || getRepoExecutionHostId(candidate) === state.hostId)
      ) ??
      projectGroups.find((candidate) => candidate.id === state.groupId) ??
      null
    )
  }, [projectGroups, state])
  const context = useMemo(() => {
    if (!group) {
      return null
    }
    const hostLabels = getHostDisplayLabelOverrides(settings)
    const localHostLabel = getLocalExecutionHostLabel()
    return buildProjectGroupCoordinatorContext({
      group,
      projectGroups,
      repos,
      hostLabelOf: (hostId) =>
        hostLabels.get(hostId) ?? (hostId === LOCAL_EXECUTION_HOST_ID ? localHostLabel : undefined)
    })
  }, [group, projectGroups, repos, settings])

  useEffect(() => {
    setBusy(false)
  }, [state?.groupId, state?.type])

  if (!state || !group || !context) {
    return null
  }

  const bindCoordinator = async (botId: string): Promise<boolean> => {
    const ok = await assignProjectGroupCoordinator({
      groupId: group.id,
      botId,
      hostId: state.hostId,
      context,
      previousBotId: group.coordinatorBotId
    })
    if (!ok) {
      toast.error(
        t(
          'auto.components.sidebar.WorktreeList.coordinatorBindFailed',
          'Could not bind the coordinator bot'
        )
      )
    }
    return ok
  }
  const finishAssign = async (botId: string): Promise<boolean> => {
    setBusy(true)
    try {
      return await bindCoordinator(botId)
    } finally {
      setBusy(false)
    }
  }

  if (state.type === 'create') {
    return (
      <React.Suspense fallback={null}>
        <LazyNewBotDialog
          open
          hosts={[LOCAL_EXECUTION_HOST_ID]}
          proposal={{
            name: projectGroupCoordinatorBotName(group.name),
            purpose: projectGroupCoordinatorBotPurpose(group.name),
            coordinatorContext: context
          }}
          onCreated={() => onClose()}
          onOpenChange={(open, made) => {
            if (!open) {
              if (made) {
                void bindCoordinator(made.id)
              }
              onClose()
            }
          }}
        />
      </React.Suspense>
    )
  }

  const availableBots = localBots.filter(
    (bot) =>
      bot.id === group.coordinatorBotId ||
      !projectGroups.some(
        (candidate) => candidate.id !== group.id && candidate.coordinatorBotId?.trim() === bot.id
      )
  )
  return (
    <AssignCoordinatorDialog
      groupName={group.name}
      currentBotId={group.coordinatorBotId ?? null}
      bots={availableBots}
      busy={busy}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      onCreateNew={() => onChange({ type: 'create', groupId: group.id, hostId: state.hostId })}
      onAssign={async (botId) => {
        if (await finishAssign(botId)) {
          onClose()
        }
      }}
    />
  )
}

function AssignCoordinatorDialog({
  groupName,
  currentBotId,
  bots,
  busy,
  onOpenChange,
  onCreateNew,
  onAssign
}: {
  groupName: string
  currentBotId: string | null
  bots: readonly {
    id: string
    name: string
    agent: string
    avatar: string | null
    avatarColor?: string | null
    avatarOutfit?: string | null
    hostId: ExecutionHostId
  }[]
  busy: boolean
  onOpenChange: (open: boolean) => void
  onCreateNew: () => void
  onAssign: (botId: string) => Promise<void> | void
}): React.JSX.Element {
  const t = useTranslate()
  const [selected, setSelected] = useState<string | null>(
    currentBotId && bots.some((bot) => bot.id === currentBotId)
      ? currentBotId
      : (bots[0]?.id ?? null)
  )
  useEffect(() => {
    setSelected((previous) =>
      previous && bots.some((bot) => bot.id === previous)
        ? previous
        : currentBotId && bots.some((bot) => bot.id === currentBotId)
          ? currentBotId
          : (bots[0]?.id ?? null)
    )
  }, [bots, currentBotId])
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm">
            {t(
              'auto.components.sidebar.WorktreeList.assignCoordinatorTitle',
              'Assign coordinator bot'
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t(
              'auto.components.sidebar.WorktreeList.assignCoordinatorDescription',
              'Choose a native Orca bot to coordinate "{{group}}". Orca manages a marked section in its SOUL.md and PROJECT-GROUP.md without replacing the rest of its files.',
              { group: groupName }
            )}
          </DialogDescription>
        </DialogHeader>
        {bots.length === 0 ? (
          <div className="space-y-3 text-xs text-muted-foreground">
            <p>
              {t(
                'auto.components.sidebar.WorktreeList.noLocalBots',
                'No native bots exist on this computer yet.'
              )}
            </p>
            <Button type="button" size="sm" onClick={onCreateNew}>
              {t(
                'auto.components.sidebar.WorktreeList.createGroupCoordinator',
                'Create group coordinator bot…'
              )}
            </Button>
          </div>
        ) : (
          <div role="radiogroup" className="space-y-1.5">
            {bots.map((bot) => {
              const active = selected === bot.id
              return (
                <button
                  key={bot.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={busy}
                  onClick={() => setSelected(bot.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors',
                    active
                      ? 'border-ring bg-accent text-foreground'
                      : 'border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                  )}
                >
                  <BotAvatar bot={bot} className="size-6 shrink-0 rounded-md text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">{bot.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {bot.agent}
                    </span>
                  </span>
                  {active ? (
                    <Check className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
                  ) : null}
                </button>
              )
            })}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 h-7 px-2 text-xs text-muted-foreground"
              disabled={busy}
              onClick={onCreateNew}
            >
              {t('auto.components.sidebar.WorktreeList.createNewBot', 'Create new bot…')}
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy || !selected}
            onClick={() => {
              if (selected) {
                void onAssign(selected)
              }
            }}
          >
            {busy
              ? t('common.saving', 'Saving…')
              : t('auto.components.sidebar.WorktreeList.assignCoordinator', 'Assign')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
