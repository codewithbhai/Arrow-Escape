import './styles/main.css';
import { App as Native } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from './app';
import { ads } from './platform/ads';
import { audio } from './platform/audio';
import { loadSave, persistNow, save } from './platform/save';
import { Stage } from './three/stage';
import { splash } from './ui/splash';

async function boot(): Promise<void> {
  const ui = document.querySelector<HTMLElement>('#ui')!;
  const intro = splash();
  ui.append(intro.el);
  await loadSave();

  const stage = new Stage(document.querySelector<HTMLCanvasElement>('#stage')!);
  const app = new App(stage, ui);
  app.applySettings();
  addEventListener('pointerdown', () => audio.wake(), { capture: true });

  const native = Capacitor.isNativePlatform();
  if (native) void SplashScreen.hide();
  await Promise.all([intro.done, document.fonts?.ready]);
  if (save.onboarded) app.home();
  else app.go('tour');
  intro.el.classList.add('out');
  setTimeout(() => intro.el.remove(), 480);
  void ads.start();

  const awake = (on: boolean) => {
    app.current?.pause(!on || app.hasSheet);
    if (on) {
      audio.resume();
      void ads.refresh();
    }
    else {
      audio.pause();
      persistNow();
    }
  };
  if (native) {
    void Native.addListener('backButton', () => { if (!app.back()) void Native.minimizeApp(); });
    void Native.addListener('appStateChange', ({ isActive }) => awake(isActive));
  } else {
    document.addEventListener('visibilitychange', () => awake(!document.hidden));
    addEventListener('pagehide', persistNow);
  }
  // Test builds only: lets scripts drive the game.
  if (import.meta.env.DEV || import.meta.env.VITE_TEST_ADS === '1') Object.assign(window, { app, save, ads });
}

void boot();
