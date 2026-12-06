// Run against Wrangler's emitted Worker, where bundling can change the exported code.
// The delivery must be the shared Admira Director player (interactive-player.mjs), with
// every inline script parseable on its own and free of esbuild's Worker-only helpers.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {demoProject} from '../../assets/interactive-demo-project.mjs';
const {default:worker}=await import(pathToFileURL(process.argv[2]).href);
const id='a'.repeat(64),row={id,project:JSON.stringify(demoProject())};
const response=await worker.fetch(new Request('https://preview.test/api/deliveries/'+id+'/player'),{LIBRARY_DB:{prepare:()=>({bind:()=>({first:async()=>row})})}});
assert.equal(response.status,200);const html=await response.text();
assert.match(html,/<meta name="generator" content="AInimation Studio · Admira Director player-\d+"/);
assert.match(html,/Content-Security-Policy" content="default-src 'none'/);
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
assert.equal(scripts.length,3,'blindaje, motores y player');
for(const code of scripts){assert.doesNotThrow(()=>new Function(code));assert.doesNotMatch(code,/\b__name\b/);}
for(const name of ['xp-plan','xp-rules'])JSON.parse(html.match(new RegExp(`<script type="application/json" id="${name}">([\\s\\S]*?)</script>`))[1]);
console.log('Bundled Worker: the delivery is the shared player, self-contained and parseable.');
