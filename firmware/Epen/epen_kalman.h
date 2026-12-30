// epen_kalman.h - Kalman filter 1 state
#ifndef EPEN_KALMAN_H
#define EPEN_KALMAN_H

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    float x;    // estimasi (x_hat)
    float P;    // variansi
    float x5;   // ramalan 5 s
} EpenKalman;

void  epen_kalman_init(EpenKalman *kf);
float epen_kalman_step(EpenKalman *kf, float z_mgm3, int u);

#ifdef __cplusplus
}
#endif
#endif
