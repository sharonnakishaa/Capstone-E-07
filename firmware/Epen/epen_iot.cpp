#include "epen_iot.h"
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WiFiManager.h>
#include <string.h>
#include <math.h>
#include "epen_pins.h"
#include "epen_secrets.h"

#define IOT_URL              "https://capstone-e-07.vercel.app/api/sensor"
#define IOT_HTTP_TIMEOUT_MS  5000
#define IOT_TLS_HANDSHAKE_S  10
#define IOT_MAX_AGE_MS       4500
#define IOT_RECONNECT_MS     10000
#define IOT_TASK_STACK       12288
#define IOT_TASK_CORE        0
#define IOT_AP_NAME          "Epen-Setup"
#define IOT_AP_PASS          EPEN_AP_PASS
#define IOT_WIFI_CONNECT_S   10
#define IOT_SETUP_OPEN_MS    300000UL

static QueueHandle_t s_queue = NULL;
static WiFiManager   s_wm;
static uint32_t      s_portal_until = 0;
static bool          s_btn_down = false;
static bool          s_btn_fired = false;
static uint32_t      s_btn_t0 = 0;
static char          s_mac[18];

static const char *const AIR_STATUS[3] = { "AMAN", "WASPADA", "BERBAHAYA" };

static void int_or_null(char *dst, size_t n, int v)
{
    if (v >= 0) snprintf(dst, n, "%d", v);
    else        snprintf(dst, n, "null");
}

static void float_or_null(char *dst, size_t n, float v, const char *fmt, float lo, float hi)
{
    if (!isfinite(v)) { snprintf(dst, n, "null"); return; }
    if (v < lo) v = lo;
    if (v > hi) v = hi;
    snprintf(dst, n, fmt, v);
}

int iot_build_json(const EpenIotData *d, const char *mac, char *out, size_t n)
{
    char kalman[16], base[16], rpm[16], temp[16], hum[16], dust[16];
    int_or_null(kalman, sizeof kalman, d->tvoc_kalman_ppb);
    int_or_null(base,   sizeof base,   d->tvoc_baseline_ppb);
    int_or_null(rpm,    sizeof rpm,    d->fan_rpm);
    float_or_null(temp, sizeof temp, d->temperature_c,    "%.2f", -100.0f, 200.0f);
    float_or_null(hum,  sizeof hum,  d->humidity_percent, "%.1f", 0.0f, 100.0f);
    float_or_null(dust, sizeof dust, d->dust_ugm3,        "%.1f", 0.0f, 99999.0f);

    int duty = d->fan_duty_percent < 0 ? 0 : (d->fan_duty_percent > 100 ? 100 : d->fan_duty_percent);
    int cls  = d->air_class < 0 ? 0 : (d->air_class > 2 ? 2 : d->air_class);
    int raw  = d->tvoc_raw_ppb < 0 ? 0 : d->tvoc_raw_ppb;
    int eco2 = d->eco2_ppm     < 0 ? 0 : d->eco2_ppm;

    int len = snprintf(out, n,
        "{\"mac_address\":\"%s\","
        "\"tvoc_raw_ppb\":%d,"
        "\"tvoc_kalman_ppb\":%s,"
        "\"tvoc_baseline_ppb\":%s,"
        "\"eco2_ppm\":%d,"
        "\"temperature_celsius\":%s,"
        "\"humidity_percent\":%s,"
        "\"dust_outlet_ugm3\":%s,"
        "\"air_status\":\"%s\","
        "\"fan_duty_percent\":%d,"
        "\"fan_rpm\":%s}",
        mac, raw, kalman, base, eco2, temp, hum, dust, AIR_STATUS[cls], duty, rpm);
    if (len < 0 || (size_t)len >= n) return -1;
    return len;
}

static void log_line(const char *s)
{
    char buf[240];
    snprintf(buf, sizeof buf, "%s\r\n", s);
    Serial.print(buf);
}

// task kirim (core 0)
static void iot_task(void *arg)
{
    (void)arg;
    WiFiClientSecure client;
    client.setInsecure();
    client.setHandshakeTimeout(IOT_TLS_HANDSHAKE_S);
    HTTPClient http;
    EpenIotData d;
    char body[512];
    char line[220];
    int last_code = 0;
    uint32_t ok_count = 0;
    uint32_t last_reconnect = millis();

    for (;;) {
        if (xQueueReceive(s_queue, &d, portMAX_DELAY) != pdTRUE) continue;

        if (millis() - d.sample_ms > IOT_MAX_AGE_MS) {
            log_line("# iot: data terlalu lama menunggu, dilewati");
            continue;
        }
        if (WiFi.status() != WL_CONNECTED) {
            if (!iot_wifi_portal_open() && millis() - last_reconnect > IOT_RECONNECT_MS) {
                WiFi.reconnect();
                last_reconnect = millis();
            }
            if (last_code != -1000) log_line("# iot: WiFi belum tersambung, data dilewati");
            last_code = -1000;
            continue;
        }
        if (iot_build_json(&d, s_mac, body, sizeof body) < 0) {
            log_line("# iot: body JSON terlalu panjang, dilewati");
            last_code = -1002;
            continue;
        }
        if (!http.begin(client, IOT_URL)) {
            log_line("# iot: gagal memulai HTTPS");
            last_code = -1001;
            continue;
        }
        http.setConnectTimeout(IOT_HTTP_TIMEOUT_MS);
        http.setTimeout(IOT_HTTP_TIMEOUT_MS);
        http.addHeader("Content-Type", "application/json");
        http.addHeader("x-api-key", EPEN_API_KEY);

        int code = http.POST((uint8_t *)body, strlen(body));
        if (code == 201) {
            ok_count++;
            if (last_code != 201 || ok_count % 60 == 0) {
                snprintf(line, sizeof line,
                         "# iot: terkirim (201), total %lu, heap bebas %u, heap min %u, stack sisa %u",
                         (unsigned long)ok_count, (unsigned)ESP.getFreeHeap(),
                         (unsigned)ESP.getMinFreeHeap(), (unsigned)uxTaskGetStackHighWaterMark(NULL));
                log_line(line);
            }
        } else {
            String why = (code > 0) ? http.getString() : HTTPClient::errorToString(code);
            const char *hint = "";
            if      (code == 400) hint = " [field salah]";
            else if (code == 401) hint = " [cek EPEN_API_KEY]";
            else if (code == 404) hint = " [MAC belum terdaftar]";
            else if (code >= 500) hint = " [error server]";
            snprintf(line, sizeof line, "# iot: gagal %d%s %.120s", code, hint, why.c_str());
            log_line(line);
        }
        last_code = code;
        http.end();
    }
}

static const char *wifi_reason_text(int r)
{
    switch (r) {
        case 2:   return "sesi kedaluwarsa (sinyal lemah?)";
        case 3:   return "diputus router";
        case 4:   return "tidak aktif terlalu lama";
        case 8:   return "ESP32 keluar sendiri";
        case 15:  return "password salah / sinyal lemah";
        case 23:  return "keamanan tidak didukung (WPA3 / enterprise?)";
        case 200: return "sinyal hilang";
        case 201: return "WiFi tidak ditemukan (mati / 5 GHz / jauh)";
        case 202: return "autentikasi gagal (password salah?)";
        case 203: return "asosiasi gagal";
        case 204: return "handshake timeout";
        default:  return "lainnya";
    }
}

void iot_begin(void)
{
    WiFi.onEvent([](WiFiEvent_t, WiFiEventInfo_t info) {
        char line[160];
        int r = info.wifi_sta_disconnected.reason;
        snprintf(line, sizeof line, "# iot: WiFi PUTUS, alasan %d = %s", r, wifi_reason_text(r));
        log_line(line);
    }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
    WiFi.onEvent([](WiFiEvent_t, WiFiEventInfo_t) {
        s_portal_until = 0;
        char line[96];
        snprintf(line, sizeof line, "# iot: WiFi tersambung, IP %s, sinyal %d dBm",
                 WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());
        log_line(line);
    }, ARDUINO_EVENT_WIFI_STA_GOT_IP);

    WiFi.mode(WIFI_STA);
    WiFi.setSleep(false);
    WiFi.setAutoReconnect(true);

    // WiFi tersimpan, gagal -> hotspot Epen-Setup
    pinMode(PIN_WIFI_BTN, INPUT_PULLUP);
    s_wm.setConfigPortalBlocking(false);
    s_wm.setConnectTimeout(IOT_WIFI_CONNECT_S);
    s_wm.setConfigPortalTimeout(IOT_SETUP_OPEN_MS / 1000);
    if (!s_wm.autoConnect(IOT_AP_NAME, IOT_AP_PASS)) {
        s_portal_until = millis() + IOT_SETUP_OPEN_MS;
        log_line("# WiFi: tidak tersambung. Hotspot 'Epen-Setup' dibuka 5 menit");
    } else {
        log_line("# WiFi: tersambung ke WiFi tersimpan. Tahan tombol BOOT 2 detik untuk ganti WiFi");
    }

    String mac = WiFi.macAddress();
    strncpy(s_mac, mac.c_str(), sizeof s_mac - 1);
    s_mac[sizeof s_mac - 1] = '\0';
    char line[96];
    snprintf(line, sizeof line, "# iot: mac_address = %s", s_mac);
    log_line(line);

    s_queue = xQueueCreate(1, sizeof(EpenIotData));
    if (!s_queue) { log_line("# iot: GAGAL membuat antrean"); return; }
    if (xTaskCreatePinnedToCore(iot_task, "epen_iot", IOT_TASK_STACK, NULL, 1, NULL, IOT_TASK_CORE) != pdPASS)
        log_line("# iot: GAGAL membuat task");
}

// panggil tiap loop: layani hotspot + tombol BOOT
void iot_wifi_poll(void)
{
    s_wm.process();

    bool down = (digitalRead(PIN_WIFI_BTN) == LOW);
    if (!down) { s_btn_down = false; s_btn_fired = false; return; }
    if (!s_btn_down) { s_btn_down = true; s_btn_t0 = millis(); return; }
    if (!s_btn_fired && millis() - s_btn_t0 >= 2000) {
        s_btn_fired = true;
        s_wm.startConfigPortal(IOT_AP_NAME, IOT_AP_PASS);
        s_portal_until = millis() + IOT_SETUP_OPEN_MS;
        log_line("# WiFi: hotspot 'Epen-Setup' dibuka, sambung HP lalu buka 192.168.4.1");
    }
}

bool iot_wifi_portal_open(void)
{
    return s_portal_until != 0 && (int32_t)(millis() - s_portal_until) < 0;
}

void iot_publish(const EpenIotData *d)
{
    if (s_queue) xQueueOverwrite(s_queue, d);
}
