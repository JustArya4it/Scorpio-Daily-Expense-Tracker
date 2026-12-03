package com.justarya4it.scorpiodailyexpensetracker;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Native Android UPI intent launcher & Share Sheet intake for Scorpio Finance.
 */
@CapacitorPlugin(name = "ScorpioUpi")
public class ScorpioUpiPlugin extends Plugin {

    private JSObject pendingSharePayload = null;

    @Override
    public void load() {
        super.load();
        if (getActivity() != null && getActivity().getIntent() != null) {
            extractShareFromIntent(getActivity().getIntent(), false);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent != null) {
            extractShareFromIntent(intent, true);
        }
    }

    private synchronized void extractShareFromIntent(Intent intent, boolean notifyJs) {
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) || type == null) {
            return;
        }

        JSObject payload = new JSObject();
        String extraText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String extraSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String combinedText = buildCombinedShareText(extraSubject, extraText);

        if (type.startsWith("image/")) {
            Uri streamUri = getStreamUriExtra(intent);
            if (streamUri == null) return;
            String dataUrl = readAndCompressUriAsDataUrl(streamUri);
            if (dataUrl == null) return;
            payload.put("type", "image");
            payload.put("dataUrl", dataUrl);
            payload.put("mimeType", "image/jpeg");
            if (!combinedText.isEmpty()) {
                payload.put("text", combinedText);
            }
            payload.put("receivedAt", System.currentTimeMillis());
        } else if (type.startsWith("text/")) {
            if (combinedText.isEmpty()) return;
            payload.put("type", "text");
            payload.put("text", combinedText);
            payload.put("receivedAt", System.currentTimeMillis());
        } else {
            return;
        }

        pendingSharePayload = payload;
        // Prevent re-reading same intent on configuration change
        intent.setAction(Intent.ACTION_MAIN);

        if (notifyJs) {
            JSObject eventData = new JSObject();
            eventData.put("hasShare", true);
            notifyListeners("sharedContentReceived", eventData);
        }
    }

    @SuppressWarnings("deprecation")
    private Uri getStreamUriExtra(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    private String buildCombinedShareText(String subject, String text) {
        String s = subject != null ? subject.trim() : "";
        String t = text != null ? text.trim() : "";
        if (!s.isEmpty() && !t.isEmpty() && !t.contains(s)) {
            return s + " - " + t;
        }
        return !t.isEmpty() ? t : s;
    }

    private String readAndCompressUriAsDataUrl(Uri uri) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                BitmapFactory.decodeStream(is, null, bounds);
            }

            int maxDim = 1600;
            int sampleSize = 1;
            while (bounds.outWidth / sampleSize > maxDim || bounds.outHeight / sampleSize > maxDim) {
                sampleSize *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            Bitmap bitmap;
            try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                bitmap = BitmapFactory.decodeStream(is, null, decodeOpts);
            }
            if (bitmap == null) return null;

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 85, baos);
            bitmap.recycle();
            String base64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + base64;
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public synchronized void consumePendingShare(PluginCall call) {
        JSObject result = new JSObject();
        if (pendingSharePayload != null) {
            result.put("hasShare", true);
            result.put("share", pendingSharePayload);
            pendingSharePayload = null;
        } else {
            result.put("hasShare", false);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void getInstalledUpiApps(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay"));
            List<ResolveInfo> resolved = queryUpiActivities(pm, probe);

            List<JSObject> entries = new ArrayList<>();
            for (ResolveInfo info : resolved) {
                if (info.activityInfo == null) continue;
                String pkg = info.activityInfo.packageName;
                String label = info.loadLabel(pm).toString();
                String lower = (pkg + " " + label).toLowerCase(Locale.ROOT);
                boolean isIcici = pkg.equals("com.csam.icici.bank.imobile") ||
                    lower.contains("imobile") ||
                    lower.contains("icici");

                JSObject item = new JSObject();
                item.put("packageName", pkg);
                item.put("label", label);
                item.put("isIcici", isIcici);
                entries.add(item);
            }

            // Place ICICI iMobile first if present, then alphabetical
            Collections.sort(entries, (a, b) -> {
                boolean aIcici = a.optBoolean("isIcici", false);
                boolean bIcici = b.optBoolean("isIcici", false);
                if (aIcici != bIcici) return aIcici ? -1 : 1;
                return a.optString("label", "").compareToIgnoreCase(b.optString("label", ""));
            });

            JSArray arr = new JSArray();
            for (JSObject item : entries) {
                arr.put(item);
            }
            JSObject result = new JSObject();
            result.put("apps", arr);
            call.resolve(result);
        } catch (Exception e) {
            JSObject result = new JSObject();
            result.put("apps", new JSArray());
            result.put("error", e.getMessage());
            call.resolve(result);
        }
    }

    @SuppressWarnings("deprecation")
    private List<ResolveInfo> queryUpiActivities(PackageManager pm, Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0));
        }
        return pm.queryIntentActivities(intent, 0);
    }

    @PluginMethod
    public void launchUpiPayment(PluginCall call) {
        String upiUrl = call.getString("upiUrl", "");
        String packageName = call.getString("packageName", "");

        if (upiUrl == null || upiUrl.trim().isEmpty()) {
            call.reject("Missing UPI payment URI");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(upiUrl.trim()));
            if (packageName != null && !packageName.trim().isEmpty()) {
                intent.setPackage(packageName.trim());
            }

            PackageManager pm = getContext().getPackageManager();
            if (intent.resolveActivity(pm) == null) {
                // Fallback to chooser if preferred package didn't match
                intent.setPackage(null);
                if (intent.resolveActivity(pm) == null) {
                    JSObject res = new JSObject();
                    res.put("launched", false);
                    res.put("status", "NO_UPI_APP");
                    res.put("message", "No UPI app found on this device.");
                    call.resolve(res);
                    return;
                }
            }

            Intent launchIntent = (packageName != null && !packageName.trim().isEmpty())
                ? intent
                : Intent.createChooser(intent, "Pay with UPI App");

            startActivityForResult(call, launchIntent, "upiPaymentCallback");
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("launched", false);
            res.put("status", "ERROR");
            res.put("message", e.getMessage() != null ? e.getMessage() : "Unable to launch UPI app.");
            call.resolve(res);
        }
    }

    @ActivityCallback
    private void upiPaymentCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;

        JSObject out = new JSObject();
        out.put("launched", true);
        out.put("resultCode", result.getResultCode());

        Intent data = result.getData();
        String rawResponse = data != null ? data.getStringExtra("response") : null;
        if (rawResponse == null && data != null) {
            rawResponse = data.getStringExtra("Status");
        }

        Map<String, String> parsed = parseNpciResponse(rawResponse);
        String rawStatus = parsed.getOrDefault("status", "");
        String normalizedStatus;

        if ("SUCCESS".equalsIgnoreCase(rawStatus)) {
            normalizedStatus = "SUCCESS";
        } else if ("SUBMITTED".equalsIgnoreCase(rawStatus) || "PENDING".equalsIgnoreCase(rawStatus)) {
            normalizedStatus = "PENDING";
        } else if ("FAILURE".equalsIgnoreCase(rawStatus) || "FAILED".equalsIgnoreCase(rawStatus)) {
            normalizedStatus = "FAILURE";
        } else if (result.getResultCode() == Activity.RESULT_CANCELED && (rawResponse == null || rawResponse.trim().isEmpty())) {
            // Many bank/UPI apps (including iMobile P2P) return RESULT_CANCELED without response extras
            normalizedStatus = "UNKNOWN";
        } else {
            normalizedStatus = "UNKNOWN";
        }

        out.put("status", normalizedStatus);
        out.put("txnId", parsed.getOrDefault("txnid", ""));
        out.put("txnRef", parsed.getOrDefault("txnref", ""));
        out.put("approvalRefNo", parsed.getOrDefault("approvalrefno", ""));
        out.put("responseCode", parsed.getOrDefault("responsecode", ""));
        out.put("rawResponse", rawResponse != null ? rawResponse : "");
        call.resolve(out);
    }

    private Map<String, String> parseNpciResponse(String response) {
        Map<String, String> map = new HashMap<>();
        if (response == null || response.trim().isEmpty()) {
            return map;
        }
        String[] pairs = response.split("&");
        for (String pair : pairs) {
            int idx = pair.indexOf('=');
            if (idx <= 0) continue;
            try {
                String k = URLDecoder.decode(pair.substring(0, idx), "UTF-8").toLowerCase(Locale.ROOT).trim();
                String v = URLDecoder.decode(pair.substring(idx + 1), "UTF-8").trim();
                map.put(k, v);
            } catch (Exception ignored) {
                String k = pair.substring(0, idx).toLowerCase(Locale.ROOT).trim();
                String v = pair.substring(idx + 1).trim();
                map.put(k, v);
            }
        }
        return map;
    }
}
