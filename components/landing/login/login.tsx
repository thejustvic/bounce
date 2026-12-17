'use client'

import {Hero} from '@/components/daisyui/hero'
import {AuthView} from '@/components/global-provider/types'
import {CaptchaProvider} from './captcha/captcha-provider'
import EmailLoginProvider from './email-login/email-login-provider'
import {LoginProviders} from './login-provider'

export const Login = ({cookieAuthView}: {cookieAuthView: AuthView}) => {
  return (
    <Hero>
      <Hero.Content className="p-0">
        <EmailLoginProvider cookieAuthView={cookieAuthView}>
          <CaptchaProvider>
            <LoginProviders />
          </CaptchaProvider>
        </EmailLoginProvider>
      </Hero.Content>
    </Hero>
  )
}
