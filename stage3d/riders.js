// The crank is the master joint: each ankle lives on its pedal. Two-bone legs solve to it.
window.Cyclists=(()=>{
  const tau=2*Math.PI;
  const profiles={
    lin:{hip:[246,225],crank:[286,324],rear:[176,327],front:[416,327],wheel:64,
      grip:[343,179],saddle:[232,231],thigh:73,shin:75,frame:'#55b2df',cloth:'#493d3b',shade:'#302d32'},
    wu:{hip:[223,197],crank:[270,323],rear:[172,326],front:[422,326],wheel:68,
      grip:[345,183],saddle:[218,212],thigh:89,shin:88,frame:'#e7b538',cloth:'#493c37',shade:'#2a2930'}
  };
  function line(c,a,b,color,width){c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke()}
  function circle(c,p,r,fill){c.fillStyle=fill;c.beginPath();c.arc(...p,r,0,tau);c.fill()}
  function tubular(c,a,b,color,w){line(c,a,b,'#30454e',w+3);line(c,a,b,color,w);line(c,[a[0],a[1]-2],[b[0],b[1]-2],'#e6dfc78c',1.5)}
  function wheel(c,hub,r,angle){
    c.strokeStyle='#3c3b40';c.lineWidth=8;c.beginPath();c.arc(...hub,r,0,tau);c.stroke();
    c.strokeStyle='#c5cbc1';c.lineWidth=2;c.beginPath();c.arc(...hub,r-4,0,tau);c.stroke();
    for(let j=0;j<14;j++){const a=angle+j*tau/14;
      line(c,hub,[hub[0]+Math.cos(a)*(r-5),hub[1]+Math.sin(a)*(r-5)],j===0?'#ffe0a9':'#a9b0ad',j===0?3:1.3)}
    circle(c,hub,3,'#efe1be');
  }
  function leg(c,p,hip,theta,far,shoe){
    const ped=[p.crank[0]+Math.cos(theta)*30,p.crank[1]+Math.sin(theta)*30];
    const ankle=[ped[0]-5,ped[1]-11],dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],d=Math.max(1,Math.hypot(dx,dy));
    const u=Math.min(p.thigh,(p.thigh*p.thigh-p.shin*p.shin+d*d)/(2*d));
    const h=Math.sqrt(Math.max(0,p.thigh*p.thigh-u*u));
    const knee=[hip[0]+(u*dx+h*dy)/d,hip[1]+(u*dy-h*dx)/d];
    const col=far?p.shade:p.cloth;
    line(c,p.crank,ped,far?'#666059':'#b2aa97',5);
    c.lineJoin='round';c.lineCap='round';c.beginPath();c.moveTo(...hip);c.quadraticCurveTo((hip[0]+knee[0])/2+4,(hip[1]+knee[1])/2-4,...knee);c.strokeStyle=col;c.lineWidth=far?29:34;c.stroke();
    line(c,knee,ankle,col,far?23:26);line(c,[knee[0]+7,knee[1]-5],[ankle[0]+6,ankle[1]-7],far?'#4b4648':'#716156',2);
    c.save();c.translate(...ped);c.rotate(Math.sin(theta)*.14);
    if(shoe.naturalWidth)c.drawImage(shoe,-26,-20,57,26);c.restore();
    line(c,[ped[0]-13,ped[1]+5],[ped[0]+12,ped[1]+5],'#514e50',4);
  }
  function draw(c,name,x,y,scale,distance,phase,bodyTime,art,lean=0){
    const p=profiles[name],torso=art[name+'-torso'],shoe=art[name+'-shoe'];
    const angle=distance/(p.wheel*scale);
    const tilt=.012*Math.sin(phase*2)+.004*Math.sin(bodyTime*1.6)+lean,cs=Math.cos(tilt),sn=Math.sin(tilt);
    const px=p.hip[0]-p.grip[0],py=p.hip[1]-p.grip[1];
    const hip=[p.grip[0]+px*cs-py*sn,p.grip[1]+px*sn+py*cs];
    c.save();c.translate(x,y);c.scale(scale,scale);c.translate(-286,-(p.rear[1]+p.wheel));
    for(const hub of [p.rear,p.front]){c.fillStyle='#312f3c55';c.beginPath();c.ellipse(hub[0],hub[1]+p.wheel+2,24,3,0,0,tau);c.fill()}
    wheel(c,p.rear,p.wheel,angle);wheel(c,p.front,p.wheel,angle);
    leg(c,p,[hip[0]+3,hip[1]-3],phase+Math.PI,true,shoe);
    const fork=[p.front[0]-42,224],seat=[p.saddle[0]+8,p.saddle[1]+14];
    for(const [a,b] of [[p.rear,seat],[p.rear,p.crank],[seat,p.crank],[fork,p.crank],[fork,p.front],[fork,p.grip]])tubular(c,a,b,p.frame,5);
    if(name==='wu')tubular(c,seat,fork,p.frame,6);
    else{c.strokeStyle=p.frame;c.lineWidth=6;c.beginPath();c.moveTo(...seat);c.quadraticCurveTo(p.crank[0]+4,362,...fork);c.stroke()}
    line(c,[p.saddle[0]-19,p.saddle[1]],[p.saddle[0]+17,p.saddle[1]],'#393134',9);
    line(c,[p.grip[0]-12,p.grip[1]],p.grip,'#332f31',7);
    circle(c,p.crank,9,'#9c9b90');leg(c,p,hip,phase,false,shoe);
    if(torso.naturalWidth){c.save();c.translate(...p.grip);c.rotate(tilt);c.translate(-p.grip[0],-p.grip[1]);c.drawImage(torso,130,0,265,240);
      const neck=name==='lin'?[268,123]:[289,98],head=art[name+'-head'];
      if(head?.naturalWidth){c.translate(...neck);c.rotate(.021*Math.sin(bodyTime*1.7+(name==='wu'?1.8:0))+.011*Math.sin(phase));c.translate(-neck[0],-neck[1]);c.drawImage(head,130,0,265,240)}
      c.restore()}
    if(name==='lin'){
      c.fillStyle='#826c59';c.beginPath();c.moveTo(359,210);c.lineTo(452,210);c.lineTo(443,251);c.lineTo(373,251);c.closePath();c.fill();
      for(let k=0;k<9;k++)line(c,[363+k*10,212],[375+k*8,248],'#c7a082',1.7);
      for(let k=0;k<5;k++)line(c,[364+k*2,214+k*8],[449-k,214+k*8],'#5d534e',1.5);
      line(c,[359,210],[452,210],'#d3b395',3);
    }
    c.restore();
  }
  // Back three-quarter view: the two orthogonal components of a turning wheel are
  // projected onto the inclined road. Hips, knees, ankles and crank share that plane.
  function basket(art) {
    const skin=art['look-lin-back'];
    if(!skin?.naturalWidth)return [26,-61.8];
    const width=69*skin.naturalWidth/skin.naturalHeight;
    return [-12*.54+width*(.957-.35)+.3, 12*.27-54-69*.98+69*.776+4];
  }
  function rear(c,name,x,y,k,phase,travel,art,withCat=false){
    const female=name==='lin',ref=profiles[name],skin=art['look-'+name+'-back'];
    if(!skin?.naturalWidth)return;
    c.save();c.translate(x,y);c.scale(k,k);
    const q=(f,l,z)=>[f*.54+l*.84,-f*.27+l*.10-z];
    function spokeWheel(f){
      const angle=travel/22,hub=q(f,0,22),rim=[];
      for(let j=0;j<=42;j++){const a=j*tau/42;rim.push(q(f+22*Math.cos(a),0,22+22*Math.sin(a)))}
      c.beginPath();rim.forEach(([xx,yy],j)=>j?c.lineTo(xx,yy):c.moveTo(xx,yy));c.closePath();c.lineWidth=2.7;c.strokeStyle='#49454b';c.stroke();
      for(let j=0;j<12;j++){const a=angle+j*tau/12;line(c,hub,q(f+21*Math.cos(a),0,22+21*Math.sin(a)),j===0?'#f4d8a5':'#aaa49c',.7)}
    }
    function pedalLeg(side,angle){
      const footF=3+8*Math.cos(angle),footZ=22-8*Math.sin(angle)+2,lat=side*8;
      const dx=footF+12,dy=54-footZ,dist=Math.hypot(dx,dy),half=dist*.5,elbow=Math.sqrt(Math.max(0,22*22-half*half));
      const knee=q(-12+(half*dx+elbow*dy)/dist,lat,54-(half*dy-elbow*dx)/dist);
      const hip=q(-12,lat,54),foot=q(footF,lat,footZ),color=side<0?ref.shade:ref.cloth;
      line(c,hip,knee,color,9);line(c,knee,foot,color,7.7);line(c,q(3,lat,21),q(footF,lat,footZ-1),'#a6a098',1.6);
      line(c,[foot[0]-2.3,foot[1]+.5],[foot[0]+4,foot[1]+1],female?'#d9ad9f':'#a7b954',4.3);
    }
    const hip=q(-12,0,54),back=q(-32,0,22),front=q(38,0,22),head=q(30,0,48),bb=q(3,0,22);
    c.fillStyle='#48424c37';c.beginPath();c.ellipse(-5,2,25,3,-.33,0,tau);c.fill();
    spokeWheel(38);spokeWheel(-32);
    // The blue and yellow mudguards distinguish the two shared bikes from behind.
    for(const position of [38,-32]){
      const arc=[];for(let j=0;j<=10;j++){const a=.20+Math.PI*.81*j/10;arc.push(q(position+22*Math.cos(a),0,22+22*Math.sin(a)))}
      c.strokeStyle=ref.frame;c.lineWidth=2.1;c.beginPath();c.moveTo(...arc[0]);for(const pt of arc.slice(1))c.lineTo(...pt);c.stroke();
    }
    pedalLeg(-1,phase+Math.PI);
    for(const [a,b] of [[front,head],[head,bb],[bb,back],[hip,back],[hip,bb],[head,hip]])line(c,a,b,ref.frame,2.1);
    pedalLeg(1,phase);
    const h=69,w=h*skin.naturalWidth/skin.naturalHeight,tx=hip[0]-w*(female ? .35 : .32),ty=hip[1]-h*.98;
    const wrist=[tx+w*.957,ty+h*.776],grips=[tx+w*.70,ty+h*.805];
    line(c,head,wrist,'#818486',2);line(c,wrist,grips,'#949393',1.6);
    if(female){
      const [bx,by]=basket(art), custom=typeof withCat==='object'&&withCat;
      const wide=custom?1.42:1;
      c.fillStyle='#836149';c.beginPath();c.moveTo(bx-8*wide,by);c.lineTo(bx+9*wide,by-2);c.lineTo(bx+7*wide,by+8);c.lineTo(bx-5*wide,by+9);c.closePath();c.fill();
      if(custom && art.cushion)c.drawImage(art.cushion,bx-11,by-3,23,7);
      if(custom?custom.aboard:withCat)CatArt.draw(c,'adult',15,bx,by+2,custom?19:14,1);
      line(c,[bx-8*wide,by+2],[bx+9*wide,by],'#d6b084',2);
      for(let j=-2;j<=2;j++)line(c,[bx+j*3.8,by+3],[bx+j*3.1+.3,by+7],'#ba956f',.65);
    }
    c.translate(...wrist);c.rotate(.013*Math.sin(phase*2));c.translate(-wrist[0],-wrist[1]);
    c.drawImage(skin,tx,ty,w,h);c.restore();
  }
  return {draw,rear,basket};
})();
