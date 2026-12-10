import { build } from 'esbuild'
await build({
  entryPoints: ['src/client/index.tsx'],
  outfile: 'lib/client.js',
  format: 'cjs',
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  external: [
    'zod',
    'react',
    'react/jsx-runtime',
    '@deepseek-ai/dsh-client-ui-primitives',
  ],
  banner: {
    js: 'window.__ModuleLoader__.load({id:"dsh-openai-bridge",factory:(require)=>{var module={exports:{}};var exports=module.exports;',
  },
  footer: { js: 'return module.exports;}});' },
})
