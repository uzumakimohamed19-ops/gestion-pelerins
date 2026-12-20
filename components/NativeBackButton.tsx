"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { popTopBackOverlay } from "@/lib/nativeOverlayStack";
import { hapticTap, hapticWarning } from "@/lib/nativeHaptics";
import { nativeToast } from "@/lib/nativeFeedback";

const ROOT_PAGES = ["/", "/login", "/agence/dashboard", "/hajj/dashboard"];

export default function NativeBackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const lastRootBackAtRef = useRef(0);

  useEffect(() => {
    // On n'active l'écouteur que sur Android/iOS natif
    if (!Capacitor.isNativePlatform()) return;

    const backListener = App.addListener("backButton", ({ canGoBack }) => {
      // 1. Fermer en priorité une modale, un tiroir ou une feuille ouverte
      if (popTopBackOverlay()) {
        hapticTap();
        return;
      }

      // 2. Sur les écrans racines, exiger un double appui (< 2s) pour éviter une sortie accidentelle
      if (ROOT_PAGES.includes(pathname)) {
        const now = Date.now();
        if (now - lastRootBackAtRef.current < 2000) {
          App.exitApp();
        } else {
          lastRootBackAtRef.current = now;
          hapticWarning();
          nativeToast("Appuyez à nouveau pour quitter", "info", 2000);
        }
        return;
      }

      // 3. Sinon revenir proprement dans l'historique
      if (canGoBack || window.history.length > 1) {
        hapticTap();
        router.back();
      } else {
        const now = Date.now();
        if (now - lastRootBackAtRef.current < 2000) {
          App.exitApp();
        } else {
          lastRootBackAtRef.current = now;
          hapticWarning();
          nativeToast("Appuyez à nouveau pour quitter", "info", 2000);
        }
      }
    });

    return () => {
      backListener.then((listener) => listener.remove());
    };
  }, [router, pathname]);

  return null;
}
