const paths={
 horse:'M6 19c.3-4.5 5.9-5.3 6-9l-2 1-4 2-2-3 4-5 2-3 1 2c5 0 8 5 8 15z M5 22h15 M14 6c2 1 3 3 3 6 M9 7h.2',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2q-9 10 0 20 9-10 0-20 M4 6q8 4 16 0 M4 18q8-4 16 0',
 book:'M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14 M5 9l4 1 M5 12l4 1 M15 10l4-1 M15 13l4-1',
 arrow:'M8 5l7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',
 volume:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
 full:'M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6',exit:'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6',
 menu:'M4 6h16M4 12h16M4 18h16',
 board:'M3 3h18v18H3z M3 9h18M3 15h18M9 3v18M15 3v18',
 crown:'M3 6l5 4 4-7 4 7 5-4-2 11H5z M5 20h14 M12 11v2',
 player:'M6 18Q2 6 12 2q10 4 6 16L12 22z M6 18q-2-6 6-10 8 4 6 10M9 14l1 1m5-1-1 1',
 camera:'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 undo:'M8 4L2 10l6 6M3 10h10q8 0 8 9',close:'M5 5l14 14M19 5 5 19',
 star:'M12 1l2 8 7 3-7 2-2 9-2-9-8-2 8-3z',history:'M4 4v6h6M4 10a9 9 0 1 1 2 8M12 7v6l4 2',
 film:'M2 5h14v14H2z M16 10l6-4v12l-6-4z',
 copy:'M8 8h13v13H8z M16 5V3H3v13h2',tick:'M4 12l5 5L21 5',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-11v1'
}
export const ico=(n,s=20)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`
export const emblem=`<svg class="emblem" viewBox="0 0 280 96" fill="none" stroke="currentColor" stroke-width="1">
 <g id="wing"><path d="M120 40 95 29q-15-6-38 2Q32 40 4 42q47 3 67-3 23-7 42 5M117 48Q97 38 76 44T30 49q28 10 50 1t35 3M114 56q-10-7-28 0t-29 3q15 10 37 1t31 9M112 64q-10-2-22 5 13-3 25 4" /><path fill="currentColor" d="m106 37-29-3-23 6 31-4zM30 41l-6-3-7 3 7 2z"/></g>
 <use href="#wing" transform="translate(280 0) scale(-1 1)"/>
 <circle cx="140" cy="46" r="32"/><circle cx="140" cy="46" r="28" stroke-dasharray="1 3"/>
 <path d="M159 60a24 24 0 0 1-28-36 21 21 0 1 0 28 36Z" fill="currentColor"/>
 <path d="m140 3 4 36 15-12-11 16 23 3-23 3 11 16-15-12-4 38-4-38-15 12 11-16-23-3 23-3-11-16 15 12Z" fill="currentColor"/>
 <path d="m140 34 6 12-6 12-6-12Z" fill="#112734"/><path d="M140 1v11M140 82v12"/><circle cx="140" cy="46" r="2" fill="#9ef6ee" stroke="none"/>
</svg>`
export const btn=(doWhat,icon,label,primary=false,extra='')=>`<button data-do="${doWhat}" class="action ${primary?'gold':''}" ${extra}><span>${ico(icon,22)}<b>${label}</b>${ico('arrow',15)}</span></button>`
export const icon=(action,name,label,extra='')=>`<button type="button" class="icon" data-do="${action}" aria-label="${label}" title="${label}" ${extra}>${ico(name)}</button>`
export const text=(a,n,s)=>`<button data-do="${a}" class="text">${ico(n,18)}${s}</button>`
export const rule='<div class="rule"><i></i></div>'
export const how=`<div class="guide">
 <p>${ico('horse',23)}<span><b>Monte um cavalo</b>Escolha o flanco do rei ou da dama. Se a montaria cair, seu bruxo escapa e você continua no comando.</span></p>
 <p>${ico('board',23)}<span><b>Comande as peças</b>Toque na peça e depois na casa marcada. Verde indica movimento, vermelho indica captura. Toque de novo para cancelar.</span></p>
 <p>${ico('crown',23)}<span><b>Dê xeque-mate</b>Deixe o rei rival sob ataque, sem saída legal. Valem roque, captura en passant e promoção.</span></p>
 <p>${ico('camera',23)}<span><b>Explore o salão</b>Arraste para girar e use a roda do mouse para aproximar. Alterne as vistas com C. Use Esc para abrir o menu.</span></p>
</div>`
export const levels=['Aprendiz','Mago','Arquimago']
export const role={k:'Rei',q:'Dama',n:'Cavalo',r:'Torre',b:'Bispo',p:'Peão'}
export const piece={k:'♚',q:'♛',n:'♞',r:'♜',b:'♝',p:'♟'}
export const san=s=>s.replace(/[KQRBN]/g,l=>({K:'R',Q:'D',R:'T',B:'B',N:'C'})[l])
export const el=id=>document.getElementById(id)
export function title(){
 return `<header>${emblem}<h1>Vésper</h1><div class="subtitle"><i></i>Xadrez Bruxo<i></i></div></header>
 <div class="choices">${btn('solo','horse','Contra a máquina',true)}${btn('online','globe','Jogar online')}</div>
 ${text('guide','book','Como jogar')}`
}
export function setup({online,level,horse,join,code,direct,portable}){
 const chips=(items,prefix,val)=>items.map(([k,n])=>`<button data-do="${prefix}-${k}" aria-pressed="${k===val}">${n}</button>`).join('')
 return `<div class="setup">${text('home','back','Voltar')}
 <h2>${online?'Duelo online':'Contra a máquina'}</h2>${rule}
 <label>Escolha sua montaria</label><div class="segments horses">${chips([['b',ico('horse',25)+'Da dama'],['g',ico('horse',25)+'Do rei']],'horse',horse)}</div>
 ${online?`<label>Sala privada</label><div class="segments">${chips([[false,'Criar sala'],[true,'Entrar por código']],'join',join)}</div>${join?`<input type="text" id="code" maxlength="6" value="${code}" placeholder="Código da sala" aria-label="Código da sala" spellcheck="false" autocomplete="off">`:'<p>Jogue de brancas e convide alguém com o código da sala.</p>'}`:`<label>Dificuldade</label><div class="segments">${chips(levels.map((n,i)=>[i+1,n]),'level',level)}</div>`}
 ${btn('start',online?'globe':'star',online?(join?'Entrar na sala':'Criar sala'):'Começar partida',true)}
 ${online?`<div class="transport">${direct?'Internet · conexão direta via PeerJS':'Sala neste servidor'}${portable?'':` <button data-do="transport">Trocar</button>`}</div>`:''}
 </div>`
}
