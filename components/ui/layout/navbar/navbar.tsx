'use client'

import {getSearchCard} from '@/components/cards/get-search-card'
import {useCheckCardExistInCurrentTeam} from '@/components/cards/use-check-card-exist-in-current-team'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useLoggingOff} from '@/components/global-provider/use-logging-off'
import {useSupabase} from '@/utils/supabase-utils/supabase-provider'
import {UserImage} from '@ui/layout/user-image'
import {Button} from '@ui/primitives/button'
import {Dropdown} from '@ui/primitives/dropdown'
import {Navbar as Nav} from '@ui/primitives/navbar'
import {Toggle} from '@ui/primitives/toggle'

import {observer} from 'mobx-react-lite'
import {isMobile} from 'react-device-detect'

import tw from '@ui/tw-styled-components'
import {NavbarLeftDrawerButton} from './navbar-left-drawer-button'
import {NavbarOpenTeamButton} from './navbar-open-team-button'
import {NavbarRightDrawerButton} from './navbar-right-drawer-button'
import {NavbarSearch} from './navbar-search'
import {NavbarTeamSelect, useTeamSync} from './navbar-team-select'

const TwNavbar = tw(Nav)`
  px-0
  bg-base-200
  gap-6
  justify-between
`

export const Navbar = observer(() => {
  useLoggingOff()
  useTeamSync()
  useCheckCardExistInCurrentTeam()

  const cardId = getSearchCard()

  if (isMobile) {
    return (
      <TwNavbar>
        {cardId && <NavbarLeftDrawerButton />}
        <NavCenter />
        <NavEndMobile />
      </TwNavbar>
    )
  }
  return (
    <TwNavbar>
      <NavStart />
      <NavCenter />
      <NavEnd />
    </TwNavbar>
  )
})

const TwWrapper = tw.div`
  flex
  gap-2
  items-center
`

const NavStart = () => {
  const cardId = getSearchCard()

  return (
    <Nav.Start className="flex items-center gap-6">
      {cardId && <NavbarLeftDrawerButton />}
      <TwWrapper>
        <NavbarOpenTeamButton />
        <NavbarTeamSelect />
      </TwWrapper>
    </Nav.Start>
  )
}

const TwNavCenter = tw(Nav.Center)`
  font-mono
  text-lg
  w-full
`

const NavCenter = () => {
  return (
    <TwNavCenter>
      <NavbarSearch />
    </TwNavCenter>
  )
}

const TwNavEndWrapper = tw.div`
  flex
  items-center
  gap-6
`

const NavEnd = () => {
  return (
    <Nav.End className="gap-2">
      <TwNavEndWrapper>
        <div className="flex gap-2">
          <AvatarDropdown />
        </div>
        <NavbarRightDrawerButton />
      </TwNavEndWrapper>
    </Nav.End>
  )
}

const NavEndMobile = () => {
  return (
    <Nav.End className="gap-2 w-auto">
      <TwNavEndWrapper>
        <div className="flex gap-2">
          <AvatarDropdownMobile />
        </div>
        <NavbarRightDrawerButton />
      </TwNavEndWrapper>
    </Nav.End>
  )
}

const TwDropdownMenu = tw(Dropdown.Menu)`
  shadow-lg
  bg-base-200
  gap-4
`

const AvatarDropdown = observer(() => {
  const [state, store] = useGlobalStore()
  const {supabase, user} = useSupabase()
  const cardId = getSearchCard()

  const handleLogout = async () => {
    store.setLogging('logout')
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  if (!user) {
    return null
  }

  return (
    <Dropdown placements={['end']} hover>
      <UserImage src={user.user_metadata?.avatar_url} />
      <TwDropdownMenu>
        {cardId && (
          <div className="flex flex-col">
            <LabelShowRightMenu />
            <LabelAlwaysShowVisualTabFullscreen />
          </div>
        )}
        <Button
          soft
          color="info"
          onClick={handleLogout}
          disable={state.logging.logout}
          loading={state.logging.logout}
        >
          Logout
        </Button>
      </TwDropdownMenu>
    </Dropdown>
  )
})

const AvatarDropdownMobile = observer(() => {
  const [state, store] = useGlobalStore()
  const {supabase, user} = useSupabase()
  const cardId = getSearchCard()

  const handleLogout = async () => {
    store.setLogging('logout')
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  if (!user) {
    return null
  }

  return (
    <Dropdown className="pointer-events-auto" placements={['end']}>
      <div tabIndex={0} role="button">
        <UserImage src={user.user_metadata?.avatar_url} />
      </div>
      <div tabIndex={0}>
        <TwDropdownMenu>
          <div className="flex gap-1 items-center">
            <NavbarTeamSelect />
            <NavbarOpenTeamButton />
          </div>
          {cardId && (
            <div className="flex flex-col">
              <LabelShowRightMenu />
              <LabelAlwaysShowVisualTabFullscreen />
            </div>
          )}
          <Button
            soft
            color="info"
            onClick={handleLogout}
            disable={state.logging.logout}
            loading={state.logging.logout}
          >
            Logout
          </Button>
        </TwDropdownMenu>
      </div>
    </Dropdown>
  )
})

const LabelShowRightMenu = observer(() => {
  const [state, store] = useGlobalStore()
  return (
    <Dropdown.Item className="flex">
      <label className="fieldset-label w-full justify-between">
        <span className="truncate">show right menu on hover</span>
        <Toggle
          checked={state.showRightMenuOnHover}
          onChange={store.setShowRightMenuOnHoverToggle}
        />
      </label>
    </Dropdown.Item>
  )
})

const LabelAlwaysShowVisualTabFullscreen = observer(() => {
  const [state, store] = useGlobalStore()
  return (
    <Dropdown.Item className="flex">
      <label className="fieldset-label w-full justify-between">
        <span className="truncate">show visual tab fullscreen</span>
        <Toggle
          checked={state.alwaysShowVisualTabFullscreen}
          onChange={store.toggleAlwaysShowVisualTabFullscreen}
        />
      </label>
    </Dropdown.Item>
  )
})
