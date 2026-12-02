/**
 * The "sunset" backdrop: the team's landscape artwork (glowing sun over
 * misty mountains and a pagoda) fixed behind the whole app.
 *
 * Layers, back to front:
 *  1. the artwork itself, drifting with a very slow Ken Burns pan
 *  2. a theme-aware scrim — deep midnight navy in dark mode, pale warm
 *     haze in light mode — so frosted glass panels and text stay readable
 *  3. soft sunset glows: warm orange near the sun, a champagne wash over
 *     the sky and a cool slate-blue mist along the ground, gently breathing
 *
 * Pure CSS animation (respects prefers-reduced-motion) and no client JS,
 * so it renders identically on the server and shows through on every
 * screen, including the passcode gate.
 */
export function Backdrop() {
  return (
    <div className="backdrop-root" aria-hidden>
      <div className="backdrop-photo" />
      <div className="backdrop-scrim" />
      <div className="backdrop-glow" />
    </div>
  )
}
