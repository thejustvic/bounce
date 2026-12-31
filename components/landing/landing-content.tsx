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
    footerCredit: string
    footerCreditName: string
    sourceCode: string
  }
> = {
  en: {
    badge: 'Interactive Seasonal 3D Worlds & Live Chat',
    title: 'Explore seasonal worlds, fly freely, and hang out live',
    subtitle:
      'Step into handcrafted 3D scenes synchronized with the four seasons. Jump, fly without limits, interact with the environment, and chat with friends in real time.',
    pills: [
      '🕊️ Free-Roam Jump & Fly',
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
        images: ['/seasons/winter-1.png', '/seasons/winter-2.png'],
        accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/30'
      }
    ],
    footerCredit: 'Crafted with ❤️ by',
    footerCreditName: 'Viktor Pylypenko',
    sourceCode: 'Star on GitHub'
  },
  ua: {
    badge: 'Інтерактивні сезонні 3D-світи та живий чат',
    title: 'Досліджуй сезонні світи, літай та спілкуйся з друзями',
    subtitle:
      'Поринь у затишні авторські 3D-локації, які змінюються разом із порами року. Стрибай, літай без обмежень, взаємодій з оточенням та обговорюй усе в живому чаті.',
    pills: [
      '🕊️ Вільний політ і стрибки',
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
        images: ['/seasons/winter-1.png', '/seasons/winter-2.png'],
        accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/30'
      }
    ],
    footerCredit: 'Створено з ❤️ —',
    footerCreditName: 'Віктор Пилипенко',
    sourceCode: 'Зірочка на GitHub'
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

  const [copiedDiscord, setCopiedDiscord] = useState(false)

  const handleCopyDiscord = async () => {
    try {
      await navigator.clipboard.writeText('thejustvic')
      setCopiedDiscord(true)
      setTimeout(() => setCopiedDiscord(false), 2000)
    } catch {
      // Fallback, якщо буфер обміну заблокований
    }
  }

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

      <div className="relative mx-auto flex max-w-6xl flex-col gap-16 px-1 py-8 md:py-14">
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
              className="h-auto w-3/4 min-w-[310px]"
            />

            <span className="mb-8 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-sm font-medium text-emerald-300">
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
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#151b26]/80 max-[600px]:px-0 p-6 shadow-2xl backdrop-blur-md">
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

        {/* ТЕХНОЛОГІЧНИЙ СТЕК ТА ФУТЕР АВТОРА */}
        <section className="flex flex-col items-center gap-8 border-t border-white/10 pt-10">
          {techStackSlot}

          <footer className="flex w-full flex-col px-4 xl:px-0 items-center justify-between gap-4 border-t border-white/5 pt-6 text-xs text-slate-400 sm:flex-row">
            {/* Копірайт та автор */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span>© {new Date().getFullYear()} Bouncevik.</span>
              <span>
                {t.footerCredit}{' '}
                <a
                  href="https://github.com/thejustvic"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-400 transition hover:text-emerald-300"
                >
                  {t.footerCreditName}
                </a>
              </span>
            </div>

            {/* Посилання: Репозиторій + GitHub, LinkedIn, Discord */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {/* Репозиторій проєкту (Star on GitHub) */}
              <a
                href="https://github.com/thejustvic/bouncevik"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Project Repository on GitHub"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-medium text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/20 hover:text-white"
              >
                <svg className="h-3.5 w-3.5 fill-amber-400" viewBox="0 0 24 24">
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
                <span>{t.sourceCode}</span>
              </a>

              {/* Особистий GitHub */}
              <a
                href="https://github.com/thejustvic"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-300 transition hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-white"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                </svg>
                <span>GitHub</span>
              </a>

              {/* LinkedIn */}
              <a
                href="https://www.linkedin.com/in/viktor-pylypenko/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-300 transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-white"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                </svg>
                <span>LinkedIn</span>
              </a>

              {/* Discord (копіювання нікнейму в буфер обміну) */}
              <button
                type="button"
                onClick={handleCopyDiscord}
                title={
                  lang === 'ua'
                    ? 'Натисни, щоб скопіювати Discord нікнейм'
                    : 'Click to copy Discord username'
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 transition ${
                  copiedDiscord
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:border-indigo-500/40 hover:bg-indigo-500/10 hover:text-white'
                }`}
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
                  <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
                </svg>
                <span>
                  {copiedDiscord
                    ? lang === 'ua'
                      ? 'Скопійовано!'
                      : 'Copied!'
                    : 'thejustvic'}
                </span>
              </button>
            </div>
          </footer>
        </section>
      </div>

      {/* МОДАЛЬНА ГАЛЕРЕЯ КОНКРЕТНОГО СЕЗОНУ */}
      {activeSeason && (
        <div
          onClick={() => setSelectedSeasonIdx(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-1 backdrop-blur-sm"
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
