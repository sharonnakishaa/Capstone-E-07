// epen_iot.h - kirim data ke dashboard + setup WiFi lewat HP
#ifndef EPEN_IOT_H
#define EPEN_IOT_H

#include <Arduino.h>

typedef struct {
    uint32_t sample_ms;
    int   tvoc_raw_ppb;
    int   tvoc_kalman_ppb;      // < 0 -> null
    int   tvoc_baseline_ppb;    // < 0 -> null
    int   eco2_ppm;
    float temperature_c;        // NaN -> null
    float humidity_percent;     // NaN -> null
    int   air_class;            // 0 AMAN, 1 WASPADA, 2 BERBAHAYA
    int   fan_duty_percent;
    int   fan_rpm;              // < 0 -> null
    float dust_ugm3;            // NaN -> null
} EpenIotData;

void iot_begin(void);
void iot_publish(const EpenIotData *d);
void iot_wifi_poll(void);
bool iot_wifi_portal_open(void);
int  iot_build_json(const EpenIotData *d, const char *mac, char *out, size_t n);

#endif
