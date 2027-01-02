import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Stand-ins for the two native plugins, so the on/off switch can be tested without a phone. */
const native = vi.hoisted(() => {
  const listeners = new Map<string, Set<(x?: unknown) => void>>();
  const state = {
    platform: 'android', flag: false as boolean | 'missing', consent: 'ok' as 'ok' | 'refused' | 'error', rewardEnds: 'earned' as 'earned' | 'closed' | 'failed' | 'fails once',
    change: null as null | ((e: unknown, err?: unknown) => Promise<void>), calls: [] as string[],
    /** Text values in Firebase, and the ad units the game asked AdMob for. */
    text: {} as Record<string, string>, units: [] as string[],
  };
  const emit = (name: string) => listeners.get(name)?.forEach((f) => f());
  const AdMob = {
    addListener: async (name: string, f: () => void) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(f);
      return { remove: async () => { listeners.get(name)!.delete(f); } };
    },
    requestConsentInfo: async () => {
      if (state.consent === 'error') throw new Error('no form');
      return { status: 'NOT_REQUIRED', canRequestAds: state.consent === 'ok', privacyOptionsRequirementStatus: 'NOT_REQUIRED' };
    },
    initialize: async () => { state.calls.push('initialize'); },
    prepareRewardVideoAd: async ({ adId }: { adId: string }) => { state.calls.push('load reward'); state.units.push(adId); },
    prepareInterstitial: async ({ adId }: { adId: string }) => { state.calls.push('load between'); state.units.push(adId); },
    showRewardVideoAd: async ({ adId }: { adId: string }) => {
      state.calls.push('show reward');
      state.units.push(adId);
      if (state.rewardEnds === 'failed') throw new Error('nothing to show');
      if (state.rewardEnds === 'fails once') {
        state.rewardEnds = 'earned';
        emit('onRewardedVideoAdFailedToShow');
        return;
      }
      setTimeout(() => emit('onRewardedVideoAdDismissed'), 1);
      if (state.rewardEnds === 'closed') throw Object.assign(new Error('closed early'), { code: 'REWARDED_AD_CANCELLED' });
      emit('onRewardedVideoAdReward');
    },
    showInterstitial: async () => {
      state.calls.push('show between');
      setTimeout(() => emit('interstitialAdDismissed'), 1);
    },
  };
  const remote = {
    setSettings: async () => { if (state.flag === 'missing') throw new Error('Default FirebaseApp is not initialized'); },
    fetchAndActivate: async () => {},
    activate: async () => {},
    getBoolean: async () => {
      if (state.flag === 'missing') throw new Error('Default FirebaseApp is not initialized');
      return { value: state.flag };
    },
    getString: async ({ key }: { key: string }) => ({ value: state.text[key] ?? '' }),
    addConfigUpdateListener: async (f: typeof state.change) => { state.change = f; return 'id'; },
  };
  return { listeners, state, AdMob, remote };
});
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => native.state.platform }, registerPlugin: () => native.remote }));
vi.mock('@capacitor-community/admob', async (real) => ({ ...(await real<object>()), AdMob: native.AdMob }));

const load = async () => {
  vi.resetModules();
  return import('../src/platform/ads');
};
const flip = async (on: boolean) => {
  native.state.flag = on;
  await native.state.change!({ updatedKeys: ['ads_enabled'] });
};

beforeEach(() => {
  native.listeners.clear();
  Object.assign(native.state, { platform: 'android', flag: false, consent: 'ok', rewardEnds: 'earned', change: null, calls: [], text: {}, units: [] });
  vi.useRealTimers();
});

describe('the ad switch', () => {
  it('false: the ad kit is never even started', async () => {
    const { ads } = await load();
    await ads.start();
    expect(ads.on).toBe(false);
    expect(await ads.reward()).toBe(false);
    await ads.between(500);
    expect(native.state.calls).toEqual([]);
  });
  it('true: ads are loaded and can be shown', async () => {
    native.state.flag = true;
    const { ads } = await load();
    await ads.start();
    expect(ads.on).toBe(true);
    expect(native.state.calls).toEqual(['initialize', 'load reward', 'load between']);
  });
  it('works while the game is open, in both directions', async () => {
    const { ads } = await load();
    await ads.start();
    const seen: boolean[] = [];
    ads.onChange = () => seen.push(ads.on);
    await flip(true);
    await flip(false);
    await flip(true);
    expect(seen).toEqual([true, false, true]);
    expect(native.state.calls.filter((c) => c === 'initialize')).toHaveLength(1);
    await flip(false);
    native.state.calls.length = 0;
    expect(await ads.reward()).toBe(false);
    expect(native.state.calls).toEqual([]);
  });
  it('no Firebase file in the build: no ads and no crash', async () => {
    native.state.flag = 'missing';
    const { ads } = await load();
    await ads.start();
    await ads.refresh();
    expect(ads.on).toBe(false);
  });
  it('stays off on iOS and on the web', async () => {
    for (const platform of ['ios', 'web']) {
      Object.assign(native.state, { platform, flag: true });
      const { ads } = await load();
      await ads.start();
      expect(ads.on, platform).toBe(false);
    }
  });
  it('stays off when the player has not given the consent that is needed', async () => {
    Object.assign(native.state, { flag: true, consent: 'refused' });
    const { ads } = await load();
    await ads.start();
    expect(ads.on).toBe(false);
  });
});

describe('ad ids from Firebase', () => {
  const OWN = ['ca-app-pub-6793049690673156/4699904005', 'ca-app-pub-6793049690673156/3751240688'];
  const NEW = ['ca-app-pub-1111111111111111/2222222222', 'ca-app-pub-1111111111111111/3333333333'];

  it('are used instead of the built-in ones', async () => {
    Object.assign(native.state, { flag: true, text: { admob_rewarded_id: ` ${NEW[0]}\n`, admob_interstitial_id: NEW[1] } });
    const { ads } = await load();
    await ads.start();
    expect(native.state.units).toEqual(NEW);
  });
  it('are ignored when empty or mistyped', async () => {
    Object.assign(native.state, { flag: true, text: { admob_rewarded_id: 'ca-app-pub-6793049690673156~9293066770' } });
    const { ads } = await load();
    await ads.start();
    expect(native.state.units).toEqual(OWN);
  });
  it('can change while the game is open, and alone', async () => {
    native.state.flag = true;
    const { ads } = await load();
    await ads.start();
    native.state.units.length = 0;
    native.state.text.admob_rewarded_id = NEW[0];
    await native.state.change!({ updatedKeys: ['admob_rewarded_id'] });
    expect(native.state.units).toEqual([NEW[0]]); // the other ad stays loaded
    expect(await ads.reward()).toBe(true);
    expect(native.state.units.every((u) => u === NEW[0])).toBe(true);
  });
  it('do nothing while the switch is off', async () => {
    Object.assign(native.state.text, { admob_rewarded_id: NEW[0] });
    const { ads } = await load();
    await ads.start();
    await native.state.change!({ updatedKeys: ['admob_rewarded_id'] });
    expect(native.state.calls).toEqual([]);
  });
});

describe('rewarded ads', () => {
  it('pay only when watched to the end', async () => {
    native.state.flag = true;
    const { ads } = await load();
    await ads.start();
    const covered: boolean[] = [];
    ads.onCover = (c) => covered.push(c);
    expect(await ads.reward()).toBe(true);
    native.state.rewardEnds = 'closed';
    expect(await ads.reward()).toBe(false);
    expect(covered).toEqual([true, false, true, false]);
  });
  it('get a second try when an ad refuses to open, but not a third', async () => {
    native.state.flag = true;
    const { ads } = await load();
    await ads.start();
    const shows = () => native.state.calls.filter((c) => c === 'show reward').length;
    native.state.rewardEnds = 'fails once';
    expect(await ads.reward()).toBe(true);
    expect(shows()).toBe(2);
    native.state.rewardEnds = 'failed';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await ads.reward()).toBe(false);
    expect(shows()).toBe(4);
    warn.mockRestore();
  });
});

describe('ads between levels', () => {
  it('leave new players alone, and keep their distance', async () => {
    native.state.flag = true;
    const { ads, BOARDS_BETWEEN, GAP_MS } = await load();
    const shown = () => native.state.calls.filter((c) => c === 'show between').length;
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    await ads.start();
    now += GAP_MS * 10;
    for (let i = 0; i < BOARDS_BETWEEN * 2; i++) ads.cleared();
    await ads.between(3);
    expect(shown()).toBe(0); // too early in the game
    await ads.between(30);
    expect(shown()).toBe(1);
    await ads.between(31);
    expect(shown()).toBe(1); // no boards since the last one
    for (let i = 0; i < BOARDS_BETWEEN; i++) ads.cleared();
    await ads.between(34);
    expect(shown()).toBe(1); // boards done, but too soon
    now += GAP_MS + 1;
    await ads.between(34);
    expect(shown()).toBe(2);
    for (let i = 0; i < BOARDS_BETWEEN; i++) ads.cleared();
    now += GAP_MS + 1;
    await ads.reward();
    await ads.between(37);
    expect(shown()).toBe(2); // just watched one by choice
    clock.mockRestore();
  });
});
