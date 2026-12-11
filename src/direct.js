import { Peer } from 'peerjs'
import { Chess } from 'chess.js'

const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const id=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(n=>letters[n%32]).join('')
const prefix='vesper-xb-v1-'
const other=s=>s==='w'?'b':'w'
function result(g){
 if(g.isCheckmate())return {winner:other(g.turn()),reason:'Xeque-mate'}
 if(g.isDraw())return {winner:null,reason:g.isStalemate()?'Rei afogado':g.isInsufficientMaterial()?'Material insuficiente':g.isThreefoldRepetition()?'Repetição tripla':'Regra dos 50 lances'}
 return null
}
// Reliable ordered channel. Each browser separately validates both players' moves.
// No file contents, audio, profile or screen are shared with the other browser.
export function connectDirect({code,horse,onState,onError,onStatus}){
 const host=!code,side=host?'w':'b',room=code||id(),remote=other(side)
 let peer,link,closed=false,paired=false,initial,handshake,game=new Chess(),round=1
 const snapshot={code:room,side,horses:{w:host?horse:null,b:host?null:horse},connected:{w:host,b:false},moves:[],gameId:room+'-1',result:null,rematch:{w:false,b:false}}
 const sendState=()=>{const copy=structuredClone(snapshot);queueMicrotask(()=>{if(!closed)onState(copy)})}
 function shutdown(){
  closed=true;clearTimeout(initial);clearTimeout(handshake)
  link?.close();peer?.destroy()
 }
 function fail(reason){if(!closed){shutdown();onError(reason)}}
 function disconnect(){
  if(closed)return
  if(!paired)return fail('Não foi possível conectar ao rival. Confira o código e tente de novo.')
  snapshot.connected[remote]=false
  if(!snapshot.result)snapshot.result={winner:side,reason:'Desconexão do rival'}
  onState(structuredClone(snapshot));shutdown()
 }
 function apply(msg,player){
  if(!paired||closed||!msg||msg.round!==round)return false
  if(msg.kind==='resign'&&!snapshot.result)snapshot.result={winner:other(player),reason:'Desistência'}
  else if(msg.kind==='rematch'&&snapshot.result){
   snapshot.rematch[player]=true
   if(snapshot.rematch.w&&snapshot.rematch.b){
    game=new Chess();round++
    Object.assign(snapshot,{gameId:room+'-'+round,moves:[],result:null,rematch:{w:false,b:false}})
   }
  }else if(msg.kind==='move'&&!snapshot.result&&msg.ply===snapshot.moves.length&&player===game.turn()){
   const {from,to,promotion}=msg.move||{}
   if(typeof from!=='string'||typeof to!=='string'||!/^[a-h][1-8]$/.test(from)||!/^[a-h][1-8]$/.test(to))return false
   if(promotion!==undefined&&!['q','r','n','b'].includes(promotion))return false
   try{
    const m=game.move({from,to,promotion})
    snapshot.moves.push(m.promotion?{from,to,promotion:m.promotion}:{from,to})
    snapshot.result=result(game)
   }catch{return false}
  }else return false
  sendState();return true
 }
 function local(kind,move){
  const message={kind,move,ply:snapshot.moves.length,round}
  if(!link?.open||!apply(message,side))return false
  link.send(message);return true
 }
 function listen(conn){
  if(closed||link){conn.on('open',()=>conn.close());return}
  link=conn
  handshake=setTimeout(()=>{if(!paired)disconnect()},16000)
  conn.on('open',()=>conn.send({kind:'seat',horse}))
  conn.on('error',disconnect);conn.on('close',disconnect)
  conn.on('data',msg=>{
   if(closed)return
   if(!paired){
    if(msg?.kind!=='seat'||!['g','b'].includes(msg.horse))return
    paired=true;clearTimeout(handshake);clearTimeout(initial)
    snapshot.horses[remote]=msg.horse;snapshot.connected={w:true,b:true}
    onStatus('Conectado');sendState();return
   }
   apply(msg,remote)
  })
 }
 initial=setTimeout(()=>fail('Tempo de conexão esgotado. Verifique sua internet.'),20000)
 try{
  peer=new Peer(prefix+(host?room:'visitor-'+id()+id()),{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}})
  peer.on('connection',conn=>{if(host)listen(conn);else conn.close()})
  peer.on('open',()=>{
   if(closed||paired)return
   if(host){clearTimeout(initial);onStatus('Conectado');sendState()}
   else listen(peer.connect(prefix+room,{reliable:true,serialization:'json'}))
  })
  peer.on('error',e=>{
   if(!paired&&!closed)fail(e.type==='peer-unavailable'?'Sala não encontrada. Confira o código.':'A conexão direta falhou. Tente outra rede ou use o servidor do jogo.')
  })
  peer.on('disconnected',()=>{if(!closed&&!paired)fail('A conexão com a sala foi interrompida.')})
 }catch{queueMicrotask(()=>fail('Este navegador não oferece suporte à conexão direta.'))}
 return {move:m=>local('move',m),resign:()=>local('resign'),rematch:()=>local('rematch'),close:shutdown}
}
