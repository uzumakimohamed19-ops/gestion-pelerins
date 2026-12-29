package com.agencepro.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends BridgeActivity {

    private static final String SHORTCUT_EXTRA_KEY = "ap_shortcut_route";
    private static final String UPDATE_APK_FILENAME = "AgencePro-update.apk";
    private volatile String pendingShortcutRoute = null;
    private volatile boolean isDownloadingApk = false;
    private boolean jsBridgeAttached = false;

    /**
     * Verrouille l'échelle d'affichage et la taille de police système Android
     * afin que la version Capacitor conserve exactement les mêmes proportions
     * que la version PWA, même si le téléphone a un grossissement police/affichage activé.
     */
    @Override
    protected void attachBaseContext(Context newBase) {
        Configuration overrideConfig = new Configuration(newBase.getResources().getConfiguration());
        overrideConfig.fontScale = 1.0f;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            int stableDensity = DisplayMetrics.DENSITY_DEVICE_STABLE;
            if (stableDensity > 0 && overrideConfig.densityDpi != stableDensity) {
                overrideConfig.densityDpi = stableDensity;
            }
        }

        Context fixedContext = newBase.createConfigurationContext(overrideConfig);
        super.attachBaseContext(fixedContext);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        captureShortcutFromIntent(getIntent());
        applyNativeWebViewSettings();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyNativeWebViewSettings();
        dispatchPendingShortcutToWebView();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureShortcutFromIntent(intent);
        dispatchPendingShortcutToWebView();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        if (newConfig.fontScale != 1.0f) {
            newConfig.fontScale = 1.0f;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            int stableDensity = DisplayMetrics.DENSITY_DEVICE_STABLE;
            if (stableDensity > 0 && newConfig.densityDpi != stableDensity) {
                newConfig.densityDpi = stableDensity;
            }
        }
        super.onConfigurationChanged(newConfig);
        applyNativeWebViewSettings();
    }

    private void captureShortcutFromIntent(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(SHORTCUT_EXTRA_KEY);
        if (route != null && route.startsWith("/")) {
            pendingShortcutRoute = route;
        }
    }

    private void dispatchPendingShortcutToWebView() {
        final String route = pendingShortcutRoute;
        if (route == null || getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        if (webView == null) return;

        final String safeRoute = route.replace("\\", "").replace("'", "").replace("\"", "");
        webView.post(() -> webView.evaluateJavascript(
            "window.__apPendingShortcutRoute='" + safeRoute + "';" +
            "window.dispatchEvent(new CustomEvent('agencepro:native-shortcut',{detail:{route:'" + safeRoute + "'}}));",
            null
        ));
    }

    private void emitApkProgress(final String status, final int percent, final long loaded, final long total, final String message) {
        if (getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        if (webView == null) return;

        final String safeMsg = message == null
            ? ""
            : message.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        final String js = "window.dispatchEvent(new CustomEvent('agencepro:apk-download-progress',{detail:{" +
            "status:'" + status + "'," +
            "percent:" + percent + "," +
            "loadedBytes:" + loaded + "," +
            "totalBytes:" + total + "," +
            "message:'" + safeMsg + "'" +
            "}}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private File getCachedApkFile() {
        File updatesDir = new File(getCacheDir(), "updates");
        if (!updatesDir.exists()) {
            updatesDir.mkdirs();
        }
        return new File(updatesDir, UPDATE_APK_FILENAME);
    }

    private void launchApkInstaller(final File apkFile) {
        runOnUiThread(() -> {
            try {
                if (apkFile == null || !apkFile.exists()) {
                    emitApkProgress("error", 0, 0, 0, "Fichier APK introuvable.");
                    return;
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
                    emitApkProgress(
                        "needs_permission",
                        100,
                        apkFile.length(),
                        apkFile.length(),
                        "Autorisez Agence Pro à installer des mises à jour, puis revenez ici."
                    );
                    Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                    permIntent.setData(Uri.parse("package:" + getPackageName()));
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(permIntent);
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

                emitApkProgress("installing", 100, apkFile.length(), apkFile.length(), "Ouverture de l'installateur…");
                startActivity(installIntent);
            } catch (Exception e) {
                emitApkProgress("error", 0, 0, 0, "Impossible de lancer l'installation : " + e.getMessage());
            }
        });
    }

    private HttpURLConnection openConnectionWithRedirects(String urlString) throws Exception {
        String currentUrl = urlString;
        for (int hop = 0; hop < 6; hop++) {
            if (currentUrl == null || !currentUrl.startsWith("https://")) {
                throw new IllegalArgumentException("Lien de mise à jour non sécurisé (HTTPS requis).");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "AgencePro-Android");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new IllegalStateException("Redirection invalide.");
                }
                currentUrl = new URL(new URL(currentUrl), location).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("Trop de redirections.");
    }

    private void applyNativeWebViewSettings() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;

        WebSettings settings = webView.getSettings();
        // Neutralise le zoom texte système Android (sinon 115-150% déforme l'interface)
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);

        // Rendu natif sans rebond élastique ni barres de défilement disgracieuses
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);

        if (!jsBridgeAttached) {
            jsBridgeAttached = true;
            webView.addJavascriptInterface(new AgenceProNativeBridge(), "AgenceProNative");
        }
    }

    /**
     * Pont natif léger exposé à window.AgenceProNative :
     * - Synchronisation de la barre de navigation système Android (clair/sombre)
     * - Protection FLAG_SECURE sur les écrans financiers / passeports
     * - Ouverture directe des réglages de l'application (permissions caméra/notifications)
     * - Téléchargement et installation in-app de la nouvelle version APK avec progression 0-100 %
     * - Lecture versionName / versionCode natifs et consommation des App Shortcuts
     */
    private class AgenceProNativeBridge {

        @JavascriptInterface
        public void setNavBarTheme(final String hexColor, final boolean useDarkIcons) {
            runOnUiThread(() -> {
                try {
                    Window window = getWindow();
                    if (window == null) return;
                    int color = Color.parseColor(hexColor);
                    window.setNavigationBarColor(color);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        window.setNavigationBarDividerColor(color);
                    }
                    WindowInsetsControllerCompat controller =
                        new WindowInsetsControllerCompat(window, window.getDecorView());
                    controller.setAppearanceLightNavigationBars(useDarkIcons);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void setSecureScreen(final boolean enabled) {
            runOnUiThread(() -> {
                try {
                    Window window = getWindow();
                    if (window == null) return;
                    if (enabled) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    Uri uri = Uri.fromParts("package", getPackageName(), null);
                    intent.setData(uri);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public String consumePendingShortcut() {
            String route = pendingShortcutRoute;
            pendingShortcutRoute = null;
            return route != null ? route : "";
        }

        /**
         * Vérifie si google-services.json (Firebase FCM) a été compilé dans l'APK.
         * Évite tout crash natif IllegalStateException lors de PushNotifications.register().
         */
        @JavascriptInterface
        public boolean isFirebaseConfigured() {
            try {
                int resId = getResources().getIdentifier("google_app_id", "string", getPackageName());
                if (resId == 0) return false;
                String appId = getResources().getString(resId);
                return appId != null && !appId.trim().isEmpty();
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String getAppVersionInfo() {
            try {
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                String versionName = pInfo.versionName != null ? pInfo.versionName : "1.0.0";
                long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? pInfo.getLongVersionCode()
                    : pInfo.versionCode;
                return "{\"versionName\":\"" + versionName + "\",\"versionCode\":" + versionCode + "}";
            } catch (Exception e) {
                return "{\"versionName\":\"1.0.0\",\"versionCode\":1}";
            }
        }

        @JavascriptInterface
        public void downloadAndInstallApk(final String apkUrl) {
            if (isDownloadingApk) return;
            if (apkUrl == null || !apkUrl.trim().startsWith("https://")) {
                emitApkProgress("error", 0, 0, 0, "Lien de téléchargement APK invalide.");
                return;
            }

            isDownloadingApk = true;
            new Thread(() -> {
                HttpURLConnection conn = null;
                File targetApk = getCachedApkFile();
                File partFile = new File(targetApk.getParentFile(), UPDATE_APK_FILENAME + ".part");
                try {
                    emitApkProgress("downloading", 0, 0, 0, "Connexion au serveur…");
                    conn = openConnectionWithRedirects(apkUrl.trim());
                    int responseCode = conn.getResponseCode();
                    if (responseCode < 200 || responseCode >= 300) {
                        throw new IllegalStateException("Erreur serveur HTTP " + responseCode);
                    }

                    long totalBytes = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                        ? conn.getContentLengthLong()
                        : conn.getContentLength();

                    if (partFile.exists()) partFile.delete();

                    try (InputStream in = new BufferedInputStream(conn.getInputStream(), 262144);
                         BufferedOutputStream out = new BufferedOutputStream(new FileOutputStream(partFile), 262144)) {
                        byte[] buffer = new byte[65536];
                        long downloaded = 0;
                        int read;
                        long lastEmitTime = 0;
                        int lastPercent = -1;

                        while ((read = in.read(buffer)) != -1) {
                            out.write(buffer, 0, read);
                            downloaded += read;

                            int percent = totalBytes > 0
                                ? (int) Math.min(99, (downloaded * 100L) / totalBytes)
                                : 0;
                            long now = System.currentTimeMillis();
                            if (percent != lastPercent && (now - lastEmitTime >= 110 || percent >= 99)) {
                                lastPercent = percent;
                                lastEmitTime = now;
                                emitApkProgress("downloading", percent, downloaded, Math.max(0, totalBytes), "Téléchargement en cours…");
                            }
                        }
                        out.flush();
                    }

                    if (targetApk.exists()) targetApk.delete();
                    if (!partFile.renameTo(targetApk)) {
                        throw new IllegalStateException("Impossible de finaliser le fichier APK.");
                    }

                    emitApkProgress("downloading", 100, targetApk.length(), targetApk.length(), "Téléchargement terminé");
                    launchApkInstaller(targetApk);
                } catch (Exception e) {
                    if (partFile.exists()) partFile.delete();
                    emitApkProgress("error", 0, 0, 0, e.getMessage() != null ? e.getMessage() : "Échec du téléchargement.");
                } finally {
                    if (conn != null) conn.disconnect();
                    isDownloadingApk = false;
                }
            }).start();
        }

        @JavascriptInterface
        public void installCachedApk() {
            launchApkInstaller(getCachedApkFile());
        }

        /**
         * Enregistre un fichier (PDF, ZIP, XLSX, image) directement dans le dossier
         * public Téléchargements/AgencePro via MediaStore.Downloads (Android 10+)
         * sans jamais passer par Chrome. Retourne un JSON { ok, uri, displayPath }.
         */
        @JavascriptInterface
        public String saveFileToDownloads(final String base64Data, final String fileName, final String mimeType) {
            try {
                if (base64Data == null || base64Data.isEmpty()) {
                    return "{\"ok\":false,\"error\":\"Données vides\"}";
                }
                String safeName = (fileName == null || fileName.trim().isEmpty())
                    ? ("Document_" + System.currentTimeMillis() + ".bin")
                    : fileName.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001F]", " ").replaceAll("\\s+", " ").trim();
                String resolvedMime = (mimeType == null || mimeType.trim().isEmpty())
                    ? "application/octet-stream"
                    : mimeType.trim();

                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                Uri savedUri;
                String displayPath = "Téléchargements/AgencePro/" + safeName;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, resolvedMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/AgencePro");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    savedUri = resolver.insert(collection, values);
                    if (savedUri == null) {
                        throw new IllegalStateException("MediaStore.Downloads insert returned null");
                    }

                    try (OutputStream out = resolver.openOutputStream(savedUri)) {
                        if (out == null) throw new IllegalStateException("openOutputStream returned null");
                        out.write(bytes);
                        out.flush();
                    }

                    ContentValues doneValues = new ContentValues();
                    doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(savedUri, doneValues, null, null);
                } else {
                    File baseDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    File targetDir = new File(baseDir != null ? baseDir : getCacheDir(), "AgencePro");
                    if (!targetDir.exists()) targetDir.mkdirs();
                    File targetFile = new File(targetDir, safeName);
                    try (FileOutputStream out = new FileOutputStream(targetFile)) {
                        out.write(bytes);
                        out.flush();
                    }
                    savedUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        targetFile
                    );
                }

                String safeUriStr = savedUri.toString().replace("\\", "\\\\").replace("\"", "\\\"");
                String safePathStr = displayPath.replace("\\", "\\\\").replace("\"", "\\\"");
                return "{\"ok\":true,\"uri\":\"" + safeUriStr + "\",\"displayPath\":\"" + safePathStr + "\"}";
            } catch (Exception e) {
                String msg = e.getMessage() != null
                    ? e.getMessage().replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ")
                    : "Erreur écriture fichier";
                return "{\"ok\":false,\"error\":\"" + msg + "\"}";
            }
        }

        /**
         * Ouvre directement un fichier local (PDF, ZIP, XLSX, image) dans le lecteur
         * natif Android via ACTION_VIEW (sans ouvrir Chrome).
         */
        @JavascriptInterface
        public boolean openLocalFile(final String uriString, final String mimeType) {
            try {
                if (uriString == null || uriString.trim().isEmpty()) return false;
                final Uri uri = Uri.parse(uriString.trim());
                final String resolvedMime = (mimeType == null || mimeType.trim().isEmpty())
                    ? "*/*"
                    : mimeType.trim();

                runOnUiThread(() -> {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(uri, resolvedMime);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        // Ouvre directement avec l'application par défaut du téléphone (comme WhatsApp),
                        // sans forcer la boîte « Ouvrir avec » listant toutes les applis.
                        try {
                            startActivity(intent);
                        } catch (android.content.ActivityNotFoundException noDefault) {
                            startActivity(Intent.createChooser(intent, "Ouvrir avec"));
                        }
                    } catch (Exception ignored) {
                    }
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }
}
