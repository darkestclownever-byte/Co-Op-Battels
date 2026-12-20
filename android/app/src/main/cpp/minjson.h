#ifndef MINJSON_H
#define MINJSON_H

#include <stddef.h>

/*
 * Minimal JSON string/number extractor — enough for Firebase REST responses.
 * Scans for a standalone "key": "value" / "key": number pair.
 * Returns 1 if found (out NUL-terminated), 0 otherwise.
 */
int mj_get_str(const char *json, const char *key, char *out, size_t outn);
int mj_get_num(const char *json, const char *key, double *out);

#endif
