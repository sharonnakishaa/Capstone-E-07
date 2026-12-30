// Epen.ino - fume extractor: SGP30 + SHT31 -> Kalman -> Fuzzy -> kipas, GP2Y outlet, OLED, dashboard
// Library: Adafruit SGP30, Adafruit SHT31, Adafruit SSD1306, WiFiManager (tzapu)
// Serial 115200: b = ulangi baseline, p<n> = kipas n %, a = otomatis
#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <math.h>
#include <esp_system.h>
#include <Adafruit_SGP30.h>
#include <Adafruit_SHT31.h>
#include "epen_config.h"
#include "epen_core.h"
#include "epen_fuzzy.h"
#include "epen_pins.h"
#include "epen_fan.h"
#include "epen_dust.h"
#include "epen_oled.h"
#include "epen_iot.h"

#define IOT_PERIOD_S  5

static Adafruit_SGP30 sgp;
static Adafruit_SHT31 sht;

static Epen epen;
static int  t_sec = 0;
static unsigned long last_ms = 0;

// bacaan terakhir yang valid
static float g_tvoc = 0.0f, g_temp = 25.0f, g_rh = 50.0f;
static int   g_eco2 = 400;
static int   g_err_sgp = 0, g_err_sht = 0;
static int   g_t_fail_s = 1000, g_rh_fail_s = 1000;
static DustReading g_dust = { false, false, 0, 0.0f, 0.0f };
static float g_manual_pwm = -1.0f;   // < 0 = otomatis

// kelembapan absolut untuk koreksi SGP30
static uint32_t abs_humidity_mgm3(float t, float rh)
{
    float ah = 216.7f * ((rh / 100.0f) * 6.112f * expf((17.62f * t) / (243.12f + t)) / (273.15f + t));
    return (uint32_t)(1000.0f * ah);
}

static void read_sensors(void)
{
    float t  = sht.readTemperature();
    float rh = sht.readHumidity();
    if (!isnan(t))  { g_temp = t;  g_t_fail_s  = 0; } else { g_err_sht++; g_t_fail_s++;  }
    if (!isnan(rh)) { g_rh   = rh; g_rh_fail_s = 0; } else { g_err_sht++; g_rh_fail_s++; }

    if (t_sec % 10 == 0 && !isnan(t) && !isnan(rh))
        sgp.setHumidity(abs_humidity_mgm3(g_temp, g_rh));

    if (sgp.IAQmeasure()) { g_tvoc = (float)sgp.TVOC; g_eco2 = sgp.eCO2; }
    else g_err_sgp++;
}

static void send_to_dashboard(const EpenOutput *o, float rpm)
{
    EpenIotData d;
    d.sample_ms        = millis();
    d.tvoc_raw_ppb     = (int)lroundf(g_tvoc);
    d.eco2_ppm         = g_eco2;
    d.temperature_c    = (g_t_fail_s  >= IOT_PERIOD_S) ? NAN : g_temp;
    d.humidity_percent = (g_rh_fail_s >= IOT_PERIOD_S) ? NAN : g_rh;
    d.fan_duty_percent = (int)lroundf(o->pwm_percent);
    d.fan_rpm          = (int)lroundf(rpm);
    if (o->phase == EPEN_RUN) {
        d.tvoc_kalman_ppb   = (int)lroundf(epen.c_base_ppb + o->x_hat / EPEN_PPB_TO_MGM3);
        d.tvoc_baseline_ppb = (int)lroundf(epen.c_base_ppb);
        d.air_class         = epen_fuzzy_air_class(o->x_hat);
    } else {
        d.tvoc_kalman_ppb   = -1;
        d.tvoc_baseline_ppb = -1;
        d.air_class         = 0;
    }
    d.dust_ugm3 = g_dust.valid ? g_dust.ugm3 : NAN;
    iot_publish(&d);
}

static const char *reset_reason_text(void)
{
    switch (esp_reset_reason()) {
        case ESP_RST_POWERON:  return "baru dinyalakan / upload";
        case ESP_RST_EXT:      return "tombol reset";
        case ESP_RST_SW:       return "reset oleh program";
        case ESP_RST_PANIC:    return "PROGRAM CRASH";
        case ESP_RST_INT_WDT:
        case ESP_RST_TASK_WDT:
        case ESP_RST_WDT:      return "WATCHDOG (program macet)";
        case ESP_RST_BROWNOUT: return "BROWNOUT (tegangan turun)";
        default:               return "lainnya";
    }
}

static void handle_serial(void)
{
    static char buf[16];
    static int  n = 0;
    while (Serial.available()) {
        char c = (char)Serial.read();
        if (c == '\r') continue;
        if (c != '\n') { if (n < (int)sizeof buf - 1) buf[n++] = c; continue; }
        buf[n] = '\0';
        n = 0;
        if (buf[0] == 'b' || buf[0] == 'B') {
            epen_restart_baseline(&epen);
            Serial.println("# baseline diulang: jangan menyolder 30 detik");
        } else if (buf[0] == 'p' || buf[0] == 'P') {
            g_manual_pwm = (float)atof(buf + 1);
            Serial.print("# MANUAL: PWM kipas ");
            Serial.print(g_manual_pwm, 0);
            Serial.println(" % (ketik a untuk otomatis)");
        } else if (buf[0] == 'a' || buf[0] == 'A') {
            g_manual_pwm = -1.0f;
            Serial.println("# kontrol otomatis");
        }
    }
}

// tunggu tanpa menghentikan hotspot WiFi
static void wait_ms(unsigned long ms)
{
    unsigned long t0 = millis();
    while (millis() - t0 < ms) { iot_wifi_poll(); delay(10); }
}

void setup()
{
    fan_begin();                                   // kipas 0 % paling awal
    Serial.begin(115200);
    delay(500);
    Serial.print("# ESP32 menyala, sebab: ");
    Serial.println(reset_reason_text());
    {
        char info[160];
        snprintf(info, sizeof info, "# kipas: PWM GPIO%d %d Hz, tacho GPIO%d, core %s",
                 PIN_FAN_PWM, FAN_PWM_FREQ_HZ, PIN_FAN_TACH, EPEN_CORE3 ? "3.x" : "2.x");
        Serial.println(info);
        snprintf(info, sizeof info, "# debu: LED GPIO%d, Vo GPIO%d, pembagi x%.3f, VOC=%.3f V, K=%.2f, jenuh >= %.2f V",
                 PIN_DUST_LED, PIN_DUST_VO, DUST_DIV_FACTOR, EPEN_DUST_VOC, EPEN_DUST_K, EPEN_DUST_SAT_V);
        Serial.println(info);
    }
    dust_begin();

    iot_begin();                                   // WiFi + hotspot, sebelum menunggu sensor

    Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
    while (!sgp.begin(&Wire)) {
        Serial.println("# ERROR: SGP30 tidak terdeteksi. Cek SDA=21, SCL=22, VCC, GND.");
        wait_ms(2000);
    }
    while (!sht.begin(EPEN_SHT31_ADDR)) {
        Serial.println("# ERROR: SHT31 tidak terdeteksi. Cek SDA/SCL dan alamat 0x44/0x45.");
        wait_ms(2000);
    }
    sht.heater(false);
    float t = sht.readTemperature();
    if (!isnan(t)) { g_temp = t; g_t_fail_s = 0; }

    uint8_t addr = oled_begin();
    if (addr) Serial.printf("# OLED: 0x%02X\n", addr);
    else      Serial.println("# PERINGATAN: OLED tidak terdeteksi, program tetap jalan.");

    epen_init(&epen);
    Serial.println("# Epen mulai. 15 s pemanasan + 30 s baseline: JANGAN menyolder dulu.");
    Serial.println("t,fase,u,tvoc_ppb,suhu_c,rh,z,x_hat,x5,delta,pwm,rpm,duty,x_fuzzy,"
                   "debu_vo,debu_ugm3,debu_jenuh,debu_acuan_vo,debu_alat_ugm3,suhu_acuan,pwm_fuzzy,tvoc_acuan");
    last_ms = millis();
}

void loop()
{
    dust_tick();
    handle_serial();
    iot_wifi_poll();
    if (millis() - last_ms < 1000) return;
    last_ms += 1000;

    // baca sensor
    g_dust = dust_read();
    read_sensors();
    t_sec++;

    // kontrol
    EpenOutput o = epen_step(&epen, g_tvoc, g_temp);
    float pwm_applied = (g_manual_pwm >= 0.0f) ? g_manual_pwm : o.pwm_percent;
    fan_set_percent(pwm_applied);
    float rpm = fan_read_rpm();

    // debu dari alat = debu - acuan ruangan
    float dust_alat = -1.0f;
    static EpenPhase prev_phase = EPEN_WARMUP;
    if (g_dust.valid) {
        if (o.phase == EPEN_BASELINE) {
            if (epen.n_base == 1) dust_base_restart();
            dust_base_add(g_dust.vo_v);
        } else if (o.phase == EPEN_RUN) {
            if (prev_phase == EPEN_BASELINE) {
                dust_base_add(g_dust.vo_v);
                dust_base_finish();
            } else {
                dust_base_track(g_dust.vo_v, (o.u == 0) && (pwm_applied <= 0.0f));
            }
        }
        dust_alat = dust_delta_ugm3(g_dust.vo_v);
    }
    prev_phase = o.phase;

    // CSV
    char row[240];
    char dust_cols[64] = ",,,,";
    if (g_dust.valid) {
        if (dust_alat >= 0.0f)
            snprintf(dust_cols, sizeof dust_cols, "%.3f,%.1f,%d,%.3f,%.1f",
                     g_dust.vo_v, g_dust.ugm3, g_dust.saturated ? 1 : 0, g_dust_base.base_v, dust_alat);
        else
            snprintf(dust_cols, sizeof dust_cols, "%.3f,%.1f,%d,,",
                     g_dust.vo_v, g_dust.ugm3, g_dust.saturated ? 1 : 0);
    }
    snprintf(row, sizeof row, "%d,%d,%d,%.0f,%.2f,%.1f,%.4f,%.4f,%.4f,%.4f,%.1f,%.0f,%d,%.4f,%s,%.2f,%.1f,%.0f",
             t_sec, (int)o.phase, o.u, g_tvoc, g_temp, g_rh,
             o.z_mgm3, o.x_hat, o.x5, o.delta, o.pwm_percent, rpm, g_fan_duty_out, o.x_fuzzy,
             dust_cols, o.t_ref_c, o.pwm_fuzzy, epen.c_base_ppb);
    Serial.println(row);

    // dashboard
    if (t_sec % IOT_PERIOD_S == 0) send_to_dashboard(&o, rpm);

    // OLED
    if (o.phase == EPEN_WARMUP) {
        oled_show_wait(0, EPEN_WARMUP_S - epen.tick);
    } else if (o.phase == EPEN_BASELINE) {
        oled_show_wait(1, EPEN_BASELINE_S - epen.n_base);
    } else {
        char extra[24] = "";
        if (g_manual_pwm >= 0.0f)                snprintf(extra, sizeof extra, "MANUAL p%.0f (ketik a)", g_manual_pwm);
        else if (iot_wifi_portal_open())         snprintf(extra, sizeof extra, "Setup WiFi Epen-Setup");
        else if (WiFi.status() == WL_CONNECTED)  snprintf(extra, sizeof extra, "WiFi OK %d dBm", (int)WiFi.RSSI());
        else                                     snprintf(extra, sizeof extra, "WiFi terputus");
        float dust_show = -1.0f;
        if (g_dust.valid) dust_show = (dust_alat >= 0.0f) ? dust_alat : g_dust.ugm3;
        oled_show_run(epen_fuzzy_air_class(o.x_hat), g_tvoc, pwm_applied, rpm, g_temp, g_rh, dust_show, extra);
    }

    // laporan gagal baca
    if (g_err_sgp || g_err_sht) {
        snprintf(row, sizeof row, "# gagal baca -> SGP30: %d, SHT31: %d", g_err_sgp, g_err_sht);
        Serial.println(row);
        g_err_sgp = g_err_sht = 0;
    }
}
