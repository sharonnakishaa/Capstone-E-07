import { DUST_RISE } from './dust-core'
import { RECOMMENDATION } from './recommendations-core'

// Tiga status kualitas udara yang dipakai di seluruh sistem.
export const AIR_STATUSES = ['AMAN', 'WASPADA', 'BERBAHAYA'] as const
export type StatusLabel = typeof AIR_STATUSES[number]

// Label, judul, warna, dan keterangan untuk setiap status kualitas udara.
export const STATUS_META: Record<StatusLabel, {
  label: string
  headline: string
  emoji: string
  color: string
  text_light: string
  description: string
}> = {
  AMAN: {
    label: 'Aman', headline: 'Kualitas Udara Baik', emoji: '🟢', color: '#22C55E', text_light: '#15803D',
    description: 'Kadar TVOC rendah. Ekstraktor bekerja normal.',
  },
  WASPADA: {
    label: 'Waspada', headline: 'Asap Solder Terdeteksi', emoji: '🟠', color: '#F59E0B', text_light: '#B45309',
    description: 'Asap solder terdeteksi. Pastikan inlet dekat titik solder dan menghadap sumber asap.',
  },
  BERBAHAYA: {
    label: 'Berbahaya', headline: 'Kadar Asap Tinggi', emoji: '🔴', color: '#EF4444', text_light: '#DC2626',
    description: 'Kadar TVOC tinggi! Jeda menyolder, periksa posisi alat dan kondisi filter.',
  },
}

// Batas TVOC di atas udara bersih tiap alat untuk status waspada dan berbahaya.
export const TVOC_THRESHOLD_ABOVE_BASELINE_PPB = {
  waspada:   207,
  berbahaya: 359,
}

// Lama pemanasan sensor TVOC setelah alat menyala.
export const SENSOR_WARMUP_SEC = 45

// Pengaturan cara menghitung rata-rata debu outlet yang tampil di dashboard.
export const OUTLET_DUST = {
  window: 30,
}

// Umur data mentah sebelum diringkas per jam dan dihapus.
export const RAW_RETENTION_DAYS = 60

// Jeda kirim data alat, batas alat dianggap mati, dan jeda minimum antar-email peringatan.
export const SAMPLE_INTERVAL_SEC = 5
export const OFFLINE_AFTER_MS    = 15_000
export const ALERT_COOLDOWN_MS   = 15 * 60 * 1000

// Memeriksa apakah sebuah nilai termasuk status kualitas udara yang dikenal.
export function isAirStatus(v: unknown): v is StatusLabel {
  return typeof v === 'string' && (AIR_STATUSES as readonly string[]).includes(v)
}

// Menentukan apakah status tertentu perlu dikirimi email peringatan.
export function shouldNotify(status: StatusLabel): boolean {
  return status === 'WASPADA' || status === 'BERBAHAYA'
}

// Menghitung batas TVOC sebenarnya untuk satu alat, atau null kalau sensornya masih pemanasan.
export function tvocThresholds(baselinePpb: number | null) {
  if (baselinePpb === null) return null
  return {
    waspada:   baselinePpb + TVOC_THRESHOLD_ABOVE_BASELINE_PPB.waspada,
    berbahaya: baselinePpb + TVOC_THRESHOLD_ABOVE_BASELINE_PPB.berbahaya,
  }
}

// Pengaturan umum yang dikirim ke halaman web.
export function getPublicConfig() {
  return {
    statuses:                          STATUS_META,
    tvoc_threshold_above_baseline_ppb: TVOC_THRESHOLD_ABOVE_BASELINE_PPB,
    sensor_warmup_sec:                 SENSOR_WARMUP_SEC,
    outlet_dust:                       OUTLET_DUST,
    dust_rise: {
      window_min:    DUST_RISE.window_ms / 60_000,
      idle_duty_max: DUST_RISE.idle_duty_max,
    },
    recommendation: {
      filter_life_hours:     RECOMMENDATION.filter_life_hours,
      filter_dust_accum_max: RECOMMENDATION.filter_dust_accum_max,
      filter_warn_ratio:     RECOMMENDATION.filter_warn_ratio,
      residue_window_min:    RECOMMENDATION.residue_window_min,
      residue_bad_share:     RECOMMENDATION.residue_bad_share,
      residue_danger_share:  RECOMMENDATION.residue_danger_share,
      residue_min_duty:      RECOMMENDATION.residue_min_duty,
      ref_window_hours:      RECOMMENDATION.ref_window_hours,
      drift_days:            RECOMMENDATION.drift_days,
      baseline_drift_ppb:    RECOMMENDATION.baseline_drift_ppb,
      idle_dust_drift_ugm3:  RECOMMENDATION.idle_dust_drift_ugm3,
      idle_duty_max:         RECOMMENDATION.idle_duty_max,
    },
    poll_interval_ms:                  SAMPLE_INTERVAL_SEC * 1000,
    offline_after_ms:                  OFFLINE_AFTER_MS,
  }
}
