import {ImageResponse} from 'next/og'

export const size = {
  width: 180,
  height: 180
}
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0f172a', // solid dark background (iOS will automatically round the icon's corners)
        position: 'relative'
      }}
    >
      {/* asymmetrical panel with a rounded top-left corner */}
      <div
        style={{
          position: 'absolute',
          top: 22,
          left: 22,
          width: 126,
          height: 122,
          background: 'rgba(46, 125, 50, 0.28)',
          borderTopLeftRadius: 65
        }}
      />
      {/* gradient letter B */}
      <div
        style={{
          fontSize: 132,
          fontWeight: 900,
          fontFamily: 'sans-serif',
          backgroundImage:
            'linear-gradient(180deg, #0057b7 0%, #2e7d32 50%, #ffdd00 100%)',
          backgroundClip: 'text',
          color: 'transparent',
          marginTop: 18,
          marginLeft: 14
        }}
      >
        B
      </div>
    </div>,
    {...size}
  )
}
