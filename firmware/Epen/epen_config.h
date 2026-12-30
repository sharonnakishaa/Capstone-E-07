// epen_config.h - semua angka penyetelan Epen
#ifndef EPEN_CONFIG_H
#define EPEN_CONFIG_H

// Waktu
#define EPEN_DT_S              1.0f      // periode kontrol (s)
#define EPEN_WARMUP_S          15        // fase 0: pemanasan SGP30
#define EPEN_BASELINE_S        30        // fase 1: rekam udara bersih

// Konversi TVOC
#define EPEN_PPB_TO_MGM3       0.002295f

// Deteksi menyolder (u)
#define EPEN_DT_ON_C           0.5f      // u = 1 bila T - T_acuan >= ini
#define EPEN_DT_OFF_C          0.3f      // u = 0 bila T - T_acuan < ini
#define EPEN_TREF_WIN_S        180       // acuan = suhu terendah 3 menit
#define EPEN_TREF_BLOCK_S      10
#define EPEN_DT_FAST_C         0.3f      // pemicu cepat: naik 0,3 C
#define EPEN_DT_FAST_S         10        // dalam 10 s
#define EPEN_DT_FALL_C         0.3f      // solder menjauh: suhu turun 0,3 C dari puncak

// Keluaran kipas
#define EPEN_PWM_DOWN_RATE     2.0f      // turun maks (% per s)
#define EPEN_PURGE_S           10        // waktu tunda setelah menyolder (s)
#define EPEN_PURGE_PWM         50.0f     // PWM minimal selama waktu tunda (%)
#define EPEN_KICK_S            10        // dorongan awal: lama kipas penuh saat mulai menyolder (s)
#define EPEN_KICK_PWM          100.0f    // PWM dorongan awal (%)
#define EPEN_KICK_DOWN_RATE    10.0f     // turun cepat setelah dorongan / solder menjauh (% per s)

// Baseline TVOC mengikuti drift
#define EPEN_TVOC_IDLE_S       120       // tidak menyolder selama (s)
#define EPEN_TVOC_BASE_TAU_S   120.0f    // kecepatan mengikuti (s)
#define EPEN_TVOC_TRACK_DMAX   0.01f     // |delta| maks dianggap datar

// Kalman
#define EPEN_CSS               1.54f     // mg/m3
#define EPEN_TAU_UP_S          73.0f
#define EPEN_TAU_DOWN_S        37.0f
#define EPEN_Q                 0.001f
#define EPEN_R                 0.0034f
#define EPEN_X0                0.0f
#define EPEN_P0                0.01f
#define EPEN_HORIZON_STEPS     5         // ramalan 5 s
#define EPEN_TREND_S           5         // perubahan nyata 5 s, hanya untuk pelacakan baseline

// Fuzzy
// Masukan 1 = x_hat, masukan 2 = delta = x5 - x_hat
#define EPEN_FZ_X_A            0.30f     // mg/m3 di atas baseline: Bersih penuh  (131 ppb)
#define EPEN_FZ_X_C            1.00f     // mg/m3 di atas baseline: Kotor penuh   (436 ppb); Sedang penuh 0,65 (283 ppb)
#define EPEN_FZ_D_A           (-0.05f)   // Turun / Stabil / Naik
#define EPEN_FZ_D_C            0.05f
#define EPEN_PWM_MIN           0.0f
#define EPEN_PWM_LOW           30.0f
#define EPEN_PWM_MED           50.0f
#define EPEN_PWM_HIGH          75.0f
#define EPEN_PWM_MAX           100.0f

// Sensor debu GP2Y (outlet)
#define EPEN_DUST_R_TOP        8500.0f   // Vo -> GPIO34
#define EPEN_DUST_R_BOT        14700.0f  // GPIO34 -> GND
#define EPEN_DUST_VOC          0.236f    // V udara bersih
#define EPEN_DUST_K            5.0f      // V per mg/m3
#define EPEN_DUST_SAT_V        3.5f      // batas jenuh (V)
#define EPEN_DUST_IDLE_S       60        // acuan ruangan diperbarui setelah menganggur (s)
#define EPEN_DUST_BASE_TAU_S   300.0f

#endif
