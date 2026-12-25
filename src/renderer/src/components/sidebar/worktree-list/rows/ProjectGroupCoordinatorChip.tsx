import React from 'react'
import { BotAvatar } from '@/components/bots/avatars/BotAvatar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { openBotHomeTab, useHostBots, useListedBotItemsNeedingOwner } from '@/lib/bot-catalog'
import { useBotHostOffline } from '@/lib/bot-host-views'
import { useTranslate } from '@/i18n/use-translate'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'

type CoordinatorChipGroup = {
  id: string
  coordinatorBotId?: string
}

export function ProjectGroupCoordinatorChip({
  group
}: {
  group: CoordinatorChipGroup
}): React.JSX.Element | null {
  const t = useTranslate()
  const bots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const botId = group.coordinatorBotId?.trim()
  const bot = botId ? (bots.find((candidate) => candidate.id === botId) ?? null) : null
  const offline = useBotHostOffline(LOCAL_EXECUTION_HOST_ID)
  const needsYou = useListedBotItemsNeedingOwner(bot)
  if (!botId) {
    return null
  }
  const status = !bot
    ? 'missing'
    : offline
      ? 'offline'
      : bot.paused
        ? 'paused'
        : (needsYou ?? 0) > 0
          ? 'needs-you'
          : 'active'
  const statusLabel =
    status === 'missing'
      ? t('auto.components.sidebar.WorktreeList.coordinatorMissing', 'Coordinator unavailable')
      : status === 'offline'
        ? t('auto.components.sidebar.WorktreeList.coordinatorOffline', 'Offline')
        : status === 'paused'
          ? t('auto.components.sidebar.WorktreeList.coordinatorPaused', 'Paused')
          : status === 'needs-you'
            ? t('auto.components.sidebar.WorktreeList.coordinatorNeedsYou', 'Needs you')
            : t('auto.components.sidebar.WorktreeList.coordinatorActive', 'Active')
  const name = bot?.name ?? t('auto.components.sidebar.WorktreeList.coordinator', 'Coordinator')
  const tooltip =
    status === 'missing'
      ? t(
          'auto.components.sidebar.WorktreeList.coordinatorMissingTip',
          'Bound coordinator bot is not available on this computer'
        )
      : t(
          'auto.components.sidebar.WorktreeList.coordinatorTip',
          'Group coordinator: {{name}} — {{status}}',
          { name, status: statusLabel }
        )
  const dotClass =
    status === 'active'
      ? 'bg-primary'
      : status === 'needs-you'
        ? 'bg-destructive'
        : 'bg-muted-foreground/60'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-repo-header-action=""
          disabled={!bot}
          aria-label={tooltip}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (bot) {
              void openBotHomeTab(bot)
            }
          }}
          onKeyDown={(event) => event.stopPropagation()}
          className={cn(
            'inline-flex h-5 max-w-36 min-w-0 shrink-0 items-center gap-1 rounded px-1 text-[10px] leading-4 text-muted-foreground transition-colors',
            bot && 'hover:bg-accent hover:text-foreground',
            !bot && 'cursor-default opacity-70'
          )}
        >
          {bot ? (
            <BotAvatar bot={bot} className="size-4 shrink-0 rounded-[4px] text-[9px]" />
          ) : null}
          <span className="min-w-0 truncate">{name}</span>
          <span className={cn('size-1.5 shrink-0 rounded-full', dotClass)} aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tooltip}</TooltipContent>
    </Tooltip>
  )
}
