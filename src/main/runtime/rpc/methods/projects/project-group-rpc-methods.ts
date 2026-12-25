import { defineMethod } from '../../core'
import { writeBotProjectGroupCoordinatorContext } from '../../../../bots/bot-project-group-coordinator'
import { projectRepoVisibilityForClient } from '../../workspace-client-views/repo-visibility-projection'
import {
  ProjectGroupHooksCheck,
  ProjectGroupCoordinatorSync,
  ProjectGroupCreate,
  ProjectGroupImportNested,
  ProjectGroupMoveProject,
  ProjectGroupScanNested,
  ProjectGroupSelector,
  ProjectGroupUpdate,
  ProjectGroupUpdateMany
} from '../../../../../shared/rpc-contract/projects/repo-params'

export const PROJECT_GROUP_METHODS = [
  defineMethod({
    name: 'projectGroup.checkHooks',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupHooksCheck,
    handler: (params, { runtime }) =>
      runtime.checkProjectGroupHooks(params.groupId, { background: params.background })
  }),
  defineMethod({
    name: 'projectGroup.list',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, { runtime }) => ({ groups: runtime.listVisibleProjectGroups() })
  }),
  defineMethod({
    name: 'projectGroup.create',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupCreate,
    handler: async (params, { runtime }) => ({
      group: await runtime.createProjectGroup(params)
    })
  }),
  defineMethod({
    name: 'projectGroup.update',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupUpdate,
    handler: async (params, { runtime }) => ({
      group: await runtime.updateProjectGroup(params.groupId, params.updates)
    })
  }),
  defineMethod({
    name: 'projectGroup.delete',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupSelector,
    handler: async (params, { runtime }) => runtime.deleteProjectGroup(params.groupId)
  }),
  defineMethod({
    name: 'projectGroup.updateMany',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupUpdateMany,
    handler: async (params, { runtime }) => ({
      groups: await runtime.updateProjectGroups(params.mutations)
    })
  }),
  defineMethod({
    name: 'projectGroup.syncCoordinatorContext',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupCoordinatorSync,
    handler: (params, ctx) => {
      if (
        ctx.caller?.kind !== 'desktop' ||
        ctx.clientId !== 'desktop-renderer' ||
        ctx.pairedDeviceId !== undefined ||
        ctx.callerScope !== undefined
      ) {
        throw new Error('A local desktop is required')
      }
      const { runtime } = ctx
      return runtime.bots.withCoordinatorHome(async (deps) => {
        const { botId, groupId, context, action, expectedBotId } = params
        const groups = () => runtime.listVisibleProjectGroups()
        const current = () => groups().find((g) => g.id === groupId)
        const owner = () => groups().find((g) => g.coordinatorBotId === botId)
        const write = writeBotProjectGroupCoordinatorContext
        if (action === 'clear') {
          if (owner()) {
            return { updated: false }
          }
          return { updated: await write(deps, botId, null) }
        }
        const group = current()
        if (!group) {
          throw new Error('Missing group')
        }
        const previous = group.coordinatorBotId ?? null
        if (action === 'unbind') {
          if (previous !== botId) {
            throw new Error('Binding changed')
          }
          if (runtime.bots.list().some((bot) => bot.id === botId)) {
            await write(deps, botId, null)
          }
          return {
            updated: !!(await runtime.updateProjectGroup(groupId, {
              coordinatorBotId: null,
              coordinatorBoundAt: null
            }))
          }
        }
        runtime.bots.assertEnabled()
        if (!context || context.groupId !== groupId || context.groupName !== group.name.trim()) {
          throw new Error('Stale group context')
        }
        if (action === 'sync') {
          if (previous !== botId) {
            return { updated: false }
          }
          return { updated: await write(deps, botId, context) }
        }
        if (previous !== expectedBotId || (owner() && owner()?.id !== groupId)) {
          throw new Error('Binding changed')
        }
        await write(deps, botId, context, true)
        try {
          if (
            !current() ||
            !(await runtime.updateProjectGroup(groupId, {
              coordinatorBotId: botId,
              coordinatorBoundAt: Date.now()
            }))
          ) {
            throw new Error('Missing group')
          }
        } catch (error) {
          if (!owner()) {
            await write(deps, botId, null)
          }
          throw error
        }
        if (
          previous &&
          previous !== botId &&
          runtime.bots.list().some((bot) => bot.id === previous)
        ) {
          await write(deps, previous, null).catch((error) =>
            console.warn('Failed to clear previous coordinator', error)
          )
        }
        return { updated: true }
      })
    }
  }),
  defineMethod({
    name: 'projectGroup.moveProject',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupMoveProject,
    handler: async (params, context) => ({
      repo: projectRepoVisibilityForClient(
        await context.runtime.moveProjectToGroup(
          params.repo,
          params.groupId ?? null,
          params.order,
          params.connectionId
        ),
        context
      )
    })
  }),
  defineMethod({
    name: 'projectGroup.scanNested',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupScanNested,
    handler: async (params, { runtime }) => runtime.scanNestedRepos(params.path)
  }),
  defineMethod({
    name: 'projectGroup.importNested',
    permission: 'workspace',
    share: 'not-shared',
    params: ProjectGroupImportNested,
    handler: async (params, { runtime }) => runtime.importNestedRepos(params)
  })
]
