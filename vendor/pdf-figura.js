/* PDF de uma figura, sem rede e sem biblioteca: uma página A4 deitada com
   título, subtítulo, a imagem (JPEG) e as notas de rodapé. Helvetica com
   WinAnsi, que cobre o português; o que não couber vira o equivalente ASCII. */
(function(root){
'use strict';
var WIN={0x2014:0x97,0x2013:0x96,0x2026:0x85,0x201C:0x93,0x201D:0x94,0x2018:0x91,0x2019:0x92,0x2022:0x95,0x20AC:0x80};
var TROCA={0x2260:'!=',0x2264:'<=',0x2265:'>=',0x226E:'!<',0x226F:'!>',0x2270:'!<=',0x2271:'!>=',0x2249:'!~',0x2212:'-',0x2248:'~',0x03C1:'rho',0x2192:'->',0x2191:'^',0x2193:'v',0x2715:'x',0x2713:'v'};
function winAnsi(s){
  var out=[];
  Array.from(String(s==null?'':s).normalize('NFC')).forEach(function(ch){
    var c=ch.codePointAt(0);
    if(c===10||c===13||c===9){out.push(32);return;}
    if(c<32)return;
    if(c<128||(c>=160&&c<256)){out.push(c);return;}
    if(WIN[c]){out.push(WIN[c]);return;}
    var t=TROCA[c];
    if(t==null){var nfd=ch.normalize('NFD');var base=nfd.indexOf('\u0338')>=0?'?':nfd.replace(/[̀-ͯ]/g,'');t=/^[\x20-\x7e]+$/.test(base)?base:'?';}
    for(var i=0;i<t.length;i++)out.push(t.charCodeAt(i));
  });
  return out;
}
/* Texto de string PDF: ( ) e \ escapados, bytes > 127 em octal. */
function strPdf(s){
  return '('+winAnsi(s).map(function(b){
    if(b===40||b===41||b===92)return '\\'+String.fromCharCode(b);
    if(b>126)return '\\'+('00'+b.toString(8)).slice(-3);
    return String.fromCharCode(b);
  }).join('')+')';
}
/* Quebra por largura aproximada da Helvetica (0,52 em por caractere). */
function quebrar(t,tam,largura){
  var max=Math.max(10,Math.floor(largura/(tam*0.52))),linhas=[],atual='';
  String(t||'').split(/\s+/).forEach(function(p){
    if(!p)return;
    while(p.length>max){ if(atual){linhas.push(atual);atual='';} linhas.push(p.slice(0,max)); p=p.slice(max); }
    if(atual&&(atual+' '+p).length>max){linhas.push(atual);atual=p;}
    else atual=atual?atual+' '+p:p;
  });
  if(atual)linhas.push(atual);
  return linhas;
}
function num(v){return (Math.round(v*100)/100).toString();}
/* o = {jpeg:Uint8Array, largura, altura, titulo, subtitulo, rodape:[texto]} */
function build(o){
  var W=842,H=595,M=40,y=H-M,ops=[];
  function texto(t,tam,negrito,cinza){
    quebrar(t,tam,W-2*M).forEach(function(l){
      y-=tam*1.25;
      ops.push('BT /'+(negrito?'F2':'F1')+' '+tam+' Tf '+(cinza?'0.35 0.38 0.42 rg':'0.12 0.16 0.23 rg')+' '+M+' '+num(y)+' Td '+strPdf(l)+' Tj ET');
    });
  }
  if(o.titulo)texto(o.titulo,18,true);
  if(o.subtitulo){y-=2;texto(o.subtitulo,11,false,true);}
  var rod=(o.rodape||[]).filter(Boolean), alturaRod=0;
  rod.forEach(function(t){alturaRod+=quebrar(t,9,W-2*M).length*9*1.25+3;});
  var topo=y-12, base=M+alturaRod+8, dispA=Math.max(60,topo-base), dispL=W-2*M;
  var iw=dispL, ih=iw*o.altura/o.largura;
  if(ih>dispA){ih=dispA;iw=ih*o.largura/o.altura;}
  var ix=M+(dispL-iw)/2, iy=topo-ih;
  ops.push('q '+num(iw)+' 0 0 '+num(ih)+' '+num(ix)+' '+num(iy)+' cm /Im1 Do Q');
  y=iy-6;
  rod.forEach(function(t){texto(t,9,false,true);y-=3;});
  var conteudo=ops.join('\n');

  var enc=function(s){var u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;return u;};
  var objs=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << /Im1 6 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    {dic:'<< /Type /XObject /Subtype /Image /Width '+o.largura+' /Height '+o.altura+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+o.jpeg.length+' >>',dados:o.jpeg},
    {dic:'<< /Length '+conteudo.length+' >>',dados:enc(conteudo)}
  ];
  var partes=[enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')],pos=partes[0].length,offs=[];
  objs.forEach(function(ob,i){
    offs.push(pos);
    var p=typeof ob==='string'?[enc((i+1)+' 0 obj\n'+ob+'\nendobj\n')]
      :[enc((i+1)+' 0 obj\n'+ob.dic+'\nstream\n'),ob.dados,enc('\nendstream\nendobj\n')];
    p.forEach(function(x){partes.push(x);pos+=x.length;});
  });
  var xref='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+
    offs.map(function(o){return ('0000000000'+o).slice(-10)+' 00000 n \n';}).join('')+
    'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n';
  partes.push(enc(xref));
  var total=partes.reduce(function(a,b){return a+b.length;},0),out=new Uint8Array(total),k=0;
  partes.forEach(function(p){out.set(p,k);k+=p.length;});
  return out;
}
var api={build:build,winAnsi:winAnsi,quebrar:quebrar};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PdfFigura=api;
})(typeof window!=='undefined'?window:this);
