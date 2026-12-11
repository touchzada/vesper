// Build the portable game without a web server. Media, fonts and worker stay local.
import fs from 'node:fs'
import path from 'node:path'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('./',import.meta.url)))
const read=p=>fs.readFileSync('dist/'+p,'utf8')
const mime={'.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.mp3':'audio/mpeg'}
const data=p=>'data:'+mime[path.extname(p)]+';base64,'+fs.readFileSync('dist/'+p).toString('base64')
const html=read('index.html')
const entry=html.match(/crossorigin src="\/([^"]+\.js)"/)[1]
const style=html.match(/crossorigin href="\/([^"]+\.css)"/)[1]
const css=read(style).replace(/url\(["']?\/([^'")]+)["']?\)/g,(_,p)=>'url("'+data(p)+'")')
const result=await build({entryPoints:['dist/'+entry],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,write:false,legalComments:'inline'})
let injected=false
const js=result.outputFiles[0].text.replace(/new URL\("\/(assets\/ai-worker-[^"]+\.js)",import.meta.url\),\{type:"module"\}/g,(_,p)=>{
 injected=true
 return 'globalThis.VESPER_WORKER,{type:"classic"}'
})
if(!injected)throw Error('Worker was not bundled.')
const worker=fs.readdirSync('dist/assets').find(x=>x.startsWith('ai-worker-'))
const resources={}
for(const p of fs.readdirSync('dist',{recursive:true})){
 const s=p.replaceAll('\\','/')
 if(s.startsWith('assets/')||['vesper.png','estrela.svg'].includes(s)||!mime[path.extname(s)])continue
 resources['/'+s]=data(s)
}
const notices=fs.existsSync('CREDITOS.txt')?fs.readFileSync('CREDITOS.txt','utf8'):''
const script='globalThis.VESPER_FILES='+JSON.stringify(resources)+';globalThis.VESPER_WORKER=URL.createObjectURL(new Blob(['+JSON.stringify(read('assets/'+worker))+'],{type:"text/javascript"}));\n'+js
const out=html.replace(/<script type="module".+?<\/script>/g,'').replace(/<link rel="(modulepreload|preload|stylesheet)"[^>]+>/g,'').replace('/estrela.svg',data('estrela.svg')).replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>'<script type="text/plain" id="creditos">'+notices.replace(/<\/script/gi,'<\\/script')+'</script><script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'</script></body>')
const filename=process.argv[2]||'../Vesper.html'
fs.writeFileSync(filename,out)
console.log(filename,fs.statSync(filename).size,'bytes,',Object.keys(resources).length,'media resources')

