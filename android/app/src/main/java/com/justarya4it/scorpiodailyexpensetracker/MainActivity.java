package com.justarya4it.scorpiodailyexpensetracker;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {
    private View rootContentView;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ScorpioBiometricPlugin.class);
        registerPlugin(ScorpioUpiPlugin.class);
        registerPlugin(ScorpioNotificationPlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        rootContentView = findViewById(android.R.id.content);

        // Apply initial bar contrast based on system night mode before WebView renders
        int nightModeFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean systemIsDark = nightModeFlags == Configuration.UI_MODE_NIGHT_YES;
        applySystemBarsTheme(systemIsDark);

        // Apply status bar / camera cutout / nav bar / software keyboard (IME) insets once natively
        // and consume them so WebView shrinks above the keyboard without double safe-area padding.
        if (rootContentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(rootContentView, (view, windowInsets) -> {
                Insets barsAndCutout = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                view.setPadding(barsAndCutout.left, barsAndCutout.top, barsAndCutout.right, barsAndCutout.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootContentView);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new SystemUiBridge(), "ScorpioSystemUI");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                        "(function(){ window.dispatchEvent(new CustomEvent('scorpioBackPress')); return Boolean(window.__scorpioBackHandled); })()",
                        result -> {
                            if (!"true".equals(result)) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                                setEnabled(true);
                            }
                        }
                    );
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarsTheme(boolean isDark) {
        int barBgColor = isDark ? Color.parseColor("#0F172A") : Color.parseColor("#FFFFFF");
        if (rootContentView != null) {
            rootContentView.setBackgroundColor(barBgColor);
        }
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
            getWindow(),
            getWindow().getDecorView()
        );
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }

    private class SystemUiBridge {
        @JavascriptInterface
        public void setDarkMode(boolean isDark) {
            runOnUiThread(() -> applySystemBarsTheme(isDark));
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {
        // Required marker for Capgo Social Login plugin
    }
}
