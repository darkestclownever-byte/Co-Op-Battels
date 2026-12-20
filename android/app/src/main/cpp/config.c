#include "config.h"
#include "minjson.h"

#include <stdlib.h>
#include <string.h>

char cfg_api_key[192];
char cfg_web_client_id[192];
char cfg_project_id[96];
int  cfg_ok = 0;

/*
 * The web client (client_type 1) inside oauth_client is what Google
 * Sign-In needs as requestIdToken. Scan the array for it.
 */
static void load_web_client(const char *json, char *out, size_t outn) {
    out[0] = 0;
    const char *oc = strstr(json, "\"oauth_client\"");
    if (!oc) return;

    const char *p = oc;
    const char *limit = oc + 6000; /* oauth_client arrays are small */
    while (p < limit) {
        const char *cid = strstr(p, "\"client_id\"");
        if (!cid || cid > limit) break;

        char id[192];
        if (mj_get_str(cid, "client_id", id, sizeof id)) {
            const char *next = strstr(cid + 11, "\"client_id\"");
            const char *ct   = strstr(cid, "\"client_type\"");
            if (ct && (!next || ct < next)) {
                double t = -1;
                if (mj_get_num(ct, "client_type", &t) && t == 1.0) {
                    strncpy(out, id, outn - 1);
                    out[outn - 1] = 0;
                    return;
                }
            }
        }
        p = cid + 11;
    }
}

int cfg_load(AAssetManager *mgr) {
    cfg_api_key[0] = 0;
    cfg_web_client_id[0] = 0;
    cfg_project_id[0] = 0;
    cfg_ok = 0;

    if (!mgr) return -1;

    AAsset *asset = AAssetManager_open(mgr, "google-services.json",
                                       AASSET_MODE_BUFFER);
    if (!asset) return -1;

    off_t len = AAsset_getLength(asset);
    char *buf = (char *)malloc((size_t)len + 1);
    if (!buf) {
        AAsset_close(asset);
        return -1;
    }
    int rd = (int)AAsset_read(asset, buf, (size_t)len);
    AAsset_close(asset);
    if (rd <= 0) {
        free(buf);
        return -1;
    }
    buf[rd] = '\0';

    mj_get_str(buf, "current_key", cfg_api_key, sizeof cfg_api_key);
    mj_get_str(buf, "project_id", cfg_project_id, sizeof cfg_project_id);
    load_web_client(buf, cfg_web_client_id, sizeof cfg_web_client_id);

    free(buf);
    cfg_ok = cfg_api_key[0] != '\0';
    return cfg_ok ? 0 : -1;
}
