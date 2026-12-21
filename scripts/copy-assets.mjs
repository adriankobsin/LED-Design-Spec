import fs from 'node:fs';
const out='public/vendor';fs.mkdirSync(out+'/three',{recursive:true});
const copies=[['node_modules/pdfjs-dist/build/pdf.min.js','pdf.min.js'],['node_modules/pdfjs-dist/build/pdf.worker.min.js','pdf.worker.min.js'],['node_modules/pdf-lib/dist/pdf-lib.min.js','pdf-lib.min.js'],['node_modules/xlsx/dist/xlsx.full.min.js','xlsx.full.min.js'],['node_modules/jszip/dist/jszip.min.js','jszip.min.js'],
 ['node_modules/three/build/three.module.js','three/three.module.js'],['node_modules/three/build/three.core.js','three/three.core.js']];
for(const[a,b]of copies){fs.copyFileSync(a,`${out}/${b}`)}
// OrbitControls imports the bare 'three' specifier; point it at the copied module
const oc=fs.readFileSync('node_modules/three/examples/jsm/controls/OrbitControls.js','utf8').replace(/from 'three'/g,"from './three.module.js'");
fs.writeFileSync(`${out}/three/OrbitControls.js`,oc);
console.log('vendor assets copied');
