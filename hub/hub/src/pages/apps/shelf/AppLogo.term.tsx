// The terminal's AppLogo: nothing. The web draws the logo as shapes, which a terminal cannot, and the app's name always
// stands beside it.
export function AppLogo(_: { names: readonly (string | undefined)[]; size: number }) {
  return null;
}
