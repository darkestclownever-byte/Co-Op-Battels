#ifndef AUTH_H
#define AUTH_H

/*
 * Start an auth request on a worker thread.
 *   mode 1 = email/password login   (a = email,    b = password)
 *   mode 2 = email/password sign-up (a = email,    b = password)
 *   mode 3 = Google sign-in         (a = id token, b = unused)
 * Result is delivered to Java via bridge_result() -> MainActivity.onAuthResult().
 */
void auth_start(int mode, const char *a, const char *b);

#endif
