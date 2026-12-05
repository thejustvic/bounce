'use client'

import Image from 'next/image'
import {ReactNode, useEffect, useState} from 'react'

type Lang = 'en' | 'ua'

const CONTENT = {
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
    seasonsSubheading:
      'Every world is packed with unique details and interactive elements to discover',
    seasons: [
      {
        title: 'Spring',
        subtitle: 'Blooming Meadow',
        description:
          'Vibrant tulips, hidden Easter eggs, and a fresh spring breeze made for carefree exploration.',
        badge: '🌷 Spring',
        accent: 'from-emerald-500/20 to-pink-500/10 border-emerald-500/30'
      },
      {
        title: 'Summer',
        subtitle: 'Beach & RC Track',
        description:
          'Sunny shoreline featuring an interactive RC car track and an ocean teeming with glowing jellyfish.',
        badge: '🏎️ Summer',
        accent: 'from-amber-500/20 to-cyan-500/10 border-amber-500/30'
      },
      {
        title: 'Autumn',
        subtitle: 'Golden Park',
        description:
          'Cozy park pathways where leaves gently drift down from the trees and react to your presence.',
        badge: '🍂 Autumn',
        accent: 'from-orange-500/20 to-amber-700/10 border-orange-500/30'
      },
      {
        title: 'Winter',
        subtitle: 'Festive Square',
        description:
          'Snow-covered wonderland centered around a decorated holiday tree and cozy winter magic.',
        badge: '🎄 Winter',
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
      "Кожен сезон наповнений унікальними об'єктами, з якими можна взаємодіяти",
    seasons: [
      {
        title: 'Весна',
        subtitle: 'Квітуча галявина',
        description:
          'Тюльпани, великодні яйця та легка весняна атмосфера для прогулянок і польотів.',
        badge: '🌷 Весна',
        accent: 'from-emerald-500/20 to-pink-500/10 border-emerald-500/30'
      },
      {
        title: 'Літо',
        subtitle: 'Пляж та RC-трек',
        description:
          'Сонячне узбережжя, перегони на радіокерованих машинках та море з живими медузами.',
        badge: '🏎️ Літо',
        accent: 'from-amber-500/20 to-cyan-500/10 border-amber-500/30'
      },
      {
        title: 'Осінь',
        subtitle: 'Золотий парк',
        description:
          'Затишні алеї, де з дерев плавно опадає листя, з яким можна взаємодіяти.',
        badge: '🍂 Осінь',
        accent: 'from-orange-500/20 to-amber-700/10 border-orange-500/30'
      },
      {
        title: 'Зима',
        subtitle: 'Святкова площа',
        description:
          'Засніжений простір із головною ялинкою та затишною зимовою магією.',
        badge: '🎄 Зима',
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

  useEffect(() => {
    const saved = localStorage.getItem('bouncevik-lang') as Lang | null
    if (saved === 'en' || saved === 'ua') {
      setLang(saved)
    } else if (navigator.language.toLowerCase().startsWith('uk')) {
      setLang('ua')
    }
  }, [])

  const handleLangChange = (nextLang: Lang) => {
    setLang(nextLang)
    localStorage.setItem('bouncevik-lang', nextLang)
  }

  const t = CONTENT[lang]

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0f141c] text-slate-100">
      {/* Фонове м'яке світіння */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-[#0057b7]/20 via-[#2e7d32]/15 to-[#ffdd00]/10 blur-3xl" />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-16 px-4 py-8 md:py-14">
        {/* Верхня панель із перемикачем мови */}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {t.seasons.map(season => (
              <div
                key={season.title}
                className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-b p-5 transition-all duration-300 hover:-translate-y-1 ${season.accent}`}
              >
                <div>
                  <span className="inline-block rounded-lg bg-black/30 px-2.5 py-1 text-xs font-medium text-white">
                    {season.badge}
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-white">
                    {season.title}
                  </h3>
                  <p className="text-xs font-medium text-slate-300">
                    {season.subtitle}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                    {season.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ТЕХНОЛОГІЧНИЙ СТЕК */}
        <section className="flex flex-col items-center border-t border-white/10 pt-10">
          {techStackSlot}
        </section>
      </div>
    </main>
  )
}
