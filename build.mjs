import {build} from 'esbuild';
await build({
  entryPoints:['main.tsx'],outfile:'app.js',bundle:true,minify:true,
  jsx:'automatic',target:'es2022',define:{'process.env.NODE_ENV':'"production"'},
  legalComments:'eof'
});
