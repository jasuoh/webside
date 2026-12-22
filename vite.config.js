// GitHub Pages cannot send headers, so the policy is a meta tag. Build only: the dev server needs inline styles.
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'";
const csp = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
};

// Relative paths, so the build works on GitHub Pages under any repository name.
export default { base: './', build: { chunkSizeWarningLimit: 900 }, plugins: [csp] };
