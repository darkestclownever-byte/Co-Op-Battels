#include "auth.h"
#include "config.h"
#include "jni_bridge.h"
#include "minjson.h"

#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define RESP_MAX 8192

/* ---------- helpers ---------- */

static void jesc(const char *in, char *out, size_t outn) {
    size_t i = 0;
    for (; *in && i + 2 < outn; in++) {
        unsigned char c = (unsigned char)*in;
        if (c == '"' || c == '\\') {
            out[i++] = '\\';
            out[i++] = (char)c;
        } else if (c == '\n') {
            out[i++] = '\\';
            out[i++] = 'n';
        } else if (c == '\r') {
            out[i++] = '\\';
            out[i++] = 'r';
        } else if (c == '\t') {
            out[i++] = '\\';
            out[i++] = 't';
        } else if (c >= 0x20) {
            out[i++] = (char)c;
        }
        /* other control chars are dropped */
    }
    out[i] = '\0';
}

/* Map Firebase error codes to friendly UI copy. */
static const char *friendly(const char *code) {
    if (!code || !code[0]) return "Unexpected server response";
    if (strstr(code, "EMAIL_EXISTS"))        return "This email is already registered";
    if (strstr(code, "EMAIL_NOT_FOUND"))     return "No account found with this email";
    if (strstr(code, "INVALID_PASSWORD") ||
        strstr(code, "INVALID_LOGIN_CREDENTIALS")) return "Incorrect email or password";
    if (strstr(code, "WEAK_PASSWORD"))       return "Password must be at least 6 characters";
    if (strstr(code, "TOO_MANY_ATTEMPTS"))   return "Too many attempts — try again later";
    if (strstr(code, "OPERATION_NOT_ALLOWED")) return "This login method is disabled in Firebase";
    if (strstr(code, "INVALID_IDP") ||
        strstr(code, "MISSING_ID_TOKEN") ||
        strstr(code, "INVALID_ID_TOKEN"))    return "Google sign-in failed — try again";
    if (strstr(code, "API_KEY") ||
        strstr(code, "PROJECT_NOT_PERMITTED")) return "Config error — check google-services.json";
    if (strstr(code, "NETWORK"))             return "Network error — check your internet";
    return code;
}

/* ---------- worker thread ---------- */

struct job {
    int mode;
    char *email;    /* mode 1/2: email ; mode 3: unused */
    char *secret;   /* mode 1/2: password ; mode 3: Google id token */
};

static void *job_run(void *arg) {
    struct job *j = (struct job *)arg;
    char url[512];
    char body[1024];
    const char *email_out = "";

    if (j->mode == 3) {
        /* Google id_token -> Firebase credential exchange (JWT is URL/JSON safe) */
        snprintf(url, sizeof url,
                 "https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=%s",
                 cfg_api_key);
        snprintf(body, sizeof body,
                 "{\"postBody\":\"id_token=%s&providerId=google.com\","
                 "\"requestUri\":\"http://localhost\",\"returnSecureToken\":true}",
                 j->secret);
    } else {
        char esc1[512], esc2[512];
        jesc(j->email, esc1, sizeof esc1);
        jesc(j->secret, esc2, sizeof esc2);
        snprintf(body, sizeof body,
                 "{\"email\":\"%s\",\"password\":\"%s\",\"returnSecureToken\":true}",
                 esc1, esc2);
        if (j->mode == 2) {
            snprintf(url, sizeof url,
                     "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=%s",
                     cfg_api_key);
        } else {
            snprintf(url, sizeof url,
                     "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=%s",
                     cfg_api_key);
        }
        email_out = j->email;
    }

    if (!cfg_api_key[0]) {
        bridge_result(j->mode, 0,
                      "Missing google-services.json — add it to app/src/main/assets/", "");
    } else {
        char resp[RESP_MAX];
        resp[0] = 0;
        if (!bridge_post(url, body, resp, sizeof resp) || !resp[0]) {
            bridge_result(j->mode, 0, "Network error — check your internet", "");
        } else {
            char tok[2048];
            tok[0] = 0;
            mj_get_str(resp, "idToken", tok, sizeof tok);
            if (tok[0]) {
                char refresh[512], mail[256];
                refresh[0] = 0;
                mail[0] = 0;
                mj_get_str(resp, "refreshToken", refresh, sizeof refresh);
                if (!mj_get_str(resp, "email", mail, sizeof mail) || !mail[0]) {
                    strncpy(mail, email_out, sizeof mail - 1);
                    mail[sizeof mail - 1] = 0;
                }
                bridge_prefs_set("id_token", tok);
                if (refresh[0]) bridge_prefs_set("refresh_token", refresh);
                bridge_prefs_set("email", mail);
                bridge_result(j->mode, 1,
                              j->mode == 2 ? "Account created successfully"
                                           : "Login successful",
                              mail);
            } else {
                char msg[512];
                msg[0] = 0;
                mj_get_str(resp, "message", msg, sizeof msg);
                bridge_result(j->mode, 0, friendly(msg), "");
            }
        }
    }

    free(j->email);
    free(j->secret);
    free(j);
    bridge_thread_detach();
    return NULL;
}

/* ---------- entry point (called from JNI on the UI thread) ---------- */

void auth_start(int mode, const char *a, const char *b) {
    /* instant local validation — no thread needed */
    if (mode == 3) {
        if (!a || !a[0]) {
            bridge_result(mode, 0, "Google sign-in failed — no token", "");
            return;
        }
    } else {
        const char *at = a ? strchr(a, '@') : NULL;
        if (!at || !strchr(at, '.')) {
            bridge_result(mode, 0, "Enter a valid email address", "");
            return;
        }
        if (!b || strlen(b) < 6) {
            bridge_result(mode, 0, "Password must be at least 6 characters", "");
            return;
        }
    }

    struct job *j = (struct job *)malloc(sizeof *j);
    if (!j) {
        bridge_result(mode, 0, "Out of memory", "");
        return;
    }
    j->mode = mode;
    j->email = strdup(a ? a : "");
    j->secret = strdup(b ? b : "");
    if (!j->email || !j->secret) {
        free(j->email);
        free(j->secret);
        free(j);
        bridge_result(mode, 0, "Out of memory", "");
        return;
    }

    pthread_t th;
    if (pthread_create(&th, NULL, job_run, j) != 0) {
        free(j->email);
        free(j->secret);
        free(j);
        bridge_result(mode, 0, "Could not start login thread", "");
        return;
    }
    pthread_detach(th);
}
