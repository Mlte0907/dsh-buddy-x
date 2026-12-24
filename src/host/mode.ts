/**
 * 接入模式：direct（直连 copilot.tencent.com）或 viaMagpie（走本机 Magpie 网关）。
 */
import type { ModeConfig } from '../shared/types.js'
import { configFile, readJsonSafe, writeJsonAtomic } from './storage.js'

export const MAGPIE_BASE = 'http://127.0.0.1:3425'
export const MAGPIE_INSTALL_URL = 'https://github.com/yetone/magpie-releases'

function modeFile(): string {
  return configFile('mode.json')
}

export function readMode(): ModeConfig {
  const data = readJsonSafe<Partial<ModeConfig>>(modeFile())
  return {
    viaMagpie: Boolean(data?.viaMagpie),
    autoCheckin: data?.autoCheckin === true,
  }
}

export function writeMode(patch: Partial<ModeConfig>): ModeConfig {
  const cur = readMode()
  const next: ModeConfig = {
    viaMagpie: patch.viaMagpie === undefined ? cur.viaMagpie : Boolean(patch.viaMagpie),
    autoCheckin: patch.autoCheckin === undefined ? cur.autoCheckin : Boolean(patch.autoCheckin),
  }
  writeJsonAtomic(modeFile(), next, 0o600)
  return next
}

export async function detectMagpie(timeoutMs = 1500): Promise<boolean> {
  try {
    const res = await fetch(`${MAGPIE_BASE}/v1/models`, {
      signal: AbortSignal.timeout(timeoutMs),
    })
    return res.ok
  } catch {
    return false
  }
}
