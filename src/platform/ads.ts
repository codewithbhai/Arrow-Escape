import { AdMob, AdmobConsentStatus, InterstitialAdPluginEvents, MaxAdContentRating, RewardAdPluginEvents } from '@capacitor-community/admob';
import type { FirebaseRemoteConfigPlugin } from '@capacitor-firebase/remote-config';
import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * What the owner controls from Firebase Remote Config. `ads_enabled` is the one switch for every ad: anything but
 * `true` means none. The other two are AdMob ad unit ids. The AdMob app id cannot be changed this way; it is in AndroidManifest.xml.
 */
export const CONFIG = { on: 'ads_enabled', reward: 'admob_rewarded_id', between: 'admob_interstitial_id' } as const;

/**
 * A build made with VITE_TEST_ADS=1 shows Google's sample ads and ignores the switch. Never ship one.
 * While developing, always use it: tapping your own live ads can get the AdMob account closed.
 */
const TEST = import.meta.env.VITE_TEST_ADS === '1';
/** Used while Firebase has no valid id of its own. */
const BUILT_IN = TEST
  ? { reward: 'ca-app-pub-3940256099942544/5224354917', between: 'ca-app-pub-3940256099942544/1033173712' }
  : { reward: 'ca-app-pub-6793049690673156/4699904005', between: 'ca-app-pub-6793049690673156/3751240688' };

const AD_UNIT = /^ca-app-pub-\d{16}\/\d{10}$/;

const LOAD_WAIT = 8000;
/** Google lets a loaded ad go stale after an hour. */
const FRESH_MS = 50 * 60_000;
/** Full-screen ads between levels: at most one in this many cleared boards, and never closer than this. */
export const BOARDS_BETWEEN = 3;
export const GAP_MS = 120_000;
/** New players get this many levels without one. */
export const QUIET_LEVELS = 5;

// Registered here rather than imported, because the package's web half needs the whole Firebase web SDK.
const remote = registerPlugin<FirebaseRemoteConfigPlugin>('FirebaseRemoteConfig');

const limit = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

class Ads {
  /** True once the switch is on, consent is settled and the ad kit has started. */
  on = false;
  /** The player must be able to change an earlier privacy choice. */
  privacyChoices = false;
  /** Runs when ads are switched on or off, so screens can show or hide their buttons. */
  onChange: () => void = () => {};
  /** Silence the game while an ad covers it. */
  onCover: (covered: boolean) => void = () => {};

  private flag = false;
  private units = { ...BUILT_IN };
  private started: Promise<boolean> | null = null;
  private personal = true;
  private rewardLoad: Promise<boolean> | null = null;
  private rewardAt = 0;
  private betweenAt = 0;
  private betweenReady = false;
  private boards = 0;
  private last = Date.now();
  private fetched = 0;

  /** Android only for now: iOS needs its own AdMob and Firebase apps. */
  private get possible(): boolean {
    return Capacitor.getPlatform() === 'android';
  }

  async start(): Promise<void> {
    if (!this.possible) return;
    if (TEST) {
      await this.turn(true);
      return;
    }
    try {
      await remote.setSettings({ fetchTimeoutInSeconds: 10, minimumFetchIntervalInSeconds: 900 });
      await this.read(); // the last known answer, so it also works offline
      await this.refresh();
      // Firebase tells a running game about a change within seconds.
      await remote.addConfigUpdateListener(async (event, error) => {
        if (error || !event?.updatedKeys.some((k) => (Object.values(CONFIG) as string[]).includes(k))) return;
        await remote.activate().catch(() => {});
        await this.read();
      });
    } catch { /* Firebase is not set up in this build: no ads */ }
  }

  /** Ask Firebase again, at most every quarter of an hour. Called when the game comes back to the front. */
  async refresh(): Promise<void> {
    if (!this.possible || TEST || Date.now() - this.fetched < 900_000) return;
    try {
      await remote.fetchAndActivate();
      this.fetched = Date.now();
    } catch { /* offline: keep the last known answer */ }
    await this.read();
  }

  /** Take over what Firebase says now: the ad units first, then the switch. */
  private async read(): Promise<void> {
    try {
      const [reward, between] = await Promise.all([this.unit('reward'), this.unit('between')]);
      const { value } = await remote.getBoolean({ key: CONFIG.on });
      this.change(reward, between);
      await this.turn(value === true);
    } catch {
      await this.turn(false);
    }
  }
  /** An ad unit id from Firebase. An empty or mistyped one is ignored, so a slip there cannot break the ads. */
  private async unit(kind: 'reward' | 'between'): Promise<string> {
    const id = (await remote.getString({ key: CONFIG[kind] })).value.trim();
    return AD_UNIT.test(id) ? id : BUILT_IN[kind];
  }
  /** Ads loaded for an old id are dropped, and new ones fetched. */
  private change(reward: string, between: string): void {
    const old = this.units;
    this.units = { reward, between };
    if (reward !== old.reward) {
      this.rewardLoad = null;
      this.rewardAt = 0;
      if (this.on) void this.loadReward();
    }
    if (between !== old.between) {
      this.betweenReady = false;
      if (this.on) void this.loadBetween();
    }
  }

  private async turn(flag: boolean): Promise<void> {
    this.flag = flag;
    const ready = flag && (await (this.started ??= this.boot()));
    if (!ready) this.started = flag ? null : this.started; // try again next time if starting failed
    const on = ready && this.flag;
    if (on === this.on) return;
    this.on = on;
    if (on) {
      void this.loadReward();
      void this.loadBetween();
    }
    this.onChange();
  }

  private async boot(): Promise<boolean> {
    try {
      if (!(await this.consent())) return false;
      await AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => { this.betweenReady = false; });
      await AdMob.initialize({ initializeForTesting: TEST, maxAdContentRating: MaxAdContentRating.General });
      return true;
    } catch {
      return false;
    }
  }

  /** Google's consent form, where the law asks for one. */
  private async consent(): Promise<boolean> {
    try {
      let info = await AdMob.requestConsentInfo();
      if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
      this.privacyChoices = (info.privacyOptionsRequirementStatus as string) === 'REQUIRED';
      return info.canRequestAds;
    } catch {
      // No consent message has been made in AdMob, or there is no network. Stay off in Europe; elsewhere, no personalised ads.
      this.personal = false;
      return !Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith('Europe/');
    }
  }
  async changePrivacy(): Promise<void> {
    await AdMob.showPrivacyOptionsForm().catch(() => {});
  }

  private loadReward(): Promise<boolean> {
    const adId = this.units.reward;
    return (this.rewardLoad ??= AdMob.prepareRewardVideoAd({ adId, npa: !this.personal }).then(
      () => {
        if (adId !== this.units.reward) return false; // the id was changed meanwhile
        this.rewardAt = Date.now();
        return true;
      },
      () => {
        if (adId === this.units.reward) this.rewardLoad = null;
        return false;
      },
    ));
  }
  private async loadBetween(): Promise<void> {
    if (this.betweenReady) return;
    const adId = this.units.between;
    try {
      await AdMob.prepareInterstitial({ adId, npa: !this.personal });
      if (adId !== this.units.between) return; // the id was changed meanwhile
      this.betweenReady = true;
      this.betweenAt = Date.now();
    } catch { /* tried again after the next board */ }
  }

  /** Play a rewarded ad. Resolves to true only if it was watched to the point that earns the reward. */
  async reward(): Promise<boolean> {
    if (this.rewardAt && Date.now() - this.rewardAt > FRESH_MS) this.rewardLoad = null;
    let earned = false;
    const got = this.on ? await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; }) : null;
    // A loaded ad can still refuse to open, so a fresh one gets a second try.
    for (let round = 0, shown = false; this.on && !shown && round < 2; round++) {
      if (!(await limit(this.loadReward(), LOAD_WAIT).catch(() => false))) break;
      shown = await this.cover(RewardAdPluginEvents.Dismissed, RewardAdPluginEvents.FailedToShow, () => AdMob.showRewardVideoAd({ adId: this.units.reward }));
      this.rewardLoad = null;
      this.rewardAt = 0;
      if (shown) this.last = Date.now(); // whoever chose to watch one is not shown another straight away
      if (this.on) void this.loadReward();
    }
    void got?.remove();
    return earned;
  }

  /** Count a cleared board. */
  cleared(): void {
    this.boards++;
  }

  /** Between the result of one board and the start of the next. Does nothing unless an ad is due and ready. */
  async between(level: number): Promise<void> {
    if (!this.on || level <= QUIET_LEVELS || this.boards < BOARDS_BETWEEN || Date.now() - this.last < GAP_MS) return;
    if (this.betweenReady && Date.now() - this.betweenAt > FRESH_MS) this.betweenReady = false;
    if (!this.betweenReady) {
      void this.loadBetween();
      return;
    }
    this.betweenReady = false;
    const shown = await this.cover(InterstitialAdPluginEvents.Dismissed, InterstitialAdPluginEvents.FailedToShow, () => AdMob.showInterstitial({ adId: this.units.between }));
    if (shown) {
      this.boards = 0;
      this.last = Date.now();
    }
    void this.loadBetween();
  }

  /** Show something full-screen and wait until it has gone. Resolves to false if it never appeared. */
  private async cover(
    closed: RewardAdPluginEvents.Dismissed | InterstitialAdPluginEvents.Dismissed,
    failed: RewardAdPluginEvents.FailedToShow | InterstitialAdPluginEvents.FailedToShow,
    show: () => Promise<unknown>,
  ): Promise<boolean> {
    let done!: (shown: boolean) => void;
    const gone = new Promise<boolean>((yes) => { done = yes; });
    const listen = AdMob.addListener as (name: string, f: () => void) => Promise<{ remove(): Promise<void> }>;
    const handles = await Promise.all([listen.call(AdMob, closed, () => done(true)), listen.call(AdMob, failed, () => done(false))]);
    this.onCover(true);
    try {
      // A rejected call means nothing was shown, unless the player closed the ad early.
      show().catch((e: { code?: string; message?: string }) => {
        if (e.code !== 'REWARDED_AD_CANCELLED') console.warn('Ad not shown:', e.message);
        done(e.code === 'REWARDED_AD_CANCELLED');
      });
      return await gone;
    } finally {
      this.onCover(false);
      handles.forEach((x) => void x.remove());
    }
  }
}

export const ads = new Ads();
