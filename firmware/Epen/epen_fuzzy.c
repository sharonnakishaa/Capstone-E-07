#include "epen_fuzzy.h"
#include "epen_config.h"

// keanggotaan bahu - segitiga - bahu
static void three_classes(float v, float a, float c, float m[3])
{
    float b = 0.5f * (a + c);
    if (v <= a)       { m[0] = 1.0f;               m[1] = 0.0f;               m[2] = 0.0f; }
    else if (v < b)   { m[0] = (b - v) / (b - a);  m[1] = (v - a) / (b - a);  m[2] = 0.0f; }
    else if (v == b)  { m[0] = 0.0f;               m[1] = 1.0f;               m[2] = 0.0f; }
    else if (v < c)   { m[0] = 0.0f;               m[1] = (c - v) / (c - b);  m[2] = (v - b) / (c - b); }
    else              { m[0] = 0.0f;               m[1] = 0.0f;               m[2] = 1.0f; }
}

float epen_fuzzy_pwm(float x_hat, float delta)
{
    // baris: Bersih, Sedang, Kotor | kolom: Turun, Stabil, Naik
    static const float RULE[3][3] = {
        { EPEN_PWM_MIN,  EPEN_PWM_MIN, EPEN_PWM_MED  },
        { EPEN_PWM_LOW,  EPEN_PWM_MED, EPEN_PWM_HIGH },
        { EPEN_PWM_HIGH, EPEN_PWM_MAX, EPEN_PWM_MAX  }
    };
    float mx[3], md[3];
    three_classes(x_hat, EPEN_FZ_X_A, EPEN_FZ_X_C, mx);
    three_classes(delta, EPEN_FZ_D_A, EPEN_FZ_D_C, md);

    float num = 0.0f, den = 0.0f;
    for (int i = 0; i < 3; i++)
        for (int j = 0; j < 3; j++) {
            float w = (mx[i] < md[j]) ? mx[i] : md[j];   // AND = MIN
            num += w * RULE[i][j];
            den += w;
        }
    if (den < 1e-6f) return EPEN_PWM_MAX;
    return num / den;
}

// status = kelas keanggotaan x_hat terbesar (Bersih -> AMAN, Sedang -> WASPADA, Kotor -> BERBAHAYA)
// seri -> kelas lebih tinggi. Batasnya 0,475 dan 0,825 mg/m3 (baseline + 207 / + 359 ppb)
int epen_fuzzy_air_class(float x_hat)
{
    float m[3];
    three_classes(x_hat, EPEN_FZ_X_A, EPEN_FZ_X_C, m);
    int k = 0;
    if (m[1] >= m[k]) k = 1;
    if (m[2] >= m[k]) k = 2;
    return k;
}
