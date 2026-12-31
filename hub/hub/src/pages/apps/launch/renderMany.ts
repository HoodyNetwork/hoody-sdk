// For tests only: `renderPage` over the sample `many` (apps in every state), unless the test names another one. The page's
// own default sample is the plain shelf. The function comes from the test: only a test file may import @app/testing.
export const onMany = <P, O extends { state?: string }, R>(render: (page: P, opts?: O) => R) =>
  (page: P, opts?: O): R => render(page, { state: 'many', ...opts } as O);
