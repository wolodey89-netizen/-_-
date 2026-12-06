import { Howl, Howler } from 'howler';

export type SfxName = 'click' | 'place' | 'success' | 'warning' | 'fanfare';

export class AudioManager {
  private bgm: Howl | null = null;
  private sfx: Partial<Record<SfxName, Howl>> = {};
  private unlocked = false;
  private muted = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    Howler.mute(initialMuted);
  }

  public unlockAndStart(): void {
    if (this.unlocked) return;
    this.unlocked = true;

    this.bgm = new Howl({
      src: ['assets/audio/bgm_main.mp3'],
      loop: true,
      volume: 0.24,
      html5: false,
    });

    const map: Record<SfxName, { path: string; vol: number }> = {
      click: { path: 'assets/audio/click.wav', vol: 0.45 },
      place: { path: 'assets/audio/place.wav', vol: 0.55 },
      success: { path: 'assets/audio/success.wav', vol: 0.52 },
      warning: { path: 'assets/audio/warning.wav', vol: 0.48 },
      fanfare: { path: 'assets/audio/fanfare.wav', vol: 0.6 },
    };

    for (const [name, cfg] of Object.entries(map) as [SfxName, { path: string; vol: number }][]) {
      this.sfx[name] = new Howl({
        src: [cfg.path],
        volume: cfg.vol,
      });
    }

    if (!this.muted) {
      this.bgm.play();
    }
  }

  public play(name: SfxName): void {
    if (!this.unlocked) {
      this.unlockAndStart();
    }
    if (this.muted) return;
    this.sfx[name]?.play();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    Howler.mute(this.muted);
    if (!this.muted && this.unlocked && this.bgm && !this.bgm.playing()) {
      this.bgm.play();
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }
}
