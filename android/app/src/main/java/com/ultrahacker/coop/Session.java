package com.ultrahacker.coop;

import android.content.Context;

/** Key-value session storage, called from C through JNI. */
public final class Session {

    private Session() {}

    private static final String PREFS = "coop_session";

    public static void put(Context ctx, String key, String value) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(key, value)
                .apply();
    }

    public static String get(Context ctx, String key) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(key, null);
    }
}
