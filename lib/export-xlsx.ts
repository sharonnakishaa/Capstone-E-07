import ExcelJS from 'exceljs'
import type { sensor_logs } from '@prisma/client'
import type { DustRise } from '@/lib/dust-core'
import { toWibWallClock } from '@/lib/wib'

// Warna latar dan tulisan judul tabel serta warna garis tabel di file Excel.
const HEADER_FILL  = 'FF1F3864'
const HEADER_FONT  = 'FFFFFFFF'
const BORDER_COLOR = 'FFBFBFBF'

// Gaya garis tipis untuk semua sisi sel tabel.
const thin = { style: 'thin' as const, color: { argb: BORDER_COLOR } }
const ALL_BORDERS: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin }

// Bentuk pengaturan satu kolom di file Excel.
interface Column {
  header: string
  width: number
  numFmt?: string
  value: (log: sensor_logs, rise: DustRise | undefined) => ExcelJS.CellValue
}

// Daftar kolom file Excel beserta judul, lebar, dan format angkanya.
const COLUMNS: Column[] = [
  { header: 'Waktu (WIB)',          width: 20, numFmt: 'yyyy-mm-dd hh:mm:ss', value: l => toWibWallClock(l.recorded_at) },
  { header: 'TVOC Mentah (ppb)',    width: 13, numFmt: '0',   value: l => l.tvoc_raw_ppb },
  { header: 'TVOC Kalman (ppb)',    width: 13, numFmt: '0.0', value: l => l.tvoc_kalman_ppb },
  { header: 'Baseline TVOC (ppb)',  width: 13, numFmt: '0',   value: l => l.tvoc_baseline_ppb },
  { header: 'eCO₂ (ppm)',           width: 11, numFmt: '0',   value: l => l.eco2_ppm },
  { header: 'Suhu (°C)',            width: 10, numFmt: '0.0', value: l => l.temperature_celsius },
  { header: 'RH (%)',               width: 9,  numFmt: '0.0', value: l => l.humidity_percent },
  { header: 'Debu Outlet Mentah (µg/m³)', width: 16, numFmt: '0.0', value: l => l.dust_outlet_ugm3 },
  { header: 'Nilai Diam Debu (µg/m³)',    width: 16, numFmt: '0.0', value: (_, r) => r?.dust_idle_ugm3 },
  { header: 'Kenaikan Debu (µg/m³)',      width: 16, numFmt: '0.0', value: (_, r) => r?.dust_rise_ugm3 },
  { header: 'Status Fuzzy',         width: 13,                value: l => l.air_status },
  { header: 'Duty (%)',             width: 9,  numFmt: '0',   value: l => l.fan_duty_percent },
  { header: 'RPM',                  width: 9,  numFmt: '0',   value: l => l.fan_rpm },
]

// Membuat file Excel berisi log sensor yang rapi dan siap dibuka.
export async function buildSensorLogXlsx(
  logs: sensor_logs[],
  sheetTitle: string,
  rises?: Map<string, DustRise>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'EPEN Dashboard'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet(sheetTitle.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Log Sensor', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  sheet.columns = COLUMNS.map(c => ({ header: c.header, width: c.width }))

  const header = sheet.getRow(1)
  header.height = 32
  header.eachCell(cell => {
    cell.font      = { bold: true, color: { argb: HEADER_FONT } }
    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border    = ALL_BORDERS
  })

  const cellStyles: Partial<ExcelJS.Style>[] = COLUMNS.map(c => ({
    border: ALL_BORDERS,
    ...(c.numFmt && { numFmt: c.numFmt }),
  }))

  for (const log of logs) {
    const rise = rises?.get(log.id.toString())
    const row = sheet.addRow(COLUMNS.map(c => c.value(log, rise) ?? null))
    for (let i = 0; i < COLUMNS.length; i++) {
      row.getCell(i + 1).style = cellStyles[i]
    }
  }

  return Buffer.from(await workbook.xlsx.writeBuffer())
}
