class CatSoundEngine {
  private ctx: AudioContext | null = null

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext})
          .webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume()
    }
    return this.ctx
  }

  // М'який звук повороту фігури
  playRotate() {
    const ctx = this.getContext()
    if (!ctx) {
      return
    }
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(340, now)
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06)

    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.07)
  }

  // Пружний «пух» при посадці кота (Hard Drop / Lock)
  playDrop() {
    const ctx = this.getContext()
    if (!ctx) {
      return
    }
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(160, now)
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.11)

    gain.gain.setValueAtTime(0.14, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.13)
  }

  // Котяче «мяу» при згоранні рядків (чим більше ліній — тим вищий тон)
  playMeow(linesCleared = 1) {
    const ctx = this.getContext()
    if (!ctx) {
      return
    }
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    const pitchBoost = (linesCleared - 1) * 55
    osc.type = 'sawtooth'
    // Інтонація «мя-а-у»: підйом угору, потім плавний спад
    osc.frequency.setValueAtTime(420 + pitchBoost, now)
    osc.frequency.exponentialRampToValueAtTime(690 + pitchBoost, now + 0.14)
    osc.frequency.exponentialRampToValueAtTime(380 + pitchBoost, now + 0.36)

    // Формантний фільтр пом'якшує пилку до мультяшного голосу
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(950, now)
    filter.Q.setValueAtTime(3.2, now)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(0.16, now + 0.06)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.4)
  }
}

export const catSound = new CatSoundEngine()
