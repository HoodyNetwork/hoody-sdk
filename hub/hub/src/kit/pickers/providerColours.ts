// The marks their makers draw in colours of their own, for the one place that shows a provider's mark large: the head of the window
// that connects it. OpenAI draws its mark in black or white only, so it takes the text colour and is not here. Lists and choices
// keep the one-colour marks (icons.tsx, providerLogos.ts). Sources: @lobehub/icons-static-svg 1.107.0 (MIT), claude-color.svg and
// gemini-color.svg, shapes and colours unchanged. The marks are trademarks of their owners, used only to name the provider.

/** Claude's colour; the shape is the kit's own `claude` icon. */
export const CLAUDE = '#D97757';

/** Gemini: one shape, filled four times: its blue, and over it three colours that fade out. */
export const GEMINI = {
  view: '0.76 0.76 22.47 22.47',
  d: 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
  ground: '#3186FF',
  fades: [
    { colour: '#08B962', from: [7, 15.5], to: [11, 12], end: 1 },
    { colour: '#F94543', from: [8, 5.5], to: [11.5, 11], end: 1 },
    { colour: '#FABC12', from: [3.5, 13.5], to: [17.5, 12], end: .46 },
  ],
} as const;
