import {AuthView} from '@/components/global-provider/types'
import {LandingContent} from '@/components/landing/landing-content'
import {Login} from '@/components/landing/login/login'
import {TechStackCarousel} from '@/components/landing/tech-stack-carousel/tech-stack-carousel'
import {cookies} from 'next/headers'
import {Suspense} from 'react'
import Loading from './loading'

export default async function Page() {
  const cookieStore = await cookies()
  const cookieAuthView =
    (cookieStore.get('auth-view')?.value as AuthView) ?? 'register'

  return (
    <Suspense fallback={<Loading />}>
      <LandingContent
        loginSlot={<Login cookieAuthView={cookieAuthView} />}
        techStackSlot={<TechStackCarousel />}
      />
    </Suspense>
  )
}
