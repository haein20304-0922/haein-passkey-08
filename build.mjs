import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
const read=f=>readFileSync(f,'utf8');
mkdirSync('dist/server',{recursive:true});
mkdirSync('dist/.openai',{recursive:true});
writeFileSync('dist/.openai/hosting.json',existsSync('.openai/hosting.json')?read('.openai/hosting.json'):JSON.stringify({d1:'DB',r2:null}));
const files={'/':'index.html','/vault.js':'vault.js','/vault.css':'vault.css','/passkeys.js':'node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js'};
const assets=Object.fromEntries(Object.entries(files).map(([p,f])=>[p,read(f)]));
await build({entryPoints:['worker.mjs'],bundle:true,platform:'browser',target:'es2022',format:'esm',outfile:'dist/server/index.js',define:{ASSETS:JSON.stringify(assets)}});
