#include "minjson.h"

#include <ctype.h>
#include <stdlib.h>
#include <string.h>

/* Locate the value start (character after ':') for a standalone object key. */
static const char *find_value(const char *json, const char *key) {
    if (!json || !key) return NULL;
    size_t klen = strlen(key);
    const char *p = json;

    while ((p = strchr(p, '"')) != NULL) {
        if (strncmp(p + 1, key, klen) == 0 && p[1 + klen] == '"') {
            char before = (p == json) ? 0 : p[-1];
            /* key must not be a suffix of a longer key */
            if (!(isalnum((unsigned char)before) || before == '_')) {
                const char *q = p + 1 + klen + 1; /* past closing quote */
                while (*q == ' ' || *q == '\t' || *q == '\n' || *q == '\r') q++;
                if (*q == ':') return q + 1;
            }
        }
        p++;
    }
    return NULL;
}

int mj_get_str(const char *json, const char *key, char *out, size_t outn) {
    if (!out || outn == 0) return 0;
    out[0] = 0;

    const char *v = find_value(json, key);
    if (!v) return 0;
    while (*v == ' ' || *v == '\t' || *v == '\n' || *v == '\r') v++;
    if (*v != '"') return 0;
    v++; /* opening quote */

    size_t i = 0;
    while (*v && *v != '"') {
        char c;
        if (*v == '\\' && v[1]) {
            v++;
            c = v[0];
            if (c == 'u') {
                /* keep a placeholder for unicode escapes, skip the 4 hex digits */
                if (i + 1 < outn) out[i++] = '?';
                v += 4;
            } else {
                if (c == 'n') c = '\n';
                else if (c == 'r') c = '\r';
                else if (c == 't') c = '\t';
                if (i + 1 < outn) out[i++] = c;
            }
        } else {
            c = *v;
            if (i + 1 < outn) out[i++] = c;
        }
        v++;
    }
    out[i] = '\0';
    return 1;
}

int mj_get_num(const char *json, const char *key, double *out) {
    if (!out) return 0;
    const char *v = find_value(json, key);
    if (!v) return 0;
    while (*v == ' ' || *v == '\t' || *v == '\n' || *v == '\r') v++;
    if (!isdigit((unsigned char)*v) && *v != '-' && *v != '+') return 0;
    *out = strtod(v, NULL);
    return 1;
}
