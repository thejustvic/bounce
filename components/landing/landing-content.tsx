'use client'

import Image from 'next/image'
import {ReactNode, useCallback, useEffect, useState} from 'react'
import {SlinkyBAnimation} from './slinky-b-animation'

type Lang = 'en' | 'ua'

interface SeasonItem {
  title: string
  subtitle: string
  description: string
  badge: string
  images: string[] // Бібліотека фото для цього сезону (перше — обкладинка картки)
  accent: string
}

const CONTENT: Record<
  Lang,
  {
    badge: string
    title: string
    subtitle: string
    pills: string[]
    loginTitle: string
    loginSubtitle: string
    seasonsHeading: string
    seasonsSubheading: string
    photosLabel: string
    seasons: SeasonItem[]
  }
> = {
  en: {
    badge: '✨ Real-Time Interactive 3D Worlds',
    title: 'Explore seasonal worlds, fly freely, and hang out live',
    subtitle:
      'Step into handcrafted 3D scenes synchronized with the four seasons. Jump, fly without limits, interact with the environment, and chat with friends in real time.',
    pills: [
      '🚀 Free-Roam Jump & Fly',
      '💬 Instant Chat & Reactions',
      '🎨 Customizable Interface'
    ],
    loginTitle: 'Enter the World',
    loginSubtitle: 'Sign in with your account or jump right in as a guest',
    seasonsHeading: 'Four Living Seasons',
    seasonsSubheading: 'Click any season card to open its photo gallery',
    photosLabel: 'photos',
    seasons: [
      {
        title: 'Spring',
        subtitle: 'Blooming Meadow',
        description:
          'Playful bunnies, vibrant tulips, and hidden Easter eggs made for carefree exploration.',
        badge: '🌷 Spring',
        images: ['/seasons/spring-1.png', '/seasons/spring-2.png'],
        accent: 'from-emerald-500/20 to-pink-500/10 border-emerald-500/30'
      },
      {
        title: 'Summer',
        subtitle: 'Beach & RC Track',
        description:
          'Sunny shoreline featuring an interactive RC car track and an ocean teeming with glowing jellyfish.',
        badge: '🏎️ Summer',
        images: ['/seasons/summer-1.png', '/seasons/summer-2.png'],
        accent: 'from-amber-500/20 to-cyan-500/10 border-amber-500/30'
      },
      {
        title: 'Autumn',
        subtitle: 'Golden Park',
        description:
          'Cozy park pathways where leaves gently drift down from the trees and react to your presence.',
        badge: '🍂 Autumn',
        images: [
          '/seasons/autumn-1.png',
          '/seasons/autumn-2.png',
          '/seasons/autumn-3.png'
        ],
        accent: 'from-orange-500/20 to-amber-700/10 border-orange-500/30'
      },
      {
        title: 'Winter',
        subtitle: 'Festive Square',
        description:
          'Snow-covered wonderland centered around a decorated holiday tree and cozy winter magic.',
        badge: '🎄 Winter',
        images: ['/seasons/winter-1.png'],
        accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/30'
      }
    ]
  },
  ua: {
    badge: '✨ Інтерактивні 3D-світи в реальному часі',
    title: 'Досліджуй сезонні світи, літай та спілкуйся з друзями',
    subtitle:
      'Поринь у затишні авторські 3D-локації, які змінюються разом із порами року. Стрибай, літай без обмежень, взаємодій з оточенням та обговорюй усе в живому чаті.',
    pills: [
      '🚀 Вільний політ і стрибки',
      '💬 Живий чат та емодзі',
      '🎨 Гнучкий інтерфейс'
    ],
    loginTitle: 'Увійти у світ',
    loginSubtitle: 'Обери зручний спосіб або зайди як гість (Anonymously)',
    seasonsHeading: 'Чотири живі пори року',
    seasonsSubheading:
      'Натисни на картку сезону, щоб відкрити галерею його локацій',
    photosLabel: 'фото',
    seasons: [
      {
        title: 'Весна',
        subtitle: 'Квітуча галявина',
        description:
          'Грайливі кролики, яскраві тюльпани та великодні яйця для безтурботних прогулянок і польотів.',
        badge: '🌷 Весна',
        images: ['/seasons/spring-1.png', '/seasons/spring-2.png'],
        accent: 'from-emerald-500/20 to-pink-500/10 border-emerald-500/30'
      },
      {
        title: 'Літо',
        subtitle: 'Пляж та RC-трек',
        description:
          'Сонячне узбережжя, перегони на радіокерованих машинках та море з живими медузами.',
        badge: '🏎️ Літо',
        images: ['/seasons/summer-1.png', '/seasons/summer-2.png'],
        accent: 'from-amber-500/20 to-cyan-500/10 border-amber-500/30'
      },
      {
        title: 'Осінь',
        subtitle: 'Золотий парк',
        description:
          'Затишні алеї, де з дерев плавно опадає листя, з яким можна взаємодіяти.',
        badge: '🍂 Осінь',
        images: [
          '/seasons/autumn-1.png',
          '/seasons/autumn-2.png',
          '/seasons/autumn-3.png'
        ],
        accent: 'from-orange-500/20 to-amber-700/10 border-orange-500/30'
      },
      {
        title: 'Зима',
        subtitle: 'Святкова площа',
        description:
          'Засніжений простір із головною ялинкою, снігопадом та затишною зимовою магією.',
        badge: '🎄 Зима',
        images: ['/seasons/winter-1.png'],
        accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/30'
      }
    ]
  }
}

interface LandingContentProps {
  loginSlot: ReactNode
  techStackSlot: ReactNode
}

export function LandingContent({
  loginSlot,
  techStackSlot
}: LandingContentProps) {
  const [lang, setLang] = useState<Lang>('en')
  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState<number | null>(
    null
  )
  const [photoIdx, setPhotoIdx] = useState<number>(0)

  const t = CONTENT[lang]
  const activeSeason =
    selectedSeasonIdx !== null ? t.seasons[selectedSeasonIdx] : null
  const totalPhotos = activeSeason ? activeSeason.images.length : 0

  const openSeasonGallery = (seasonIndex: number) => {
    setSelectedSeasonIdx(seasonIndex)
    setPhotoIdx(0) // Завжди відкриваємо з першого фото цього сезону
  }

  const handlePrevPhoto = useCallback(() => {
    if (totalPhotos <= 1) {
      return
    }
    setPhotoIdx(prev => (prev - 1 + totalPhotos) % totalPhotos)
  }, [totalPhotos])

  const handleNextPhoto = useCallback(() => {
    if (totalPhotos <= 1) {
      return
    }
    setPhotoIdx(prev => (prev + 1) % totalPhotos)
  }, [totalPhotos])

  useEffect(() => {
    const saved = localStorage.getItem('bouncevik-lang') as Lang | null
    if (saved === 'en' || saved === 'ua') {
      setLang(saved)
    } else if (navigator.language.toLowerCase().startsWith('uk')) {
      setLang('ua')
    }
  }, [])

  useEffect(() => {
    if (selectedSeasonIdx === null) {
      return
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSeasonIdx(null)
      }
      if (e.key === 'ArrowLeft') {
        handlePrevPhoto()
      }
      if (e.key === 'ArrowRight') {
        handleNextPhoto()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedSeasonIdx, handlePrevPhoto, handleNextPhoto])

  const handleLangChange = (nextLang: Lang) => {
    setLang(nextLang)
    localStorage.setItem('bouncevik-lang', nextLang)
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0f141c]">
      <SlinkyBAnimation />

      <div className="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-[#0057b7]/20 via-[#2e7d32]/15 to-[#ffdd00]/10 blur-3xl" />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-16 px-4 py-8 md:py-14">
        {/* Перемикач мови */}
        <header className="flex items-center justify-end">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#151b26]/80 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => handleLangChange('en')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                lang === 'en'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleLangChange('ua')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                lang === 'ua'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              UA
            </button>
          </div>
        </header>

        {/* HERO СЕКЦІЯ */}
        <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="flex flex-col items-center text-center lg:col-span-7 lg:items-start lg:text-left">
            <Image
              src="/logo.svg"
              alt="Bouncevik"
              width={310}
              height={100}
              priority
              className="mb-4"
            />

            <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-300">
              {t.badge}
            </span>

            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              {t.title}
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              {t.subtitle}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2.5 lg:justify-start">
              {t.pills.map(pill => (
                <div
                  key={pill}
                  className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm text-slate-200"
                >
                  {pill}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#151b26]/80 p-6 shadow-2xl backdrop-blur-md">
              <div className="mb-4 text-center">
                <h2 className="text-lg font-semibold text-white">
                  {t.loginTitle}
                </h2>
                <p className="text-xs text-slate-400">{t.loginSubtitle}</p>
              </div>
              {loginSlot}
            </div>
          </div>
        </section>

        {/* ВІТРИНА 4 СЕЗОНІВ */}
        <section className="flex flex-col gap-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              {t.seasonsHeading}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{t.seasonsSubheading}</p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {t.seasons.map((season, idx) => (
              <button
                key={season.title}
                type="button"
                onClick={() => openSeasonGallery(idx)}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-gradient-to-b text-left transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl ${season.accent}`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-black/40">
                  <Image
                    src={season.images[0]}
                    alt={`${season.title} — ${season.subtitle}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                  <span className="absolute left-3 top-3 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                    {season.badge}
                  </span>
                  {season.images.length > 1 && (
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur-md">
                      🖼️ {season.images.length} {t.photosLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-lg font-bold text-white">
                    {season.title}
                  </h3>
                  <p className="text-xs font-medium text-slate-300">
                    {season.subtitle}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                    {season.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ТЕХНОЛОГІЧНИЙ СТЕК */}
        <section className="flex flex-col items-center border-t border-white/10 pt-10">
          {techStackSlot}
        </section>
      </div>

      {/* МОДАЛЬНА ГАЛЕРЕЯ КОНКРЕТНОГО СЕЗОНУ */}
      {activeSeason && (
        <div
          onClick={() => setSelectedSeasonIdx(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#151b26] shadow-2xl"
          >
            <div className="relative w-full">
              <Image
                src={activeSeason.images[photoIdx]}
                alt={`${activeSeason.title} — ${photoIdx + 1}`}
                width={1920}
                height={1080}
                sizes="100vw"
                className="h-auto max-h-[75vh] w-full object-contain"
                priority
              />

              <button
                type="button"
                onClick={() => setSelectedSeasonIdx(null)}
                aria-label="Close gallery"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md transition hover:bg-black"
              >
                ✕
              </button>

              {totalPhotos > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevPhoto}
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-lg text-white backdrop-blur-md transition hover:scale-105 hover:bg-black"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPhoto}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-lg text-white backdrop-blur-md transition hover:scale-105 hover:bg-black"
                  >
                    ›
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-white">
                  {activeSeason.badge} — {activeSeason.subtitle}
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  {activeSeason.description}
                </p>
              </div>

              {totalPhotos > 1 && (
                <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
                  <div className="flex items-center gap-1.5">
                    {activeSeason.images.map((_, dotIdx) => (
                      <button
                        key={dotIdx}
                        type="button"
                        onClick={() => setPhotoIdx(dotIdx)}
                        aria-label={`Photo ${dotIdx + 1}`}
                        className={`h-2 rounded-full transition-all ${
                          dotIdx === photoIdx
                            ? 'w-5 bg-emerald-400'
                            : 'w-2 bg-white/25 hover:bg-white/50'
                        }`}
                      />
                    ))}
                  </div>

                  <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-300">
                    {photoIdx + 1} / {totalPhotos}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
