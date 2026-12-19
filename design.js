'use strict';
const glyphs={
 link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19',
 music:'M9 18V5l12-3v13M9 9l12-3M9 18a3.5 2.7 0 1 1-7 0 3.5 2.7 0 0 1 7 0M21 15a3.5 2.7 0 1 1-7 0 3.5 2.7 0 0 1 7 0',
 folder:'M3 19V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11H3zM3 11h18',
 plus:'M5 12h14M12 5v14', close:'M6 6l12 12M6 18L18 6',
 sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 volume:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 play:'M7 4.5v15L20 12z',pause:'M7 5h3v14H7zM14 5h3v14h-3z',
 prev:'M5 5v14M19 5L8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',
 saved:'M6 20V5q0-2 2-2h8q2 0 2 2v15l-6-4z',
 down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',check:'M4 13l5 5L20 6',
 sync:'M3 12h0M6 8v8m4-13v18m4-15v12m4-9v6m3-3v0',
 more:'M5 12h.2M12 12h.2M19 12h.2',repeat:'M3 11V8a2 2 0 0 1 2-2h15l-3-3M21 13v3a2 2 0 0 1-2 2H4l3 3M17 9l3-3M7 15l-3 3',
 download:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5', info:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 11v5m0-9v.4',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
};
function icon(k,s=20,fill=false){return `<svg width="${s}" height="${s}" aria-hidden="true" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="${k==='more'?3.6:1.75}" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[k]}"/></svg>`}
function logo(){return `<span class="logo"><svg width="35" height="35" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="33" fill="#144e47"/><path d="M22 49v9M35 32v37M49 41v38M63 28v37M77 46v9" stroke="#fff4dd" stroke-width="8" stroke-linecap="round"/><circle cx="49" cy="21" r="6" fill="#ff9168"/></svg>Nawa</span>`}
function palm(x,y,s,flip=1){
 return `<g transform="translate(${x} ${y}) scale(${s*flip} ${s})" fill="currentColor"><path d="M-5 110Q11 54 0 0h3q17 56 5 110z"/>
 <path d="M0 0Q-39-29-64 4l21-5-6 6 19-7-3 4Q-9-2 0 3M0 1Q-32-3-42 38l14-15-2 7 14-17-1 6L0 3M0 3Q17-17 55 15l-17-3 7 6-16-6 2 4Q12 6 0 5M0 3Q25-2 24 43L13 22l1 7L0 3M0 4Q0-29 34-36L21-23l7-1-12 9h6zM0 2Q-4-38-33-41l10 12-6-1zM0 1Q-11 22-4 42l6-17 2 4 2-14z"/></g>`;
}
// Vector landscapes are decorative and contain no song data.
function landscape(theme,small=false){
 const night=theme==='night',base=night?'#34365c':'#f8eaca',gold=night?'#ffe5a0':'#ee7448',mountain=night?'#7771a4':'#e6a05c',ridge=night?'#484f84':'#c97545',sea=night?'#277283':'#51988c',ink=night?'#142942':'#124d47';
 const stars=night?Array.from({length:44},(_,i)=>`<circle cx="${(i*143)%510}" cy="${(i*i*31+13)%109}" r="${i%4===0?1.55:.75}" fill="#feefb5" opacity=".8"/>`).join(''):'';
 const sun=night?'<circle cx="317" cy="63" r="39" fill="#34365c"/>':'';
 const water=Array.from({length:53},(_,i)=>`<rect x="${302+Math.sin(i*28)*(i%11+9)}" y="${139+i*1.14}" width="${7+i%17}" height="1" rx="1" opacity=".6" fill="#ffe2a1"/>`).join('');
 const palms=night?`<path fill="#11253b" d="M380 197Q454 163 510 173v49H340Z"/>${palm(453,95,.83,-1)}${palm(492,125,.53)}`:`${palm(449,61,1.16,-1)}${palm(401,111,.65)}${palm(486,100,.8,-1)}`;
 const boat=night?'<path fill="#ffdda5" d="M252 162l-31 1q26-32 31-63zM256 115l18 42-18 4z"/><path fill="#142942" d="M214 166h67l-10 7h-44z"/>':'';
 return `<svg aria-hidden="true" class="land ${small?'small':''}" viewBox="${small?'144 0 300 210':'0 0 510 210'}" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="510" height="210" fill="${base}"/>${stars}
 <circle cx="305" cy="82" r="50" fill="${gold}"/>${sun}
 <path d="M0 76Q84 47 164 93T340 99Q450 31 520 80V162H0" fill="${mountain}"/>
 <path d="M0 115Q116 76 274 137Q380 107 423 94L508 120V167H0" fill="${ridge}"/>
 <g fill="${night?'#282d52':'#99502e'}"><path d="M326 139v-16h10v-8h8v8h8v-19q7-13 14 0v14h9V93l3-9 3 9v18h12v-8h9v12h17v24z"/>
 <path d="M80 140v-33h19V94h9v13h22V88h4V75l3-10 3 10v13h4v28h9v-17q11-20 22 0v5h11v13h20v-6h10v13h22v18z"/></g>
 <path d="M0 137h510v77H0z" fill="${sea}"/>${water}${boat}
 <g fill="none" stroke="#fbe8b6" opacity=".64" stroke-linecap="round"><path d="M56 157h90m-5-5h32m8 10h23m-95 16h72m-15 4h35m163-37h55m-70 11h32m-31 15h59m-147 18h29m-65-5h20"/></g>
 <g fill="none" stroke="${night?'#fcedb7':ink}" stroke-width="2.6" stroke-linecap="round"><path d="M190 47q7-1 12 6 3-10 11-11m-40 24q5-1 9 4 1-6 8-8m33-32q6 0 10 5 4-8 9-9"/></g>
 <g style="color:${ink}">${palms}<path d="M0 139Q115 139 180 189T323 210Q432 167 510 164v53H0z" fill="currentColor"/>${palm(120,100,.8)}</g>
 </svg>`;
}
const sounds=[
 ['ع','ʿ','ʿ','Слегка сузьте горло и включите голос. Начните с гласного «а». Не заменяйте этот звук обычным «а».','Narrow the throat gently with the voice on. Start from “ah.”','عَيْن'],
 ['ح','ḥ','х̣','Мягкий выдох в глубине горла. Не поднимайте спинку языка, как для русского «х».','A voiceless breath deep in the throat, with less friction than خ.','حُبّ'],
 ['خ','kh','х','Похоже на «х» в «хорошо» или на немецкое ch в Bach.','Like the ch in German Bach.','خَيْر'],
 ['غ','gh','г̣','Напоминает французское r или немецкое горловое r. Добавьте голос к خ.','A voiced counterpart to خ, similar to a French r.','غِيَاب'],
 ['ص','ṣ','с̣','Скажите твёрдое «с», слегка оттянув заднюю часть языка назад. Соседняя гласная звучит глубже.','An emphatic s. Draw the back of the tongue slightly back.','صَوْت'],
 ['ض','ḍ','д̣','Как «д», но с оттянутой назад задней частью языка.','A deeper, emphatic d.','ضِحْك'],
 ['ط','ṭ','т̣','Твёрдое «т» с оттянутым назад корнем языка.','An emphatic t, with the back of the tongue retracted.','طُول'],
 ['ظ','ẓ','з̣','В литературной речи как th в this, но с более глубоким звучанием. В диалектах звук меняется.','In formal speech, an emphatic th as in this. Dialects vary.','ظَرِيف'],
 ['ث','th','с̱','Кончик языка между зубами, без голоса. Английское th в think.','The voiceless th in think.','ثَلَاثَة'],
 ['ذ','dh','з̱','Кончик языка между зубами, с голосом. Английское th в this.','The voiced th in this.','ذَكِيّ'],
 ['ق','q / ʾ','к̣ / ʼ','В литературной речи это глубокое «к». В разговорной речи Каира часто слышна короткая смычка, как пауза между гласными в «не-а».','A deep k in formal speech. Often a glottal stop in Cairo, like the break in uh-oh.','قَلْب'],
 ['ج','j / g','дж / г','В литературном варианте обычно «дж». В Каире часто звучит как «г» в «голос».','Usually j as in jam in formal speech, often g as in go in Cairo.','جَمِيل'],
 ['ه','h','х (выдох)','Лёгкий выдох, как английское h в hello. В кириллице обычное х передаёт также خ. Сверяйтесь с арабской буквой.','A light h as in hello. Cyrillic х can also stand for خ, so check the Arabic.','هَوَى'],
 ['ء','ʾ','ʼ','Мгновенно прервите голос, как между звуками в «не-а». В начале слова знак иногда опущен.','A brief stop in the throat as in uh-oh. Sometimes omitted initially.','مَاء']
];
