import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

test('usage-ledger: baseline, delta accumulation, cycle reset, and hourly peak', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-ledger-'))
  process.env.DSH_BUDDY_X_CONFIG_DIR = dir
  process.env.WORKBUDDY_LEGACY_CONFIG_DIR = path.join(dir, 'no-legacy')
  const { recordDirectUsage } = await import('../lib/host/usage-ledger.js')

  const t1 = new Date('2026-12-24T10:05:00+08:00')
  const t2 = new Date('2026-12-24T10:30:00+08:00')
  const t3 = new Date('2026-12-24T11:15:00+08:00')
  const t4 = new Date('2026-12-24T11:45:00+08:00')

  // First reading only sets baseline (todayUsed = 0)
  const r1 = recordDirectUsage([{ id: 'u1', used: 100 }, { id: 'u2', used: 50 }], t1)
  assert.equal(r1.todayUsed.used, 0)
  assert.equal(r1.hourlyUsage.hours.length, 12)
  assert.equal(r1.hourlyUsage.peak, null)

  // Increment in hour 10: +12.5 on u1, +2.5 on u2 => 15
  const r2 = recordDirectUsage([{ id: 'u1', used: 112.5 }, { id: 'u2', used: 52.5 }], t2)
  assert.equal(r2.todayUsed.used, 15)
  assert.equal(r2.hourlyUsage.peak?.used, 15)

  // Increment in hour 11: +25 on u1 => total 40, peak moves to hour 11
  const r3 = recordDirectUsage([{ id: 'u1', used: 137.5 }, { id: 'u2', used: 52.5 }], t3)
  assert.equal(r3.todayUsed.used, 40)
  assert.equal(r3.hourlyUsage.peak?.used, 25)
  assert.equal(r3.hourlyUsage.peak?.label, '11:00')

  // Billing cycle reset on u1 (137.5 -> 0): must NOT subtract from todayUsed
  const r4 = recordDirectUsage([{ id: 'u1', used: 0 }, { id: 'u2', used: 52.5 }], t4)
  assert.equal(r4.todayUsed.used, 40)

  fs.rmSync(dir, { recursive: true, force: true })
})
