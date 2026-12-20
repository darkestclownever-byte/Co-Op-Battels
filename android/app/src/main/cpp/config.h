#ifndef CONFIG_H
#define CONFIG_H

#include <android/asset_manager.h>

/* Parsed out of assets/google-services.json (loaded once at startup). */
extern char cfg_api_key[192];
extern char cfg_web_client_id[192];   /* oauth_client with client_type 1 (web) */
extern char cfg_project_id[96];
extern int  cfg_ok;

/* Returns 0 on success, -1 if the asset is missing/unreadable. */
int cfg_load(AAssetManager *mgr);

#endif
