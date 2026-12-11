import './style.css'
import {Chess} from 'chess.js'
import {arena} from './arena.js'
import {think,cancelThink} from './ai.js'
import {connectDirect} from './direct.js'
import {portable} from './files.js'
import {connectRoom} from './network.js'
import {chime,sound,toggle,prefs,silence} from './audio.js'
import {el,btn,icon,ico,text,rule,how,levels,role,piece,san,title,setup} from './ui.js'

let game,board,me='w',horses,records=[],room,net,version=0,inGame=false,processing=false,sending=false,selection='',legal=[],popup='',result,promotion
let online=false,level=2,horse='g',join=false,code='',camera='strategy',offline=false,screen='home',cinema=localStorage.getItem('vesperCinema')!=='0'
let direct=portable||localHost()
let timer,gameId='',job=0
const rival=()=>me==='w'?'b':'w',levelsPT={strategy:'Estratégica',top:'Aérea',rider:'Montaria'},delay=t=>new Promise(r=>setTimeout(r,t))
const query=new URLSearchParams(location.search)
function toast(msg,ms=3000){
 clearTimeout(timer);el('toast').textContent=msg;el('toast').hidden=false
 timer=setTimeout(()=>el('toast').hidden=true,ms)
}
function dialog(kind,question,body){
 popup=kind;el('modal').hidden=false
 el('dialog').innerHTML=`<h2 id="question">${question}</h2>${rule}${body}`
}
function dismiss(){popup='';el('modal').hidden=true}
function quick(){
 el('quick').innerHTML=icon('sound',prefs.sound?'volume':'mute',prefs.sound?'Desligar som':'Ligar som')+icon('full',document.fullscreenElement?'exit':'full',document.fullscreenElement?'Sair da tela cheia':'Tela cheia')+(inGame?icon('pause','menu','Menu da partida'):'')
}
function openSetup(mode){
 online=mode;screen='options';el('menu').innerHTML=setup({online,horse,level,join,code,direct,portable})
 if(join&&mode)el('code').addEventListener('input',e=>code=e.target.value=e.target.value.toUpperCase().replace(/[^A-Z2-9]/g,''))
}
function exit(){
 version++;job++;cancelThink();silence();dismiss();board?.clear();inGame=false
 net?.close();net=room=null;gameId='';sending=processing=offline=false;result=null
 el('hud').hidden=true;el('hud').className='';el('lobby').hidden=false;el('skip').hidden=true;el('toast').hidden=true
}
function home(){
 exit();online=join=false;code='';screen='home';if(!portable)history.replaceState(null,'',location.pathname)
 el('menu').innerHTML=title();quick()
}
function waiting(){
 screen='waiting'
 el('menu').innerHTML=`<div class="setup">${text('home','back','Cancelar')}<h2>Sala privada</h2>${rule}<label>Código do duelo</label><h3 class="room">${room.code}</h3>
 <p>Aguardando o outro jogador…</p>${btn('copy','copy',direct||localHost()?'Copiar código':'Copiar convite',true)}<p id="network-note"></p></div>`
 el('network-note').textContent=direct?'Passe o código para quem também tem o jogo. Mantenha esta aba aberta.':localHost()?'O código funciona para quem abrir o jogo neste mesmo servidor.':'Compartilhe o link com seu oponente.'
}
function localHost(){return ['localhost','127.0.0.1','[::1]'].includes(location.hostname)}
async function copyInvite(){
 const invite=direct||localHost()?room.code:location.href
 try{await navigator.clipboard.writeText(invite);toast(direct||localHost()?'Código copiado':'Link copiado')}
 catch{
  const i=document.createElement('textarea');i.value=invite;document.body.append(i);i.select()
  const ok=document.execCommand('copy');i.remove();toast(ok?'Convite copiado':invite,6000)
 }
}
function connect(){
 if(join&&code.length!==6){toast('Digite as seis letras ou números do código.');el('code')?.focus();return}
 const n=++version
 online=true;screen='joining'
 el('menu').innerHTML=`<div class="setup"><h2>Conectando…</h2>${rule}${text('home','back','Cancelar')}</div>`
 net=(direct?connectDirect:connectRoom)({code:join?code:'',horse,
  onStatus(msg){if(n!==version)return;offline=msg!=='Conectado';if(inGame)hud();if(offline)toast(msg)},
  onError(msg){
   if(n!==version)return
   sending=false
   if(!room||!inGame){net?.close();net=room=null;openSetup(true)}
   if(inGame&&/conexão|conectar|outra aba/i.test(msg)){offline=true;dialog('offline','Conexão encerrada',btn('home','back','Menu principal',true))}
   toast(msg,4500)
  },
  onState(s){
   if(n!==version)return
   room=s;me=s.side;code=s.code;horses=s.horses;offline=sending=false
   if(!direct)history.replaceState(null,'',location.pathname+'?sala='+s.code)
   if(!s.horses.b){waiting();return}
   if(gameId!==s.gameId){
    gameId=s.gameId;begin(s.moves,s.moves.length===0);return
   }
   if(result){end(s.result,false);return}
   if(!processing)sync()
   else hud()
  }
 })
}
function getArena(){
 if(board)return true
 try{
  board=arena(el('world'),pick,view=>{camera=view;if(inGame)tools()})
  board.setCinema(cinema);return true
 }catch(error){
  console.error(error);dialog('failed','Falha ao abrir o salão','<p>Não foi possível iniciar o 3D. Verifique se o WebGL 2 e a aceleração gráfica estão disponíveis.</p>'+btn('home','back','Voltar',true));return false
 }
}
async function begin(moves=[],intro=true){
 const seq=++job;cancelThink();dismiss();silence()
 if(!getArena())return
 game=new Chess();records=moves.map(m=>game.move(m))
 inGame=true;processing=true;result=promotion=null;screen='board';selection='';legal=[]
 el('hud').className=intro?'intro':'';el('hud').hidden=false;el('lobby').hidden=true;el('skip').hidden=!intro;el('toast').hidden=true
 quick();hud()
 const ok=await board.reset(game,records,me,horses,intro)
 if(seq!==job||!ok)return
 el('skip').hidden=true;el('hud').className=''
 processing=false;sync()
}
function solo(){
 me='w';horses={w:horse,b:horse==='g'?'b':'g'};online=false;begin()
}
function historyView(){
 if(!records.length)return '<p class="empty">Nenhum lance</p>'
 let html='<div class="history">'
 for(let i=0;i<records.length;i+=2){
  const display=j=>records[j]?`<b class="${records.length-1===j?'recent':''}">${san(records[j].san)}</b>`:'<b>·</b>'
  html+=`<div><span>${i/2+1}.</span>${display(i)}${display(i+1)}</div>`
 }
 return html+'</div>'
}
function tools(){
 el('tools').innerHTML=`${text('camera','camera',levelsPT[camera])}${text('overhead','board','Visão geral')}${online?'':`<button class="text" data-do="undo" ${!records.length||processing||result?'disabled':''}>${ico('undo',18)}Desfazer</button>`}<span class="compact">${text('moves','history','Lances')}</span>`
}
const connected=()=>!online||(!offline&&room?.connected.w&&room?.connected.b)
function hud(){
 if(!inGame)return
 const turn=game.turn(),mine=me===turn,check=game.inCheck()
 el('turn').textContent=result?'Fim da partida':processing?'Em movimento…':!connected()?'Reconectando…':check?(mine?'Você está em xeque':'Xeque no rival'):mine?'Sua vez':online?'Vez do rival':'Pensando…'
 el('turn').className=check?'danger':''
 function profile(color){
  const mine=color===me,who=mine?'Você':online?'Oponente':levels[level-1]
  return `<div class="player ${color} ${turn===color?'active':''}"><i>${ico(mine?'player':'crown',26)}</i><b>${who}</b><span class="overline">${color==='w'?'Brancas':'Pretas'}</span><div class="taken">${records.filter(m=>m.color===color&&m.captured).map(m=>piece[m.captured]).join('')}</div></div>`
 }
 el('players').innerHTML=profile(rival())+rule+profile(me)
 el('ledger').innerHTML='<div class="tableTitle">Lances</div>'+historyView()
 const log=el('ledger').querySelector('.history');if(log)log.scrollTop=log.scrollHeight
 tools()
 let king=''
 if(check)king=game.board().flat().find(p=>p?.type==='k'&&p.color===turn).square
 board.highlight(selection,legal,records.at(-1),king)
}
function sync(){
 if(!inGame||processing||result)return
 if(online&&records.length<room.moves.length){play(room.moves[records.length]);return}
 if(online&&room.result){end(room.result);return}
 if(game.isGameOver()){
  end({winner:game.isCheckmate()?(game.turn()==='w'?'b':'w'):null,reason:game.isCheckmate()?'Xeque-mate':game.isStalemate()?'Rei afogado':game.isThreefoldRepetition()?'Repetição tripla':game.isInsufficientMaterial()?'Material insuficiente':'Regra dos 50 lances'});return
 }
 hud()
 if(!online&&game.turn()!==me){
  const seq=job,ply=records.length
  Promise.all([think(records,level),delay(490)]).then(([m])=>{
   if(!inGame||seq!==job||result||records.length!==ply||!m)return
   play(m)
  })
 }
}
async function play(m){
 const seq=job
 processing=true;selection='';legal=[]
 const applied=game.move(m);records.push(applied)
 if(applied.captured&&cinema)el('hud').classList.add('cut')
 hud()
 const ok=await board.move(applied)
 if(!ok||seq!==job)return
 el('hud').classList.remove('cut');processing=false
 if(game.inCheck()&&!game.isGameOver())sound('xeque',.51)
 sync()
}
function take(m){
 selection='';legal=[]
 if(online){sending=net.move({from:m.from,to:m.to,promotion:m.promotion});hud()}
 else play(m)
}
function pick(square){
 if(!inGame||result||processing||sending||game.turn()!==me||!connected()||popup)return
 const move=legal.find(m=>m.to===square)
 if(move){
  if(move.promotion){
   promotion={from:move.from,to:square}
   dialog('promote','Promover peão','<div class="promo">'+['q','r','b','n'].map(t=>`<button data-do="promote-${t}"><span>${piece[t]}</span>${role[t]}</button>`).join('')+'</div>'+text('dismiss','back','Cancelar'))
  }else take(move)
  return
 }
 if(square&&square!==selection&&game.get(square)?.color===me){
  selection=square;legal=game.moves({square,verbose:true})
  chime(69+(square.charCodeAt(0)%5),.071)
 }else {selection='';legal=[]}
 hud()
}
function end(r,first=true){
 if(!r)return
 result=r;hud();selection='';legal=[]
 if(first)sound(r.winner===me?'vitoria':'xeque',.72,r.winner===me?1:.72)
 const mine=room?.rematch?.[me],theirs=room?.rematch?.[rival()]
 const more=online?`<p>${mine?'Aguardando o outro jogador…':theirs?'Seu oponente pediu revanche.':''}</p>${btn('rematch','undo','Revanche',true,mine||!connected()?'disabled':'')}`:btn('restart','undo','Jogar de novo',true)
 dialog('end',r.winner===null?'Empate':r.winner===me?'Vitória':'Derrota',`<p>${r.reason} · ${records.length} ${records.length===1?'lance':'lances'}</p>${more}${text('home','back','Menu principal')}`)
}
function pause(){
 if(!inGame||result)return
 const option=(id,label,on)=>`<button data-do="${id}">${label}<b>${on?'Sim':'Não'}</b></button>`
 dialog('pause','Menu da partida',`<div class="settings">${option('sound','Som',prefs.sound)}${option('music','Trilha sonora',prefs.music)}${option('cinema','Câmera nas capturas',cinema)}</div>
 ${btn('dismiss','arrow','Continuar',true)}${online?btn('resign','crown','Desistir'):btn('restart','undo','Recomeçar')}${text('leave','back','Menu principal')}`)
}
function act(a){
 if(!a)return
 if(!['sound','music'].includes(a))chime(a==='start'?74:67,.047)
 if(a.startsWith('promote-')){dismiss();take({...promotion,promotion:a.slice(-1)});return}
 if(a.startsWith('level-')){level=+a.slice(-1);openSetup(false);return}
 if(a.startsWith('horse-')){horse=a.slice(-1);openSetup(online);return}
 if(a.startsWith('join-')){join=a==='join-true';openSetup(true);return}
 switch(a){
 case 'home':home();break
 case 'solo':openSetup(false);break
 case 'online':join=false;openSetup(true);break
 case 'transport':direct=!direct;openSetup(true);break
 case 'start':online?connect():solo();break
 case 'guide':dialog('guide','Como jogar',how+btn('dismiss','tick','Entendi',true));break
 case 'dismiss':dismiss();break
 case 'copy':copyInvite();break
 case 'sound':case 'music':toggle(a);quick();if(popup==='pause')pause();break
 case 'full':if(!document.fullscreenEnabled){toast('Tela cheia indisponível neste navegador.');break}(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('Tela cheia indisponível neste navegador.'));break
 case 'pause':pause();break
 case 'skip':board.skip();break
 case 'overhead':board.chooseView('strategy');break
 case 'camera':board.chooseView(camera==='strategy'?'top':camera==='top'?'rider':'strategy');break
 case 'moves':dialog('moves','Lances',historyView()+text('dismiss','back','Voltar'));{const log=el('dialog').querySelector('.history');if(log)log.scrollTop=log.scrollHeight}break
 case 'undo':if(records.length&&!processing&&!online&&!result)begin(records.slice(0,game.turn()===me?-2:-1),false);break
 case 'cinema':cinema=!cinema;localStorage.setItem('vesperCinema',cinema?'1':'0');board.setCinema(cinema);pause();break
 case 'restart':if(!online)solo();break
 case 'resign':case 'leave':
  if(!online){home();break}
  dialog('confirm','Desistir do duelo?',`<p>Seu oponente vence por desistência.</p>${btn('doResign','crown','Desistir',true)}${text('pause','back','Voltar')}`);break
 case 'doResign':net.resign();dismiss();break
 case 'rematch':net.rematch();break
 }
}
document.addEventListener('click',e=>{
 if(e.target===el('modal')&&!['end','failed','offline'].includes(popup)){dismiss();return}
 const button=e.target.closest('button[data-do]')
 if(button&&!button.disabled)act(button.dataset.do)
})
document.addEventListener('pointerover',e=>{if(e.target.closest('.action')&&!e.target.closest('.action').contains(e.relatedTarget))chime(81,.012)})
document.addEventListener('fullscreenchange',quick)
document.addEventListener('keydown',e=>{
 if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.key==='Escape'){
  if(popup){if(!['end','failed','offline'].includes(popup))dismiss()}
  else if(inGame){if(selection)pick('');else pause()}else if(screen!=='home')home()
 }else if(e.key==='Enter'&&e.target===el('code'))act('start')
 else if(inGame&&!popup&&e.key.toLowerCase()==='c')act('camera')
 else if(e.code==='Space'&&!el('skip').hidden){e.preventDefault();board.skip()}
})
for(let i=0;i<61;i++){
 const p=document.createElement('i'),s=1+Math.random()*2.5
 p.style.cssText=`left:${100*Math.random()}%;top:${19+Math.random()*96}%;width:${s}px;height:${s}px;animation-delay:-${Math.random()*15}s;animation-duration:${6+Math.random()*12}s`;el('embers').append(p)
}
const invite=query.get('sala')?.toUpperCase()
if(invite&&/^[A-Z2-9]{6}$/.test(invite)){
 quick();direct=false;join=true;code=invite
 if(performance.getEntriesByType('navigation')[0]?.type==='reload'&&sessionStorage.getItem('vesper-seat-'+code))connect()
 else openSetup(true)
}else home()
if(import.meta.env.DEV)window.vesperTest={square:s=>board?.project(s),metrics:()=>board?.metrics(),fen:()=>game?.fen(),get phase(){return{inGame,processing,selection,turn:game?.turn(),online,me}}}

