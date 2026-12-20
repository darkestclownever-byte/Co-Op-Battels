#ifndef JNI_BRIDGE_H
#define JNI_BRIDGE_H

#include <jni.h>
#include <stddef.h>

/* One-time init: caches refs + loads google-services.json via the asset manager. */
void bridge_init(JNIEnv *env, jobject thiz, jobject assetMgr);

/* Deliver an auth result to MainActivity.onAuthResult(mode, ok, msg, email). */
void bridge_result(int mode, int ok, const char *msg, const char *email);

/* HTTPS POST via java Net.post(). Returns 1 with body copied to out, 0 on failure. */
int bridge_post(const char *url, const char *body, char *out, size_t outn);

/* Session storage via java Session.put(). */
void bridge_prefs_set(const char *key, const char *val);

/* Call at the end of every native worker thread that called bridge_* functions. */
void bridge_thread_detach(void);

#endif
