import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
// El player del Creador lleva dentro los motores XPL y Admingo como texto: se regeneran antes de copiar.
import {buildRuntime} from '../scripts/build-player-runtime.mjs';buildRuntime();
const root=new URL('./preview-public/',import.meta.url);await mkdir(new URL('assets/',root),{recursive:true});await mkdir(new URL('interactivos/',root),{recursive:true});
await mkdir(new URL('assets/creativito/',root),{recursive:true});
const creativeFiles=[
 'interactive-quiz.mjs','creativito/quiz-stock.mjs','creativito/quiz-editor.mjs','creativito/quiz.css',
 'interactive-creativito.mjs','creativito/design.mjs','creativito/idioma.mjs','creativito/workshop.css',
 'creativito/admira-logo-retro.svg','creativito/win95-asistente-escena.mjs',
 'admira-resource-updates.mjs','admira-resource-batch.mjs','admira-preflight.mjs','cafeteria-stock-picker.mjs',
 'admira-format-package.mjs','admira-roundtrip.mjs','site-session.mjs'
];
for(const name of [...creativeFiles,'interactive-creator.css','interactive-creator.mjs','interactive-auth.mjs','interactive-cloud.mjs','interactive-conflicts.mjs','interactive-provenance.mjs','interactive-delivery.mjs','interactive-delivery-history.mjs','interactive-director.mjs','interactive-director-workspace.mjs','interactive-director-bridge.mjs','interactive-image-import.mjs','interactive-interface.mjs','interactive-library.mjs','interactive-project.mjs','interactive-cafeteria.mjs','admira-player.mjs','admira-runtime.mjs','interactive-player.mjs','interactive-plan.mjs','interactive-cafeteria-editor.mjs','interactive-demo.mjs','interactive-demo-project.mjs','favicon.svg'])await copyFile(new URL('../assets/'+name,import.meta.url),new URL('assets/'+name,root));
await mkdir(new URL('assets/demos/interactivo/',root),{recursive:true});
for(const name of ['demo-interactivo.mp4','demo-interactivo.jpg','demo-interactivo.es.vtt'])await copyFile(new URL('../assets/demos/interactivo/'+name,import.meta.url),new URL('assets/demos/interactivo/'+name,root));
let html=await readFile(new URL('../interactivos/index.html',import.meta.url),'utf8');html=html.replace('<button id="director" type="button">Afinar en Director</button>','').replace('href="../index.html"','href="/interactivos/"').replace('<a href="../studio.html">Animación</a>','').replace('<a href="../xperiencias/">Xperiencias</a>','');await writeFile(new URL('interactivos/index.html',root),html);await writeFile(new URL('index.html',root),'<meta http-equiv="refresh" content="0;url=/interactivos/">');
