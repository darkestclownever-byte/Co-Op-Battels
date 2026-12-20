#include "jni_bridge.h"
#include "auth.h"
#include "config.h"

#include <android/asset_manager.h>
#include <android/asset_manager_jni.h>
#include <jni.h>
#include <string.h>

/* ---------- cached JVM state (built on the UI thread in bridge_init) ---------- */

static JavaVM  *g_vm          = NULL;
static jobject g_activity     = NULL;  /* global ref: MainActivity instance        */
static jclass  g_activity_cls = NULL;  /* global ref: MainActivity class           */
static jobject g_prefs_ctx    = NULL;  /* global ref: activity used as Context     */
static jclass  g_net_cls      = NULL;  /* global ref: Net class                    */
static jclass  g_sess_cls     = NULL;  /* global ref: Session class                */
static jmethodID g_result_mid = NULL;  /* onAuthResult(IZLjava/lang/String;Ljava/lang/String;)V */
static jmethodID g_post_mid   = NULL;  /* Net.post(String,String) -> String        */
static jmethodID g_put_mid    = NULL;  /* Session.put(Context,String,String)       */

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    (void)reserved;
    g_vm = vm;
    return JNI_VERSION_1_6;
}

/* Get env for the calling thread, attaching it if it is a native worker. */
static JNIEnv *env_get(void) {
    JNIEnv *env = NULL;
    if (!g_vm) return NULL;
    if ((*g_vm)->GetEnv(g_vm, (void **)&env, JNI_VERSION_1_6) == JNI_OK && env)
        return env;
    if ((*g_vm)->AttachCurrentThread(g_vm, &env, NULL) == 0)
        return env;
    return NULL;
}

static void clear_exc(JNIEnv *env) {
    if ((*env)->ExceptionCheck(env)) {
        (*env)->ExceptionDescribe(env);
        (*env)->ExceptionClear(env);
    }
}

void bridge_thread_detach(void) {
    if (!g_vm) return;
    JNIEnv *env = NULL;
    if ((*g_vm)->GetEnv(g_vm, (void **)&env, JNI_VERSION_1_6) == JNI_OK && env)
        (*g_vm)->DetachCurrentThread(g_vm);
}

/* ---------- init ---------- */

void bridge_init(JNIEnv *env, jobject thiz, jobject assetMgr) {
    if (!g_vm) (*env)->GetJavaVM(env, &g_vm);

    if (g_activity) (*env)->DeleteGlobalRef(env, g_activity);
    g_activity = (*env)->NewGlobalRef(env, thiz);

    if (g_prefs_ctx) (*env)->DeleteGlobalRef(env, g_prefs_ctx);
    g_prefs_ctx = (*env)->NewGlobalRef(env, thiz);

    if (g_activity_cls) (*env)->DeleteGlobalRef(env, g_activity_cls);
    jclass cls = (*env)->GetObjectClass(env, thiz);
    g_activity_cls = (jclass)(*env)->NewGlobalRef(env, cls);
    (*env)->DeleteLocalRef(env, cls);

    g_result_mid = (*env)->GetMethodID(env, g_activity_cls, "onAuthResult",
            "(IZLjava/lang/String;Ljava/lang/String;)V");
    clear_exc(env);

    /* Cache helper classes HERE (UI thread) — FindClass from native worker
       threads cannot see the app class loader. */
    if (!g_net_cls) {
        jclass net = (*env)->FindClass(env, "com/ultrahacker/coop/Net");
        if (net) {
            g_net_cls = (jclass)(*env)->NewGlobalRef(env, net);
            g_post_mid = (*env)->GetStaticMethodID(env, net, "post",
                    "(Ljava/lang/String;Ljava/lang/String;)Ljava/lang/String;");
            clear_exc(env);
            (*env)->DeleteLocalRef(env, net);
        } else {
            clear_exc(env);
        }
    }
    if (!g_sess_cls) {
        jclass s = (*env)->FindClass(env, "com/ultrahacker/coop/Session");
        if (s) {
            g_sess_cls = (jclass)(*env)->NewGlobalRef(env, s);
            g_put_mid = (*env)->GetStaticMethodID(env, s, "put",
                    "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;)V");
            clear_exc(env);
            (*env)->DeleteLocalRef(env, s);
        } else {
            clear_exc(env);
        }
    }

    AAssetManager *am = AAssetManager_fromJava(env, assetMgr);
    cfg_load(am);
}

/* ---------- bridge calls ---------- */

void bridge_result(int mode, int ok, const char *msg, const char *email) {
    JNIEnv *env = env_get();
    if (!env || !g_activity || !g_result_mid) return;

    jstring jmsg  = (*env)->NewStringUTF(env, msg ? msg : "");
    jstring jmail = (*env)->NewStringUTF(env, email ? email : "");
    (*env)->CallVoidMethod(env, g_activity, g_result_mid,
                           (jint)mode,
                           ok ? JNI_TRUE : JNI_FALSE,
                           jmsg, jmail);
    clear_exc(env);
    if (jmsg)  (*env)->DeleteLocalRef(env, jmsg);
    if (jmail) (*env)->DeleteLocalRef(env, jmail);
}

int bridge_post(const char *url, const char *body, char *out, size_t outn) {
    if (out && outn) out[0] = 0;
    if (!out || outn == 0) return 0;

    JNIEnv *env = env_get();
    if (!env || !g_net_cls || !g_post_mid) return 0;

    jstring ju = (*env)->NewStringUTF(env, url);
    jstring jb = (*env)->NewStringUTF(env, body);
    jstring jr = (jstring)(*env)->CallStaticObjectMethod(env, g_net_cls, g_post_mid, ju, jb);
    clear_exc(env);

    int got = 0;
    if (jr) {
        const char *s = (*env)->GetStringUTFChars(env, jr, NULL);
        if (s) {
            strncpy(out, s, outn - 1);
            out[outn - 1] = 0;
            got = out[0] != 0;
            (*env)->ReleaseStringUTFChars(env, jr, s);
        }
        (*env)->DeleteLocalRef(env, jr);
    }
    if (ju) (*env)->DeleteLocalRef(env, ju);
    if (jb) (*env)->DeleteLocalRef(env, jb);
    return got;
}

void bridge_prefs_set(const char *key, const char *val) {
    JNIEnv *env = env_get();
    if (!env || !g_sess_cls || !g_put_mid || !g_prefs_ctx) return;

    jstring jk = (*env)->NewStringUTF(env, key);
    jstring jv = (*env)->NewStringUTF(env, val);
    (*env)->CallStaticVoidMethod(env, g_sess_cls, g_put_mid, g_prefs_ctx, jk, jv);
    clear_exc(env);
    if (jk) (*env)->DeleteLocalRef(env, jk);
    if (jv) (*env)->DeleteLocalRef(env, jv);
}

/* ---------- native methods exported to MainActivity.java ---------- */

JNIEXPORT void JNICALL
Java_com_ultrahacker_coop_MainActivity_nativeInit(JNIEnv *env, jobject thiz,
                                                  jobject assetMgr) {
    bridge_init(env, thiz, assetMgr);
}

JNIEXPORT void JNICALL
Java_com_ultrahacker_coop_MainActivity_nativeAuth(JNIEnv *env, jobject thiz,
                                                  jint mode, jstring jemail,
                                                  jstring jpass) {
    (void)thiz;
    const char *email = NULL;
    const char *pass  = NULL;
    if (jemail) email = (*env)->GetStringUTFChars(env, jemail, NULL);
    if (jpass)  pass  = (*env)->GetStringUTFChars(env, jpass, NULL);

    auth_start((int)mode, email, pass);

    if (jemail && email) (*env)->ReleaseStringUTFChars(env, jemail, email);
    if (jpass && pass)   (*env)->ReleaseStringUTFChars(env, jpass, pass);
}

JNIEXPORT void JNICALL
Java_com_ultrahacker_coop_MainActivity_nativeGoogle(JNIEnv *env, jobject thiz,
                                                    jstring jtok) {
    (void)thiz;
    const char *tok = NULL;
    if (jtok) tok = (*env)->GetStringUTFChars(env, jtok, NULL);

    auth_start(3, tok, NULL);

    if (jtok && tok) (*env)->ReleaseStringUTFChars(env, jtok, tok);
}

JNIEXPORT jstring JNICALL
Java_com_ultrahacker_coop_MainActivity_nativeGetWebClientId(JNIEnv *env,
                                                            jobject thiz) {
    (void)thiz;
    return (*env)->NewStringUTF(env, cfg_web_client_id);
}
