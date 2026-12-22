const fs=require('node:fs'),http=require('node:http')
http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost')
 if(req.method==='POST'&&url.pathname==='/send'&&/^audio\//.test(req.headers['content-type'])&&/^[-a-f0-9]{36}$/.test(url.searchParams.get('id'))){
 let chunks=[],n=0
 req.on('data',b=>{if((n+=b.length)>10000000)req.destroy();else chunks.push(b)})
 req.on('end',()=>{try{
 fs.mkdirSync('sent',{recursive:true})
 const file='sent/'+url.searchParams.get('id')
 fs.writeFileSync(file+'.audio',Buffer.concat(chunks))
 fs.writeFileSync(file+'.json',JSON.stringify({home:url.searchParams.get('home'),mime:req.headers['content-type']}))
 res.end('ok')
 }catch{res.writeHead(500).end()}})
 return}
 const name={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/areas.js':'areas.js'}[url.pathname]
 const asset=url.pathname.startsWith('/assets/')?url.pathname.slice(1):name
 if(!asset||typeof asset!=='string')return res.writeHead(404).end()
 const type=asset.endsWith('.js')?'application/javascript':asset.endsWith('.css')?'text/css':asset.endsWith('.png')?'image/png':'text/html; charset=utf-8'
 res.setHeader('Content-Type',type);res.end(fs.readFileSync(asset))
}).listen(4173,'127.0.0.1')
