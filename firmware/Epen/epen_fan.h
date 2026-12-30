// epen_fan.h - PWM 25 kHz + RPM tacho
#ifndef EPEN_FAN_H
#define EPEN_FAN_H

#include <Arduino.h>
#include "epen_pins.h"

#define FAN_PWM_FREQ_HZ          25000
#define FAN_PWM_BITS             8
#define FAN_PWM_MAX_DUTY         255
#define FAN_PWM_CHANNEL          0      // core 2.x
#define FAN_TACH_PULSES_PER_REV  2
#define FAN_TACH_MIN_US          2500   // saring derau tacho

// core ESP32 2.x / 3.x
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
#define EPEN_CORE3 1
#else
#define EPEN_CORE3 0
#endif

static volatile uint32_t g_fan_pulses = 0;
static volatile uint32_t g_tach_last_us = 0;
static volatile int      g_tach_state = 1;
static int g_fan_duty_out = -1;

static void IRAM_ATTR fan_tach_isr(void)
{
    uint32_t now = micros();
    int level = digitalRead(PIN_FAN_TACH);
    if (level == g_tach_state) return;
    if (now - g_tach_last_us < FAN_TACH_MIN_US) return;
    g_tach_last_us = now;
    g_tach_state = level;
    if (level == 0) g_fan_pulses++;
}

static void fan_set_percent(float pwm_percent)
{
    if (pwm_percent < 0.0f)   pwm_percent = 0.0f;
    if (pwm_percent > 100.0f) pwm_percent = 100.0f;
    int duty = (int)(pwm_percent * FAN_PWM_MAX_DUTY / 100.0f + 0.5f);
    g_fan_duty_out = duty;
#if EPEN_CORE3
    ledcWrite(PIN_FAN_PWM, duty);
#else
    ledcWrite(FAN_PWM_CHANNEL, duty);
#endif
}

static void fan_begin(void)
{
#if EPEN_CORE3
    ledcAttach(PIN_FAN_PWM, FAN_PWM_FREQ_HZ, FAN_PWM_BITS);
#else
    ledcSetup(FAN_PWM_CHANNEL, FAN_PWM_FREQ_HZ, FAN_PWM_BITS);
    ledcAttachPin(PIN_FAN_PWM, FAN_PWM_CHANNEL);
#endif
    fan_set_percent(0.0f);
    pinMode(PIN_FAN_TACH, INPUT_PULLUP);
    g_tach_state = digitalRead(PIN_FAN_TACH);
    attachInterrupt(digitalPinToInterrupt(PIN_FAN_TACH), fan_tach_isr, CHANGE);
}

// RPM rata-rata sejak panggilan sebelumnya
static float fan_read_rpm(void)
{
    static uint32_t last_pulses = 0;
    static uint32_t last_ms = 0;
    uint32_t now_ms = millis();
    uint32_t pulses = g_fan_pulses;
    uint32_t dp = pulses - last_pulses;
    uint32_t dt = now_ms - last_ms;
    last_pulses = pulses;
    last_ms = now_ms;
    if (dt == 0) return 0.0f;
    return (float)dp * 60000.0f / ((float)FAN_TACH_PULSES_PER_REV * (float)dt);
}

#endif
