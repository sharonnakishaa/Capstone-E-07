#include "epen_core.h"
#include "epen_fuzzy.h"

// reset riwayat (saat baseline selesai)
static void tref_fill(Epen *e, float t)
{
    for (int i = 0; i < EPEN_TREF_N; i++) e->t_hist[i] = t;
    e->t_hist_i = 0;
    e->t_acc = 0.0f;
    e->t_acc_n = 0;
    e->u_state = 0;
    e->xh_i = 0;
    e->xh_n = 0;
    e->tf_i = 0;
    e->tf_n = 0;
    e->pwm_prev = 0.0f;
    e->since_u = 100000;
    e->kick_left = 0;
    e->kick_fast = 0;
    e->t_peak = 0.0f;
    e->t_low = -1000.0f;
}

// acuan suhu = rata-rata blok terendah
static float tref_update(Epen *e, float t)
{
    e->t_acc += t;
    e->t_acc_n++;
    if (e->t_acc_n >= EPEN_TREF_BLOCK_S) {
        e->t_hist[e->t_hist_i] = e->t_acc / (float)e->t_acc_n;
        e->t_hist_i = (e->t_hist_i + 1) % EPEN_TREF_N;
        e->t_acc = 0.0f;
        e->t_acc_n = 0;
    }
    float m = e->t_hist[0];
    for (int i = 1; i < EPEN_TREF_N; i++) if (e->t_hist[i] < m) m = e->t_hist[i];
    return m;
}

void epen_init(Epen *e)
{
    e->phase = EPEN_WARMUP;
    e->tick = 0;
    e->c_base_ppb = 0.0f;
    e->t_base_c = 0.0f;
    e->sum_tvoc = e->sum_t = 0.0f;
    e->n_base = 0;
    epen_kalman_init(&e->kf);
    tref_fill(e, 0.0f);
}

void epen_restart_baseline(Epen *e)
{
    e->phase = EPEN_BASELINE;
    e->sum_tvoc = e->sum_t = 0.0f;
    e->n_base = 0;
    epen_kalman_init(&e->kf);
}

EpenOutput epen_step(Epen *e, float tvoc_ppb, float temp_c)
{
    EpenOutput o = { e->phase, 0, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.0f };
    e->tick++;

    // fase 0: pemanasan
    if (e->phase == EPEN_WARMUP) {
        if (e->tick >= EPEN_WARMUP_S) e->phase = EPEN_BASELINE;
        o.phase = e->phase;
        return o;
    }

    // fase 1: baseline (diulang bila suhu naik)
    if (e->phase == EPEN_BASELINE) {
        if (e->n_base > 0) {
            float t_mean = e->sum_t / (float)e->n_base;
            if (temp_c - t_mean >= EPEN_DT_ON_C) {
                e->sum_tvoc = e->sum_t = 0.0f;
                e->n_base = 0;
            }
        }
        e->sum_tvoc += tvoc_ppb;
        e->sum_t    += temp_c;
        e->n_base++;
        if (e->n_base >= EPEN_BASELINE_S) {
            e->c_base_ppb = e->sum_tvoc / (float)e->n_base;
            e->t_base_c   = e->sum_t   / (float)e->n_base;
            tref_fill(e, e->t_base_c);
            e->phase = EPEN_RUN;
        }
        o.phase = e->phase;
        return o;
    }

    // fase 2: deteksi menyolder
    float t_ref = tref_update(e, temp_c);
    float dT = temp_c - t_ref;
    float dT_fast = 0.0f;
    if (e->tf_n >= EPEN_DT_FAST_S) dT_fast = temp_c - e->t_fast[e->tf_i];
    e->t_fast[e->tf_i] = temp_c;
    e->tf_i = (e->tf_i + 1) % EPEN_DT_FAST_S;
    if (e->tf_n < EPEN_DT_FAST_S) e->tf_n++;
    int u_was = e->u_state;
    if (!e->u_state) {
        // solder mendekat: naik dari suhu terendah sejak menjauh, atau naik cepat
        if (temp_c < e->t_low) e->t_low = temp_c;
        float ref_on = (t_ref > e->t_low) ? t_ref : e->t_low;
        if (temp_c - ref_on >= EPEN_DT_ON_C || dT_fast >= EPEN_DT_FAST_C) {
            e->u_state = 1;
            e->t_peak = temp_c;
        }
    } else {
        // solder menjauh: turun dari puncak, atau kembali ke suhu ruangan
        if (temp_c > e->t_peak) e->t_peak = temp_c;
        if (e->t_peak - temp_c >= EPEN_DT_FALL_C || (dT < EPEN_DT_OFF_C && dT_fast < EPEN_DT_FAST_C)) {
            e->u_state = 0;
            e->t_low = temp_c;
        }
    }
    int u = e->u_state;
    if (!u_was && u) { e->kick_left = EPEN_KICK_S; e->kick_fast = 0; }   // solder baru terdeteksi
    if (u_was && !u) { e->kick_left = 0; e->kick_fast = 1; }             // solder menjauh: turun cepat
    o.t_ref_c = t_ref;

    // asap di atas baseline
    float z = (tvoc_ppb - e->c_base_ppb) * EPEN_PPB_TO_MGM3;
    if (z < 0.0f) z = 0.0f;

    // Kalman
    epen_kalman_step(&e->kf, z, u);
    o.u = u;
    o.z_mgm3 = z;
    o.x_hat = e->kf.x;
    o.x5 = e->kf.x5;

    // tren ramalan 5 detik: delta = x5 - x_hat
    o.delta = o.x5 - o.x_hat;

    // perubahan nyata 5 detik terakhir, hanya untuk pelacakan baseline (bukan masukan fuzzy)
    float d_meas = 0.0f;
    if (e->xh_n >= EPEN_TREND_S) d_meas = o.x_hat - e->xh_hist[e->xh_i];
    e->xh_hist[e->xh_i] = o.x_hat;
    e->xh_i = (e->xh_i + 1) % EPEN_TREND_S;
    if (e->xh_n < EPEN_TREND_S) e->xh_n++;

    // fuzzy: masukan x_hat dan delta
    o.x_fuzzy = o.x_hat;
    o.pwm_fuzzy = epen_fuzzy_pwm(o.x_hat, o.delta);

    // waktu tunda + naik cepat / turun pelan
    if (u) e->since_u = 0;
    else if (e->since_u < 100000) e->since_u++;
    float target = o.pwm_fuzzy;
    if (e->since_u < EPEN_PURGE_S && target < EPEN_PURGE_PWM) target = EPEN_PURGE_PWM;
    float rate = EPEN_PWM_DOWN_RATE;
    int fast = 0;
    if (e->kick_left > 0) {                        // dorongan awal
        if (target < EPEN_KICK_PWM) target = EPEN_KICK_PWM;
        if (--e->kick_left == 0) e->kick_fast = 1;
    } else if (e->kick_fast) {
        rate = EPEN_KICK_DOWN_RATE;                // turun cepat ke kebutuhan asap
        fast = 1;
    }
    float floor_down = e->pwm_prev - rate * EPEN_DT_S;
    float out = (target > floor_down) ? target : floor_down;
    if (fast && out <= target && !(!u && e->since_u < EPEN_PURGE_S)) e->kick_fast = 0;
    if (out < 0.0f) out = 0.0f;
    if (out > 100.0f) out = 100.0f;
    e->pwm_prev = out;
    o.pwm_percent = out;

    // baseline TVOC mengikuti drift
    float ad = (d_meas < 0.0f) ? -d_meas : d_meas;
    if (!u && e->since_u >= EPEN_TVOC_IDLE_S && ad < EPEN_TVOC_TRACK_DMAX)
        e->c_base_ppb += (tvoc_ppb - e->c_base_ppb) * (EPEN_DT_S / EPEN_TVOC_BASE_TAU_S);

    return o;
}

int epen_pwm_to_duty(float p, int max_duty)
{
    if (p < 0.0f) p = 0.0f;
    if (p > 100.0f) p = 100.0f;
    return (int)(p * (float)max_duty / 100.0f + 0.5f);
}
