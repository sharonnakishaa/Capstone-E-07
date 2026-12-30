#include "epen_kalman.h"
#include "epen_config.h"

void epen_kalman_init(EpenKalman *kf)
{
    kf->x  = EPEN_X0;
    kf->P  = EPEN_P0;
    kf->x5 = EPEN_X0;
}

float epen_kalman_step(EpenKalman *kf, float z, int u)
{
    float tau = u ? EPEN_TAU_UP_S : EPEN_TAU_DOWN_S;
    float a   = EPEN_DT_S / tau;
    float tgt = u ? EPEN_CSS : 0.0f;

    // prediksi
    float x_pred = kf->x + a * (tgt - kf->x);
    float P_pred = (1.0f - a) * (1.0f - a) * kf->P + EPEN_Q;

    // koreksi
    float K = P_pred / (P_pred + EPEN_R);
    kf->x = x_pred + K * (z - x_pred);
    kf->P = (1.0f - K) * P_pred;

    // ramalan
    float xf = kf->x;
    for (int i = 0; i < EPEN_HORIZON_STEPS; i++)
        xf = xf + a * (tgt - xf);
    kf->x5 = xf;

    return kf->x;
}
