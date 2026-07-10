import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';

/**
 * Gestos moviles del APK (y PWA instalada):
 *  - Deslizar hacia abajo desde el tope = recargar la app (pull-to-refresh).
 *  - Boton atras de Android: navega hacia atras en vez de cerrar; en el
 *    tablero pide un segundo toque para salir (evita salidas accidentales).
 * No renderiza nada en escritorio ni en el navegador normal.
 */
export default function MobileShell() {
  const [pull, setPull] = useState(0);           // px de arrastre visible
  const [refreshing, setRefreshing] = useState(false);
  const [exitToast, setExitToast] = useState(false);
  const pullingRef = useRef(false);
  const startYRef = useRef(0);

  const isAppLike = Capacitor.isNativePlatform()
    || (typeof window !== 'undefined' && (
      window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone));

  // ---- Boton atras (solo nativo) ----
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let sub; let App; let lastBack = 0;
    (async () => {
      try {
        ({ App } = await import('@capacitor/app'));
        sub = await App.addListener('backButton', ({ canGoBack }) => {
          // 1) cerrar overlays/menus abiertos antes de navegar
          const overlay = document.querySelector('.onboarding-overlay, [data-overlay="true"]');
          if (overlay) { const c = overlay.querySelector('button'); if (c) { c.click(); return; } }
          // 2) si hay a donde volver dentro de la app, volver
          const hash = window.location.hash || '';
          if (canGoBack && window.history.length > 1 && hash && hash !== '#/dashboard' && hash !== '#/') {
            window.history.back();
            return;
          }
          // 3) en el tablero: doble atras para salir
          const now = Date.now();
          if (now - lastBack < 2000) { App.exitApp(); return; }
          lastBack = now;
          setExitToast(true);
          setTimeout(() => setExitToast(false), 2000);
        });
      } catch { /* @capacitor/app no disponible */ }
    })();
    return () => { if (sub) sub.remove(); };
  }, []);

  // ---- Pull to refresh ----
  useEffect(() => {
    if (!isAppLike) return undefined;
    const THRESHOLD = 60;   // px de arrastre para disparar la recarga
    // ¿el punto tocado permite tirar? (ningun scroll interno por encima del tope)
    const canPull = (target) => {
      let el = target;
      while (el && el !== document.body && el !== document.documentElement) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollTop > 2) return false;
        el = el.parentElement;
      }
      return (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
    };
    const onStart = (e) => {
      if (refreshing || e.touches.length !== 1) { pullingRef.current = false; return; }
      if (!canPull(e.target)) { pullingRef.current = false; return; }
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = true;
    };
    const onMove = (e) => {
      if (!pullingRef.current || refreshing) return;
      const dy = e.touches[0].clientY - startYRef.current;
      if (dy > 0) setPull(Math.min(dy * 0.5, 90));
      else { pullingRef.current = false; setPull(0); }
    };
    const onEnd = () => {
      if (!pullingRef.current) return;
      pullingRef.current = false;
      setPull((p) => {
        if (p >= THRESHOLD) {
          setRefreshing(true);
          setTimeout(() => window.location.reload(), 350);
          return 55;
        }
        return 0;
      });
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [isAppLike, refreshing]);

  return (
    <>
      {(pull > 0 || refreshing) && (
        <div className="ptr" style={{ transform: `translateX(-50%) translateY(${refreshing ? 12 : pull - 46}px)`, opacity: refreshing ? 1 : Math.min(1, pull / 55) }}>
          <span className={`ptr-icon ${refreshing ? 'ptr-spin' : ''}`} style={refreshing ? undefined : { transform: `rotate(${pull * 4}deg)` }}>↻</span>
          <span className="ptr-txt">{refreshing ? 'Actualizando…' : pull >= 60 ? 'Suelta para actualizar' : 'Desliza para actualizar'}</span>
        </div>
      )}
      {exitToast && <div className="exit-toast">Presiona atrás otra vez para salir</div>}
    </>
  );
}
