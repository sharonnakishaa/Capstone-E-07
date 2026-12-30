// epen_fuzzy.h - fuzzy Sugeno 9 aturan
#ifndef EPEN_FUZZY_H
#define EPEN_FUZZY_H

#ifdef __cplusplus
extern "C" {
#endif

float epen_fuzzy_pwm(float x_hat, float delta);   // -> PWM 0..100 %
int   epen_fuzzy_air_class(float x_hat);          // 0 AMAN, 1 WASPADA, 2 BERBAHAYA

#ifdef __cplusplus
}
#endif
#endif
