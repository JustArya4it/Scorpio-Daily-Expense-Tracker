package com.justarya4it.scorpiodailyexpensetracker;

import android.content.pm.PackageManager;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Android Biometric / Fingerprint authentication plugin for Scorpio Finance.
 */
@CapacitorPlugin(name = "ScorpioBiometric")
public class ScorpioBiometricPlugin extends Plugin {

    private static final int ALLOWED_AUTHENTICATORS =
        BiometricManager.Authenticators.BIOMETRIC_STRONG |
        BiometricManager.Authenticators.BIOMETRIC_WEAK;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        BiometricManager biometricManager = BiometricManager.from(getContext());
        int status = biometricManager.canAuthenticate(ALLOWED_AUTHENTICATORS);
        boolean available = status == BiometricManager.BIOMETRIC_SUCCESS;
        boolean hasEnrolled = status != BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED;

        boolean hasFingerprintFeature = getContext()
            .getPackageManager()
            .hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);

        String biometryType = !available
            ? "none"
            : (hasFingerprintFeature ? "fingerprint" : "biometric");

        String message;
        switch (status) {
            case BiometricManager.BIOMETRIC_SUCCESS:
                message = hasFingerprintFeature
                    ? "Fingerprint / Biometric unlock ready"
                    : "Biometric unlock ready";
                break;
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                message = "No fingerprint or biometric enrolled in Android Settings";
                break;
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
                message = "No biometric hardware detected on this device";
                break;
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                message = "Biometric sensor temporarily unavailable";
                break;
            default:
                message = "Biometric unlock unavailable on this device";
                break;
        }

        JSObject result = new JSObject();
        result.put("available", available);
        result.put("hasEnrolled", hasEnrolled);
        result.put("statusCode", status);
        result.put("biometryType", biometryType);
        result.put("message", message);
        call.resolve(result);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        String title = call.getString("title", "Unlock Scorpio Finance");
        String subtitle = call.getString("subtitle", "Verify your fingerprint to continue");
        String negativeButtonText = call.getString("negativeButtonText", "Use PIN");

        BiometricManager biometricManager = BiometricManager.from(getContext());
        int canAuth = biometricManager.canAuthenticate(ALLOWED_AUTHENTICATORS);
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            JSObject result = new JSObject();
            result.put("authenticated", false);
            result.put("cancelled", false);
            result.put("errorCode", canAuth);
            result.put("errorMessage", "Biometric authentication is not available or not enrolled.");
            call.resolve(result);
            return;
        }

        if (getActivity() == null) {
            call.reject("Activity unavailable for biometric prompt");
            return;
        }

        AtomicBoolean resolved = new AtomicBoolean(false);

        getActivity().runOnUiThread(() -> {
            try {
                Executor executor = ContextCompat.getMainExecutor(getContext());
                BiometricPrompt biometricPrompt = new BiometricPrompt(
                    getActivity(),
                    executor,
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult authResult) {
                            super.onAuthenticationSucceeded(authResult);
                            if (resolved.compareAndSet(false, true)) {
                                JSObject res = new JSObject();
                                res.put("authenticated", true);
                                res.put("cancelled", false);
                                call.resolve(res);
                            }
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                            super.onAuthenticationError(errorCode, errString);
                            if (resolved.compareAndSet(false, true)) {
                                boolean cancelled =
                                    errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
                                    errorCode == BiometricPrompt.ERROR_USER_CANCELED ||
                                    errorCode == BiometricPrompt.ERROR_CANCELED;
                                JSObject res = new JSObject();
                                res.put("authenticated", false);
                                res.put("cancelled", cancelled);
                                res.put("errorCode", errorCode);
                                res.put("errorMessage", errString.toString());
                                call.resolve(res);
                            }
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            super.onAuthenticationFailed();
                            // Let BiometricPrompt keep listening for subsequent attempts until success/cancel/lockout
                        }
                    }
                );

                BiometricPrompt.PromptInfo.Builder promptBuilder = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title != null && !title.isEmpty() ? title : "Unlock Scorpio Finance")
                    .setAllowedAuthenticators(ALLOWED_AUTHENTICATORS)
                    .setNegativeButtonText(
                        negativeButtonText != null && !negativeButtonText.isEmpty()
                            ? negativeButtonText
                            : "Use PIN"
                    );

                if (subtitle != null && !subtitle.isEmpty()) {
                    promptBuilder.setSubtitle(subtitle);
                }

                biometricPrompt.authenticate(promptBuilder.build());
            } catch (Exception e) {
                if (resolved.compareAndSet(false, true)) {
                    JSObject res = new JSObject();
                    res.put("authenticated", false);
                    res.put("cancelled", false);
                    res.put("errorMessage", e.getMessage() != null ? e.getMessage() : "Biometric prompt failed");
                    call.resolve(res);
                }
            }
        });
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        JSObject data = new JSObject();
        data.put("state", "background");
        data.put("timestamp", System.currentTimeMillis());
        notifyListeners("appLifecycle", data);
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        JSObject data = new JSObject();
        data.put("state", "foreground");
        data.put("timestamp", System.currentTimeMillis());
        notifyListeners("appLifecycle", data);
    }
}
