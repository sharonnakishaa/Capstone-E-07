// epen_dust.h - sensor debu GP2Y di outlet (pemantauan)
#ifndef EPEN_DUST_H
#define EPEN_DUST_H

#include <Arduino.h>
#include "epen_pins.h"
#include "epen_config.h"

#define DUST_SAMPLING_US   280
#define DUST_DELTA_US      40
#define DUST_PERIOD_US     10000
#define DUST_LED_ON        LOW
#define DUST_LED_OFF       HIGH

typedef struct {
    bool  valid;
    bool  saturated;
    int   n_pulses;
    float vo_v;       // Vo sensor (V)
    float ugm3;       // debu (ug/m3)
} DustReading;

typedef struct {
    bool  valid;
    float base_v;     // Vo udara ruangan
    float sum_v;
    int   n;
    int   idle_s;
} DustBase;

static uint32_t g_dust_sum_mv  = 0;
static uint16_t g_dust_n       = 0;
static uint32_t g_dust_last_us = 0;
static DustBase g_dust_base    = { false, 0.0f, 0.0f, 0, 0 };

static const float DUST_DIV_FACTOR = (EPEN_DUST_R_TOP + EPEN_DUST_R_BOT) / EPEN_DUST_R_BOT;

static void dust_begin(void)
{
    pinMode(PIN_DUST_LED, OUTPUT);
    digitalWrite(PIN_DUST_LED, DUST_LED_OFF);
    analogReadMilliVolts(PIN_DUST_VO);
    g_dust_sum_mv = 0;
    g_dust_n = 0;
    g_dust_last_us = micros();
}

// 1 pulsa tiap 10 ms
static void dust_tick(void)
{
    uint32_t now = micros();
    if (now - g_dust_last_us < DUST_PERIOD_US) return;
    g_dust_last_us = now;

    digitalWrite(PIN_DUST_LED, DUST_LED_ON);
    delayMicroseconds(DUST_SAMPLING_US);
    uint32_t mv = analogReadMilliVolts(PIN_DUST_VO);
    delayMicroseconds(DUST_DELTA_US);
    digitalWrite(PIN_DUST_LED, DUST_LED_OFF);

    if (g_dust_n < 65000) {
        g_dust_sum_mv += mv;
        g_dust_n++;
    }
}

// rata-rata pulsa, panggil tiap 1 s
static DustReading dust_read(void)
{
    DustReading r = { false, false, 0, 0.0f, 0.0f };
    if (g_dust_n == 0) return r;

    float mv = (float)g_dust_sum_mv / (float)g_dust_n;
    r.n_pulses = g_dust_n;
    g_dust_sum_mv = 0;
    g_dust_n = 0;

    r.valid     = true;
    r.vo_v      = (mv / 1000.0f) * DUST_DIV_FACTOR;
    r.saturated = (r.vo_v >= EPEN_DUST_SAT_V);
    float ug    = (r.vo_v - EPEN_DUST_VOC) / EPEN_DUST_K * 1000.0f;
    r.ugm3      = (ug > 0.0f) ? ug : 0.0f;
    return r;
}

// acuan udara ruangan
static void dust_base_restart(void)
{
    g_dust_base.sum_v = 0.0f;
    g_dust_base.n = 0;
}

static void dust_base_add(float vo_v)
{
    g_dust_base.sum_v += vo_v;
    g_dust_base.n++;
}

static void dust_base_finish(void)
{
    if (g_dust_base.n > 0) {
        g_dust_base.base_v = g_dust_base.sum_v / (float)g_dust_base.n;
        g_dust_base.valid  = true;
    }
    g_dust_base.idle_s = 0;
}

static void dust_base_track(float vo_v, bool idle)
{
    if (!g_dust_base.valid) return;
    if (!idle) { g_dust_base.idle_s = 0; return; }
    if (g_dust_base.idle_s < EPEN_DUST_IDLE_S) { g_dust_base.idle_s++; return; }
    g_dust_base.base_v += (vo_v - g_dust_base.base_v) / EPEN_DUST_BASE_TAU_S;
}

// debu dari alat (ug/m3), -1 = belum ada acuan
static float dust_delta_ugm3(float vo_v)
{
    if (!g_dust_base.valid) return -1.0f;
    float d = (vo_v - g_dust_base.base_v) / EPEN_DUST_K * 1000.0f;
    return d > 0.0f ? d : 0.0f;
}

#endif
