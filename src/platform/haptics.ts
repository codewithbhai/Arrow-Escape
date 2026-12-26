import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { save } from './save';

type Feel = 'tick' | 'go' | 'bump' | 'win';

export function buzz(feel: Feel): void {
  if (!save.settings.haptics) return;
  if (!Capacitor.isNativePlatform()) {
    navigator.vibrate?.({ tick: 5, go: 12, bump: [30, 30, 45], win: [15, 60, 15, 60, 40] }[feel]);
    return;
  }
  const run = {
    tick: () => Haptics.selectionChanged(),
    go: () => Haptics.impact({ style: ImpactStyle.Light }),
    bump: () => Haptics.impact({ style: ImpactStyle.Heavy }),
    win: () => Haptics.notification({ type: NotificationType.Success }),
  }[feel];
  void run().catch(() => {});
}
