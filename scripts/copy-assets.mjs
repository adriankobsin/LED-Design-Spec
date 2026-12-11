import fs from 'node:fs';
const out='public/vendor';fs.mkdirSync(out,{recursive:true});
const copies=[['node_modules/pdfjs-dist/build/pdf.min.js','pdf.min.js'],['node_modules/pdfjs-dist/build/pdf.worker.min.js','pdf.worker.min.js'],['node_modules/pdf-lib/dist/pdf-lib.min.js','pdf-lib.min.js'],['node_modules/xlsx/dist/xlsx.full.min.js','xlsx.full.min.js'],['node_modules/jszip/dist/jszip.min.js','jszip.min.js']];
for(const[a,b]of copies){fs.copyFileSync(a,`${out}/${b}`)}
console.log('vendor assets copied');
