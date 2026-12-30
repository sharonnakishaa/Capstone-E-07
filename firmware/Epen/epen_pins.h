// epen_pins.h - pin ESP32 DevKit V1
#ifndef EPEN_PINS_H
#define EPEN_PINS_H

// I2C: SGP30 0x58, SHT31 0x44, OLED 0x3C
#define PIN_I2C_SDA       21
#define PIN_I2C_SCL       22
#define EPEN_SHT31_ADDR   0x44
#define EPEN_OLED_ADDR    0x3C

// Kipas 4-pin
#define PIN_FAN_PWM       18
#define PIN_FAN_TACH      19        // pull-up 10k ke 3,3 V

// Sensor debu GP2Y
#define PIN_DUST_LED      25
#define PIN_DUST_VO       34        // ADC1, lewat pembagi 8,5k / 14,7k

// Tombol BOOT (setup WiFi)
#define PIN_WIFI_BTN      0

#endif
