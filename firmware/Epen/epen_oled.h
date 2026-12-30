// epen_oled.h - layar OLED 0,96" SSD1306
#ifndef EPEN_OLED_H
#define EPEN_OLED_H

#include <Arduino.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "epen_pins.h"

#define OLED_W 128
#define OLED_H 64

static Adafruit_SSD1306 g_oled(OLED_W, OLED_H, &Wire, -1);
static bool g_oled_ok = false;

static bool oled_probe(uint8_t addr)
{
    Wire.beginTransmission(addr);
    return Wire.endTransmission() == 0;
}

// 0 = OLED tidak ada
static uint8_t oled_begin(void)
{
    uint8_t addr = 0;
    if (oled_probe(EPEN_OLED_ADDR)) addr = EPEN_OLED_ADDR;
    else if (oled_probe(0x3D))      addr = 0x3D;
    if (!addr) return 0;
    if (!g_oled.begin(SSD1306_SWITCHCAPVCC, addr, true, false)) return 0;
    g_oled_ok = true;
    g_oled.clearDisplay();
    g_oled.setTextColor(SSD1306_WHITE);
    g_oled.setTextSize(2);
    g_oled.setCursor(28, 16);
    g_oled.print("EPEN");
    g_oled.setTextSize(1);
    g_oled.setCursor(22, 44);
    g_oled.print("fume extractor");
    g_oled.display();
    return addr;
}

static void oled_line(int row, const char *text)
{
    g_oled.setTextSize(1);
    g_oled.setCursor(0, row * 8);
    g_oled.print(text);
}

// fase 0 / 1
static void oled_show_wait(int phase, int seconds_left)
{
    if (!g_oled_ok) return;
    char buf[24];
    g_oled.clearDisplay();
    g_oled.setTextSize(2);
    g_oled.setCursor(0, 0);
    g_oled.print(phase == 0 ? "PEMANASAN" : "KALIBRASI");
    g_oled.setTextSize(3);
    snprintf(buf, sizeof buf, "%2d s", seconds_left < 0 ? 0 : seconds_left);
    g_oled.setCursor(22, 22);
    g_oled.print(buf);
    oled_line(7, "  JANGAN MENYOLDER");
    g_oled.display();
}

// fase 2
static void oled_show_run(int air_class, float tvoc_ppb, float pwm, float rpm,
                          float temp_c, float rh, float dust_ugm3, const char *extra)
{
    if (!g_oled_ok) return;
    static const char *const STATUS[3] = { "AMAN", "WASPADA", "BERBAHAYA" };
    if (air_class < 0) air_class = 0;
    if (air_class > 2) air_class = 2;
    char buf[24];

    g_oled.clearDisplay();
    g_oled.setTextSize(2);
    g_oled.setCursor(0, 0);
    g_oled.print(STATUS[air_class]);

    snprintf(buf, sizeof buf, "TVOC  %5.0f ppb", tvoc_ppb);
    oled_line(2, buf);
    snprintf(buf, sizeof buf, "Kipas %3.0f%% %5.0frpm", pwm, rpm);
    oled_line(3, buf);
    snprintf(buf, sizeof buf, "Suhu %4.1fC RH %3.0f%%", temp_c, rh);
    oled_line(4, buf);
    if (dust_ugm3 >= 0.0f) {
        snprintf(buf, sizeof buf, "Debu  %5.0f ug/m3", dust_ugm3);
        oled_line(5, buf);
    }
    if (extra && extra[0]) oled_line(7, extra);
    g_oled.display();
}

#endif
