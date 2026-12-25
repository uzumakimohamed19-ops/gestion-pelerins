package com.agencepro.app;

import android.content.Context;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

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
        applyNativeWebViewSettings();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyNativeWebViewSettings();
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
    }
}
