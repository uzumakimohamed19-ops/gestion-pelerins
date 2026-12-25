package com.agencepro.app;

import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String SHORTCUT_EXTRA_KEY = "ap_shortcut_route";
    private volatile String pendingShortcutRoute = null;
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
     * - Consommation des raccourcis d'icône (App Shortcuts)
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
    }
}
