/**
 * The "moonrise" backdrop: the team's night-lake photo (crescent moon over
 * snowy peaks, golden light on still water) fixed behind the whole app.
 *
 * Layers, back to front:
 *  1. the photo itself, drifting with a very slow Ken Burns pan
 *  2. a theme-aware scrim — deep midnight in dark mode, pale dawn mist in
 *     light mode — so frosted glass panels and text stay readable
 *  3. a soft golden bloom near the radiant peak + a cool moonlight wash
 *     over the sky, gently breathing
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
