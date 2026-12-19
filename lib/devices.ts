import { prisma } from './prisma'
import { SAMPLE_INTERVAL_SEC } from './sensor'

// Memperkirakan berapa jam kipas sudah menyala sejak filter terakhir dipasang.
export async function filterRuntimeHours(deviceId: string, installedAt: Date | null): Promise<number | null> {
  if (!installedAt) return null
  const [rawSamples, hourly] = await Promise.all([
    prisma.sensor_logs.count({
      where: { device_id: deviceId, fan_duty_percent: { gt: 0 }, recorded_at: { gte: installedAt } },
    }),
    prisma.sensor_hourly.aggregate({
      where: { device_id: deviceId, hour_start: { gte: installedAt } },
      _sum: { fan_running_samples: true },
    }),
  ])
  const samples = rawSamples + (hourly._sum.fan_running_samples ?? 0)
  return Number((samples * SAMPLE_INTERVAL_SEC / 3600).toFixed(2))
}
