package com.justarya4it.scorpiodailyexpensetracker;

import android.app.Activity;
import android.content.ClipData;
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

    private static final int MAX_SHARED_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB guard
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
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            return;
        }

        JSObject payload = new JSObject();
        String extraText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String extraSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String clipText = extractClipText(intent.getClipData());
        String combinedText = buildCombinedShareText(extraSubject, extraText != null ? extraText : clipText);

        Uri imageUri = extractFirstSharedUri(intent);
        String type = intent.getType();
        String resolvedMime = imageUri != null ? getContext().getContentResolver().getType(imageUri) : null;

        boolean looksLikeImage =
            imageUri != null &&
            (
                (type != null && (type.startsWith("image/") || "*/*".equals(type) || "application/octet-stream".equals(type))) ||
                (resolvedMime != null && resolvedMime.startsWith("image/"))
            );

        if (looksLikeImage && imageUri != null) {
            String dataUrl = readAndCompressUriAsDataUrl(imageUri);
            if (dataUrl != null) {
                payload.put("type", "image");
                payload.put("dataUrl", dataUrl);
                payload.put("mimeType", "image/jpeg");
                if (!combinedText.isEmpty()) {
                    payload.put("text", combinedText);
                }
                payload.put("receivedAt", System.currentTimeMillis());
            } else if (!combinedText.isEmpty()) {
                payload.put("type", "text");
                payload.put("text", combinedText);
                payload.put("receivedAt", System.currentTimeMillis());
            } else {
                return;
            }
        } else if (!combinedText.isEmpty()) {
            payload.put("type", "text");
            payload.put("text", combinedText);
            payload.put("receivedAt", System.currentTimeMillis());
        } else {
            return;
        }

        pendingSharePayload = payload;
        // Prevent re-reading the exact same intent on configuration changes
        intent.setAction(Intent.ACTION_MAIN);

        if (notifyJs) {
            JSObject eventData = new JSObject();
            eventData.put("hasShare", true);
            notifyListeners("sharedContentReceived", eventData);
        }
    }

    @SuppressWarnings("deprecation")
    private Uri extractFirstSharedUri(Intent intent) {
        Uri single = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            single = intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        } else {
            single = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        }
        if (single != null) return single;

        if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            ArrayList<Uri> multi;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                multi = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class);
            } else {
                multi = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            }
            if (multi != null && !multi.isEmpty() && multi.get(0) != null) {
                return multi.get(0);
            }
        }

        ClipData clip = intent.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) {
                Uri clipUri = clip.getItemAt(i).getUri();
                if (clipUri != null) {
                    return clipUri;
                }
            }
        }
        return null;
    }

    private String extractClipText(ClipData clip) {
        if (clip == null || clip.getItemCount() == 0) return "";
        CharSequence cs = clip.getItemAt(0).getText();
        return cs != null ? cs.toString().trim() : "";
    }

    private String buildCombinedShareText(String subject, String text) {
        String s = subject != null ? subject.trim() : "";
        String t = text != null ? text.trim() : "";
        if (!s.isEmpty() && !t.isEmpty() && !t.contains(s)) {
            return s + " - " + t;
        }
        return !t.isEmpty() ? t : s;
    }

    /**
     * Reads the shared ContentProvider URI in a single pass (one-shot pipe URIs fail if opened twice)
     * and downscales/compresses it to a lightweight JPEG data URL.
     */
    private String readAndCompressUriAsDataUrl(Uri uri) {
        try {
            byte[] rawBytes;
            try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[16384];
                int total = 0;
                int read;
                while ((read = is.read(chunk)) != -1) {
                    total += read;
                    if (total > MAX_SHARED_IMAGE_BYTES) {
                        return null;
                    }
                    buffer.write(chunk, 0, read);
                }
                rawBytes = buffer.toByteArray();
            }

            if (rawBytes.length == 0) return null;

            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length, bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                return null;
            }

            int maxDim = 1400;
            int sampleSize = 1;
            while (bounds.outWidth / sampleSize > maxDim || bounds.outHeight / sampleSize > maxDim) {
                sampleSize *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            Bitmap bitmap = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length, decodeOpts);
            if (bitmap == null) return null;

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, baos);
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
