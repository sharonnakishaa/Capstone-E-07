// epen_core.h - fase, deteksi menyolder, Kalman + fuzzy -> PWM
#ifndef EPEN_CORE_H
#define EPEN_CORE_H

#include "epen_config.h"
#include "epen_kalman.h"

#ifdef __cplusplus
extern "C" {
#endif

#define EPEN_TREF_N  (EPEN_TREF_WIN_S / EPEN_TREF_BLOCK_S)

typedef enum { EPEN_WARMUP = 0, EPEN_BASELINE = 1, EPEN_RUN = 2 } EpenPhase;

typedef struct {
    EpenPhase  phase;
    int        tick;
    float      c_base_ppb;              // baseline TVOC
    float      t_base_c;                // baseline suhu
    float      sum_tvoc, sum_t;
    int        n_base;
    EpenKalman kf;
    float      t_hist[EPEN_TREF_N];     // riwayat suhu (acuan u)
    int        t_hist_i;
    float      t_acc;
    int        t_acc_n;
    int        u_state;
    float      xh_hist[EPEN_TREND_S];   // riwayat x_hat (tren)
    int        xh_i, xh_n;
    float      t_fast[EPEN_DT_FAST_S];  // riwayat suhu (pemicu cepat)
    int        tf_i, tf_n;
    float      pwm_prev;
    int        since_u;                 // detik sejak terakhir u = 1
    int        kick_left;               // sisa detik dorongan awal
    int        kick_fast;               // 1 = turun cepat
    float      t_peak;                  // suhu puncak saat menyolder
    float      t_low;                   // suhu terendah sejak solder menjauh
} Epen;

typedef struct {
    EpenPhase phase;
    int   u;
    float z_mgm3;
    float x_hat;
    float x5;
    float delta;
    float x_fuzzy;
    float pwm_percent;    // PWM akhir
    float t_ref_c;
    float pwm_fuzzy;      // PWM mentah fuzzy
} EpenOutput;

void       epen_init(Epen *e);
EpenOutput epen_step(Epen *e, float tvoc_ppb, float temp_c);   // panggil tiap 1 s
void       epen_restart_baseline(Epen *e);
int        epen_pwm_to_duty(float pwm_percent, int max_duty);

#ifdef __cplusplus
}
#endif
#endif
