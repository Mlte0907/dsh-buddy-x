import React from 'react'
import { UsageBadge } from './UsageBadge.js'
import { UsagePanel } from './UsagePanel.js'

export const inject = ['slots']

function GaugeIcon(owner: { size?: number } = {}): React.ReactElement {
  const size = owner.size || 16
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M4.6 18a8 8 0 1 1 14.8 0' }),
    React.createElement('path', { d: 'M12 14.6 15.6 9.4' }),
    React.createElement('circle', { cx: 12, cy: 14.6, r: 1.4, fill: 'currentColor', stroke: 'none' }),
  )
}

export function apply(ctx: any): void {
  try {
    ctx.slots.inject('settings.section', () =>
      ctx.slots.register(
        { name: 'settings.section', id: 'buddy-x-usage', order: 60, label: () => 'WorkBuddy 用量' },
        UsagePanel,
      ),
    )

    try {
      ctx.slots.inject('conversation.input.right', () =>
        ctx.slots.register(
          { name: 'conversation.input.right', id: 'buddy-x-usage-badge', order: 90, inject: () => ({}) },
          UsageBadge,
        ),
      )
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      console.warn(`[dsh-buddy-x] badge slot unavailable: ${msg}`)
    }

    ctx.slots.inject('settings.section.icon', () =>
      ctx.slots.register({ name: 'settings.section.icon', id: 'buddy-x-usage' }, GaugeIcon),
    )
  } catch (error) {
    console.warn('[dsh-buddy-x] client apply failed:', error)
  }
}
