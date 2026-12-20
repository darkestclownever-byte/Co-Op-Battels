package com.ultrahacker.coop;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;

/**
 * Thin platform glue — ALL business/auth logic lives in native C
 * (see src/main/cpp: auth.c, config.c, jni_bridge.c).
 *
 * Java only does what the Android platform requires:
 *  - inflating the XML layout
 *  - launching the Google Sign-In intent (Play Services is a Java API)
 *  - HTTP via HttpURLConnection (called back from C through JNI)
 *  - SharedPreferences (called back from C through JNI)
 */
public class MainActivity extends Activity {

    static {
        System.loadLibrary("coop");
    }

    private static final int RC_GOOGLE = 1001;

    private TextView statusView, loginBtn, googleBtn, toggleBtn;
    private EditText emailField, passField;
    private boolean registerMode = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_login);

        statusView = findViewById(R.id.status);
        emailField = findViewById(R.id.email);
        passField  = findViewById(R.id.password);
        loginBtn   = findViewById(R.id.btn_login);
        googleBtn  = findViewById(R.id.btn_google);
        toggleBtn  = findViewById(R.id.btn_toggle);

        nativeInit(getAssets());

        loginBtn.setOnClickListener(v -> submit());
        googleBtn.setOnClickListener(v -> googleSignIn());
        toggleBtn.setOnClickListener(v -> {
            registerMode = !registerMode;
            applyModeUi();
        });
    }

    private void applyModeUi() {
        loginBtn.setText(registerMode ? R.string.btn_register : R.string.btn_login);
        toggleBtn.setText(registerMode ? R.string.switch_to_login : R.string.switch_to_register);
        statusView.setText("");
    }

    private void submit() {
        setBusy(true);
        nativeAuth(registerMode ? 2 : 1,
                emailField.getText().toString().trim(),
                passField.getText().toString());
    }

    private void googleSignIn() {
        String webClientId = nativeGetWebClientId();
        if (webClientId == null || webClientId.isEmpty() || webClientId.startsWith("REPLACE")) {
            statusView.setTextColor(Color.parseColor("#ff8a80"));
            statusView.setText("Google login not configured — put the real google-services.json in assets/");
            return;
        }
        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(webClientId)
                .requestEmail()
                .build();
        GoogleSignInClient client = GoogleSignIn.getClient(this, gso);
        startActivityForResult(client.getSignInIntent(), RC_GOOGLE);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != RC_GOOGLE) return;
        try {
            GoogleSignInAccount account = GoogleSignIn.getSignedInAccountFromIntent(data)
                    .getResult(ApiException.class);
            String idToken = account != null ? account.getIdToken() : null;
            if (idToken == null) {
                showResult(3, false, "Google returned no ID token", "");
                return;
            }
            setBusy(true);
            nativeGoogle(idToken);
        } catch (ApiException e) {
            showResult(3, false, "Google sign-in failed (" + e.getStatusCode() + ")", "");
        }
    }

    /** Called from native C (worker thread) — hops to the UI thread. */
    public void onAuthResult(int mode, boolean ok, String message, String email) {
        runOnUiThread(() -> showResult(mode, ok, message, email));
    }

    private void showResult(int mode, boolean ok, String message, String email) {
        setBusy(false);
        if (ok) {
            statusView.setTextColor(Color.parseColor("#69f0ae"));
            String line = message + (email == null || email.isEmpty() ? "" : " — " + email);
            statusView.setText(line);
            Toast.makeText(this, "Welcome, " +
                    (email == null || email.isEmpty() ? "player" : email), Toast.LENGTH_LONG).show();
        } else {
            statusView.setTextColor(Color.parseColor("#ff8a80"));
            statusView.setText(message);
        }
    }

    private void setBusy(boolean busy) {
        loginBtn.setEnabled(!busy);
        googleBtn.setEnabled(!busy);
        loginBtn.setAlpha(busy ? 0.5f : 1f);
        googleBtn.setAlpha(busy ? 0.5f : 1f);
    }

    // ---- native methods (implemented in cpp/jni_bridge.c) ----
    private native void nativeInit(AssetManager assetManager);
    private native void nativeAuth(int mode, String email, String password);
    private native void nativeGoogle(String idToken);
    private native String nativeGetWebClientId();
}
