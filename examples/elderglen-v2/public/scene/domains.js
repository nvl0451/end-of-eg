// Elderglen: four playable locations. Coordinates in metres, Y up. Cast occupies the open apron.
(function (root) {
  'use strict';
  const ENV = [
    0x06060e,0x10111f,0x1c2033,0x2a3649,0x40576b,0x658692,0xa0c9bf,0xeaffd6,
    0x180f18,0x301c21,0x492924,0x68402c,0x985e34,0xbc8040,0xe3ab59,
    0x855228,0xd18c37,0xffdb79,0x340b1a,0x66162a,0xa82835,0xdb4941,
    0x521536,0x853154,0xc35766,0xe47529,0xffa43a,0xffcf65,0xfff3b2,
    0x092022,0x12443a,0x247756,0x79cb73,0xd5c29a
  ];
  const sides = [-1,1], {sin,cos,abs,hypot,floor,PI} = Math;
  const mat = (...r) => ({r}), glow = (...r) => ({r,em:true});
  const black=mat(0,1,1,2), bark=mat(0,8,9,10,11,12), gold=mat(9,11,15,16,17),
    brass=glow(12,13,16), leaf=mat(0,29,30,31,32), iron=mat(0,1,2,3,4,5), wine=mat(0,18,19,20),
    mint=glow(31,32,7), flame=glow(25,27,28);
  function place(id,spaceId,kernelLoc,name,seed,dist,height,spots,points){
    return {id,spaceId,kernelLoc,name,seed,interior:id!=='forest',radius:36,spots,playerSpot:[0,4],
      cam:{target:[0,height,-1],yaw:0,pitch:id==='castle_in'?-.065:id==='hut_in'?.064:id==='stables'?.084:id==='forest'?.068:.135,dist,fov:.89},sun:[-.6,.78,.28],sunK:.24,amb:.15,sky:.06,aoK:.45,
      hotspots:points.map(([id,label,x,y,z])=>({id,label,x,y,z}))};
  }
  const META={
    hut_in:place('hut_in','hut_in','herbalist_shack',"Elyra’s Stillroom",41,11.4,3.54,
      [[-.48,.06,18],[1.84,.5,-28],[-2.72,1.68,40],[.47,2,-30],[2.64,1.72,-45]],
      [['hearth','The green still',3.65,1.23,-.83],['shelves','Nightshade press',-3.85,1.76,-1.13],['table','Herbarium',-2.28,1,-.45],['ward','Rowan lattice',1.64,7.88,-4.76],['pilings','Under the floor',2.3,.28,3.7],['go_square','Door to the mere',1.32,1,-3.9]]),
    castle_in:place('castle_in','castle_in','lord_castle','Hall of the Shed Skin',53,14,3.55,
      [[-1.95,-5,15],[2.1,-3,-30],[-3.4,-1,25],[4.4,1,-35],[-4.8,1,35],[-2.65,2,35],[1.2,2,0],[3,3,-30]],
      [['throne','The coiled throne',0,5,-16],['banner_w','Harmon standard',-6,5,-12],['table','Treaty table',-5.36,1,-2],['solar','Lady’s solar',9,4,-11],['go_square','Keep gate',0,1,5]]),
    stables:place('stables','stables_in','stables','The Night Yard',21,11.1,2.56,
      [[-1,0,20],[1,1,-10],[-2.4,2,40],[2.38,2,-40],[0,3,0],[.12,-2.31,-12]],
      [['horse','The black mare',-3.49,2.42,.6],['middle_stall','Yard door',.54,2.16,-7.16],['trough','Water trough',3.56,.93,.26],['coach','Black coach',4.7,2.64,-3.44],['ledger','Stable ledger',4.4,1.32,-2],['go_square','Yard gate',0,1,4]]),
    forest:place('forest','forest','forest','The Drowned Parish',33,11,2.46,
      [[-1,1,-20],[-2,1,40],[3,2,-32],[-3,2,45],[0,3,0],[1.46,-1.23,-21]],
      [['reflection','Under the mere',4.92,0,-10],['procession','Funeral road',-2.5,2,-4],['witness','Votive hollow',-4.58,2.19,-2.16],['vane','Weathercock',1.67,.31,-3.14],['mere','Black mere',3.3,1,-5.68],['rune_stone','Parish stone',-3.12,1,-.92],['bell','Cracked vespers bell',2.12,3.49,-5.73],['go_square','Village path',0,1,4]])
  };

  function tools(h){
    const {KIT,atlas,box,tube,ball,L,hs}=h;
    let serial=0;
    const wood=KIT.pixel.planks({r:[0,8,9,10,11,12,13],width:10,along:'z',seed:42});
    const stone=KIT.pixel.masonry({r:[0,1,2,3,4,5],joint:1,stone:[18,8],vary:.48,seed:13});
    function face(p,u,v,w,height,paint,id='detail'){
      atlas?.face(p,u,v,w,height,paint,{id:id+'-'+serial++});
    }
    const pane=(x,y,z,w,d,n,m,fn,id)=>face([x-w/2,y,z],[w,0,0],[0,d,0],n,m,fn,id);
    function haze(at,radius,density,color){h.fog.push(KIT.atmosphere.sphere({at,radius,density,color}));}
    function limb(points,r,end,m=bark){
      for(let i=1;i<points.length;i++){
        const d=(end-r)/(points.length-1);
        tube(points[i-1],points[i],r+d*(i-1),r+d*i,m,Math.max(.052,Math.min(.33,r*.9)));
      }
    }
    function candle(x,y,z,d=.3){
      tube([x,y,z],[x,y+d,z],.05,.044,mat(11,14,33,28),.063);
      tube([x,y+d,z],[x+.02,y+d+.15,z],.047,.008,flame,.05);
      ball(x,y+d+.04,z,.028,.06,.03,glow(28),.045);
    }
    function arch(x,y,z,w,r,m){
      for(const s of sides)limb([[x+s*w,0,z],[x+s*w,y*.55,z],[x+s*w*.9,y*.75,z],[x+s*w*.6,y*.9,z],[x,y,z]],r,r*.68,m);
    }
    function floorboards(w,d,m){
      box(0,-.26,0,w,.25,d,m,.39,'floor');
      for(const s of sides)box(s*w/2,0,0,.35,9,d,m,.56,'wall');
      box(0,8.85,0,w,.3,d,black,.7);
    }
    function carpet(x,z,w,d,green){
      face([x-w/2,.095,z+d/2],[w,0,0],[0,0,-d],112,256,(i,j)=>{
        const k=Math.min(i,111-i,j,255-j),a=abs(i-56),b=abs(j%48-24),n=hs(i,j,5);
        if(k<2||k===9||k===13||abs(a+b-23)<1.2||k<10&&((i+j)%6===1))return n<.45?0x94582f:0xc08545;
        return (green?[0x092524,0x123734,0x1b4941]:[0x340d20,0x531328,0x6d1b2a])[floor(n*1.6+.6*sin(i*.22)**2)];
      });
    }
    function table(x,z,w,d){
      box(x,.87,z,w,.16,d,wood,.14);
      for(const s of sides)for(const t of sides)box(x+s*(w/2-.16),0,z+t*(d/2-.14),.17,.92,.17,bark,.16);
      box(x,.73,z,w-.18,.14,d-.12,bark,.16);
    }
    h.intervention=(...args)=>intervention(h,...args); Object.assign(h,{wood,stone,face,pane,haze,limb,candle,arch,floorboards,carpet,table});
  }
  const BUILD={
    hut_in(h){
      const {atlas,hs,face,pane,haze,L,box,tube,limb,stone}=h;
      const pale=[0x05080d,0x0b141c,0x18272e,0x315059,0x658383,0xb7cab0,0xfff2c4];
      const yew=[0x04070a,0x0d0e13,0x21191c,0x392824,0x63442b,0xa5733f,0xf5c580];
      const fern=[0x030907,0x071410,0x0e271f,0x1c4931,0x467742,0x95ab62,0xe2e4a0];
      const mire=[0x02070a,0x041416,0x0d2928,0x105047,0x1e986d,0x69edac,0xe2ffce];
      const dusk=[0x06060e,0x100e1e,0x231b34,0x433359,0x845789,0xd193bc,0xffddd8];
      const ember=[0x07080b,0x1e0f12,0x41201b,0x803c21,0xc17b35,0xf4bc63,0xffedd2];
      const {max,min,sqrt,exp,round}=Math;
      const blend=(a,b,f)=>{
        const t=max(0,min(1,f)),q=1-t;
        return (round((a>>16)*q+(b>>16)*t)<<16)|(round(((a>>8)&255)*q+((b>>8)&255)*t)<<8)|round((a&255)*q+(b&255)*t);
      };
      function ink(r,k){
        const t=max(0,min(k,5.999)),i=floor(t);
        return blend(r[i],r[i+1],t-i);
      }
      const fall=(x,y)=>exp(-x*x-y*y);
      // A tiny dry-brush rasteriser. All strokes are in local botanical coordinates.
      function etching(w,d){
        const pixels=new Uint32Array(w*d);
        function dab(x,y,r,c){
          const a=max(0,Math.ceil(y-r)),b=min(d-1,floor(y+r));
          for(let j=a;j<=b;j++){
            const l=sqrt(max(0,r*r-(j-y)**2));
            pixels.fill(c,j*w+max(0,min(w,Math.ceil(x-l))),j*w+max(0,min(w,floor(x+l)+1)));
          }
        }
        function line(x,y,X,Y,r,c,end=r){
          const n=max(1,Math.ceil(hypot(X-x,Y-y)*1.4));
          for(let i=0;i<=n;i++){
            const t=i/n;dab(x+(X-x)*t,y+(Y-y)*t,r+(end-r)*t,c);
          }
        }
        return {dab,line,get:(i,j)=>pixels[i+j*w]||null};
      }
      // The large leaves are folded around a raised midrib. Vary their profile and
      // tilt in space, keeping the lowest rank beneath the arching tips above.
      const foliage=[0x03070b,0x061112,0x0c211f,0x193732,0x375644,0x73865c,0xa7ae79];
      const blades=[];
      for(let k=0;k<8;k++){
        blades.push(atlas.reserve(32,84,(u,v)=>{
          const a=(u-15.5)/16,t=v/83,r=abs(a);
          const fold=.43*a+.2*cos(r*4.5+t*5+k);
          const vein=.16*cos((t-.085*r)*39+k+sin(t*12));
          const edge=.38*max(0,(r-.83)*6);
          const value=1.04+.23*(k%5)+1.15*sin(t*2.15)+fold+vein+edge;
          return ink(foliage,value+.55*max(0,1-7*r));
        }));
      }
      function rosette(x,y,z,height,seed,hang=false){
        for(let i=0;i<10;i++){
          const a=i*2.4+seed,axis=hs(seed,i),lift=height*(.45+.53*axis);
          const spread=height*(.76-.43*axis),sag=lift*(.41+.47*hs(i,seed,4));
          const points=[],uvs=[],triangles=[];
          for(let j=0;j<=10;j++){
            const t=j/10,phi=a+.42*sin(PI*t)*sin(seed+i);
            const radius=spread*t**1.35;
            const width=height*(.082+.044*hs(seed,i,3))*(.023+sin(PI*t)**.76)*(.65+.57*t);
            const hgt=lift*t-sag*t**3+.24*lift*sin(PI*t);
            for(const sign of [-1,0,1]){
              const q=width*sign,n=points.length/3;
              const fold=width*(.32*abs(sign)+.48*sign*sin(t*4+i));
              points.push(x+radius*cos(phi)-q*sin(phi),y+(hang?-1:1)*hgt-fold,z+radius*sin(phi)+q*cos(phi));
              uvs.push((sign+1)/2,t);
              if(j&&sign!==-1)triangles.push(n-4,n-3,n,n-4,n,n-1);
            }
          }
          atlas.meshRegion({points,uvs,triangles},blades[(seed+i)%8],{id:'frond-'+serial++});
        }
      }
      // Reserve the brightest pigment for the throats of a few foxgloves.
      function specimen(kind,seed){
        const {dab,line,get}=etching(160,224);
        const hue=[0x090911,0x171421,0x392239,0x5b304d,0x885173,0xba8497,0xf2c9b0];
        let n=0;
        const rand=()=>hs(n++,seed,32);
        function leaf(x,y,dx,dy,w,l){
          const m=hypot(dx,dy),nx=-dy/m,ny=dx/m;
          for(let j=0;j<=m*1.6;j++){
            const t=j/(m*1.6),f=sin(PI*t),r=w*f**.72;
            const a=x+t*dx+nx*f*w*.6,b=y+t*dy+ny*f*w*.6;
            for(const s of sides)line(a,b,a+nx*s*r,b+ny*s*r,.81,ink(foliage,l+s*.32+.53*t));
          }
        }
        for(let i=0;i<6;i++)leaf(80,224,(i%2?1:-1)*(29+rand()*42),-26-rand()*64,10+rand()*7,1.9+rand());
        for(let j=0;j<2;j++){
          const lean=(j?-1:1)*(18+rand()*25),hgt=187+rand()*20-44*j;
          const at=t=>[80+lean*t+sin(t*6+seed)*9*t,224-hgt*t];
          for(let k=1;k<=36;k++){
            const t=k/36,[x,y]=at(t),[a,b]=at(t-1/36);
            line(a,b,x,y,2.4-t,ink(foliage,2.3+t*1.3));
            if(k<8||k%3)continue;
            const s=k%2?1:-1;
            if(k<19){
              leaf(x,y,s*(21+rand()*22),-10-rand()*22,8,2.5);
              continue;
            }
            const f=1.83-t*1.24,X=x+s*(9+14*f),Y=y-5;
            line(x,y,X,Y,1.51,0x31442e);
            if(kind===2){
              leaf(x,y,s*29,-20,7.3,2.9);
              for(let q=0;q<5;q++){
                const u=X+rand()*13-7,v=Y+rand()*14;
                dab(u,v,4.7,0x260e19);dab(u-1,v-1,3.8,0x78211d);dab(u-2,v-2,1.71,0xb85d32);
              }
            }else if(kind===3){
              for(let q=0;q<5;q++){
                const p=q*1.257+seed;
                line(X,Y,X+cos(p)*15*f,Y+sin(p)*13*f,6*f,ink(hue,4.25+.84*sin(p)),1.44);
              }
              dab(X,Y,4.6*f,0x652a25);dab(X-1,Y+1,2.84*f,0xc38946);
            }else{
              const u=X+s*5*f,v=Y+15*f;
              line(X,Y,u,v,3.2*f,ink(hue,3.26+j*.53),8.2*f);
              line(X-s*2*f,Y+2,u-s*3*f,v,1.7*f,ink(hue,4.18),3.7*f);
              line(u-4*f,v,u+4*f,v+1,5.6*f,ink(hue,5.31));
              line(u-4*f,v+1,u+4*f,v+2,3.7*f,ink(hue,2.04));
            }
          }
        }
        return get;
      }
      let serial=0;
      const stock=[];
      for(let kind=1;kind<=3;kind++)for(let k=0;k<3;k++){
        const art=specimen(kind,k*17+kind);
        stock.push(atlas.reserve(80,112,(i,j)=>{
          let a=0,b=0,c=0,n=0;
          for(let y=0;y<2;y++)for(let x=0;x<2;x++){
            const col=art(i*2+x,j*2+y);
            if(col){a+=col>>16;b+=(col>>8)&255;c+=col&255;n++}
          }
          if(n<2)return null;
          const shade=(.74+.26*(1-j/112))*(.36+.16*n);
          return round(a*shade/n)<<16|round(b*shade/n)<<8|round(c*shade/n);
        }));
      }
      function plant(x,y,z,height,kind,k,hang=false){
        if(!kind)return rosette(x,y,z,height,k,hang);
        const w=height*.64,tilt=height*(hs(k,3)-.5)*.24;
        atlas.faceRegion([x-w/2-tilt,y,z-.063],[w,0,.126],[tilt,hang?-height:height,0],
          stock[(kind-1)*3+k%3],{id:'herb-'+serial++});
      }

      const grain=(u,v)=>.29*sin(u*1.25+.86*cos(v*.087+u*.16))+.22*cos(u*2.7+.51*sin(v*.3))+.27*hs(floor(u),floor(v/19));
      // Cross-section looking back at the front of the house. The three front bays are
      // turned toward the right. One exterior unit is .54 here, including the dormer.
      const unit=.54,turn=.34,ca=cos(turn),sa=sin(turn);
      const front=(x,y,r)=>[x*ca+r*sa,y,x*sa-r*ca];
      function panel(x,y,r,w,d,n,m,fn,id){
        face(front(x-w/2,y,r),[w*ca,0,w*sa],[0,d,0],n,m,fn,id);
      }
      const plankEnd=n=>2.61+.28*hs(n,52)+.38*max(0,27-n);
      // Mortised planks blackened by water, bathed in three distinct pools of light.
      function paving(u,v){
        const x=u/50-8,z=v/50-8,i=floor(u/19),b=(v+floor(123*hs(i,33)))%126;
        if(i>=23&&i<36&&z>plankEnd(i))return null;
        const reflection=fall((x-1.69+.14*z+.08*sin(v*.13))/(1.13+.08*cos(v*.36)),(z+3.45)/5.93);
        const fire=fall((x-3.8)/1.64,(z+.74)/1.9),lamp=fall((x+2.6)/1.48,(z-.16)/1.6);
        const contact=fall((x+2.11)/1.79,(z+.75)/.8)+fall((x-3.8)/1.44,(z+.51)/.84);
        const edge=u%19,split=edge===0||b===0;
        if(split)return 0x04070a;
        const t=.6+grain(u,v)*.78+hs(i,floor(v/126))*.51+(edge===1||b===1?.51:0)-contact;
        const cold=ink(pale,t+.38+.25*cos(u*.08));
        const water=ink(mire,t+.46+reflection*(1.67+.34*sin(v*.72)));
        return blend(blend(cold,water,reflection*2.9),ink(yew,t+2.38*lamp+2.53*fire),fire+lamp);
      }
      face([-8,.012,8],[16,0,0],[0,0,-16],800,800,paving);
      // Curved walls with narrow views of the drowned forest through the split staves.
      for(let i=0;i<19;i++){
        const a=-2.225+i*.245,b=a+.245;
        const p=[6.05*sin(a),0,-6.05*cos(a)],q=[6.05*sin(b),0,-6.05*cos(b)];
        const gap=i===5||i===6||i===13||i===14;
        face(p,[q[0]-p[0],0,q[2]-p[2]],[0,12,0],64,412,(u,v)=>{
          const y=12-v/34.33,x=p[0]+(q[0]-p[0])*u/64;
          if(gap&&y>1.17&&y<6.56+sin(u*.093+i)*.4&&u%22>5&&v%53>2){
            const mist=.81+2.34*fall((y-3.81)/2.12,0)+.27*sin(u*.51+sin(v*.06));
            return ink(dusk,mist-(sin(u*.22+i*3+sin(v*.054)*.42)>.41?1.67:0));
          }
          if(!i||i>15)return ink(yew,.63+grain(u,v));
          const g=.69+grain(u,v)*.43+hs(i,floor(u/13))*.46+(u%13===1?.4:u%13===0?-.75:0);
          const halo=fall((x-1.6)/2.92,(y-7.83)/2.3);
          const twilight=fall((y-4.1)/3,(abs(x)-4.5)/1.9);
          const shade=.48*max(0,sin(u*.11+y*.48+i))+.29*cos(y*1.43+x*.51);
          return blend(ink(yew,g+2.4*halo+1.89*fall((x+3)/1.62,(y-2)/2)-shade),
            ink(dusk,g+.34+shade),.67*twilight);
        });
      }
      // Cutaway ends, splayed away from the playable apron.
      for(const s of sides){
        face([s*4.62,-.06,3.54],[s*4.98,0,1.14],[0,11,0],124,278,(u,v)=>ink(yew,.45+.54*hs(floor(u/14),1)+grain(u,v)));
      }
      // Loft, stairs, roots and vessels are closed strips with continuous surface coordinates.
      const woods=[];
      for(let k=0;k<7;k++){
        const tex=atlas.reserve(120,248,(u,v)=>{
          const p=u+2.2*cos(v*.041+k)+1.31*sin(v*.083+u*.32)+.41*sin(v*.29);
          const fissure=abs(sin(.34*p+.42*cos(.048*v+p*.28)));
          const cross=.34*sin(.19*v+.6*p)+.14*sin(v*.54-p*.46);
          const light=1.13+.83*cos(u*.0524-2.37+k*.54)+.41*sin(p*.82)+grain(p,v)*.66
            +cross+(fissure<.17?-.86:fissure<.32?.34:0);
          const grit=hs(u,v,k),growth=sin(p*.19+v*.035)+.73*cos(v*.085)+.27*grit;
          const ridge=(p+120)%9<1?.34:0;
          const sheen=fall((u-24-2*cos(v*.06))/6,0)*(.36+.24*cos(v*.083));
          if(k<4&&growth<1.12)return blend(ink(yew,light+ridge),ink(mire,2.44+cross+grit*.72),sheen);
          return k<4&&growth>1.12?ink(fern,light+.21+grit*.19):
            ink(k===6?pale:yew,light+ridge+.14*grit);
        });
        woods.push(tex);
      }
      function bole(path,k=0){
        const points=[],uvs=[],triangles=[],N=14;
        for(let i=0;i<path.length;i++){
          const [x,y,z,r]=path[i],a=path[max(0,i-1)],b=path[min(path.length-1,i+1)];
          const phi=Math.atan2(b[1]-a[1],b[0]-a[0]);
          for(let j=0;j<=N;j++){
            const angle=2*PI*j/N,t=j/N,f=r*(.94+.14*sin(angle*5+i*.74)+.087*cos(angle*3-i*.5));
            points.push(x-sin(phi)*f*sin(angle),y+cos(phi)*f*sin(angle),z-f*cos(angle));
            uvs.push(t,i/(path.length-1));
            const n=i*(N+1)+j;
            if(i&&j)triangles.push(n-N-2,n-N-1,n,n-N-2,n,n-1);
          }
        }
        atlas.meshRegion({points,uvs,triangles},woods[k],{id:'heartwood-'+serial++});
      }
      // Front porch. Only hairline leaks and the view past the half-open leaf light the threshold.
      const ring=14.75*unit,R=2.74*unit,door=7.85*unit;
      panel(0,.01,door+.34,3.8,5.48,192,292,(u,v)=>{
        const x=u-96,y=v-113,a=hypot(x,min(y,0));
        if(a>75)return 0x080c10;
        const sh=fall((x-34)/57,(y-48)/123);
        if(y>98)return ink(mire,1.21+sh*(2.5+.64*cos(y*.81))+.52*sin(y*.56+x*.071));
        const trees=abs(sin(x*.137+v*.008+.27*cos(v*.112)))<.24;
        const top=5+hs(floor(u/3),23)*45+11*sin(u*.72);
        if(y<top-46&&sin(u*.63)>-.24)return ink(fern,.67+hs(u,v));
        if(y>89+sin(x*.39)*2+hs(u,34)*4)return ink(mire,.51+hs(u,v));
        if(abs(x-46-5*sin(v*.036))<3||abs(y-42+x*.85+3*sin(x*.28))<1.6&&x>17)return 0x091b1a;
        return ink(mire,1.6+sh*3.91+.23*sin(x*.32)-(trees?1.31:0));
      });
      panel(-.43,0,door,2.25,4.52,124,224,(i,j)=>{
        const x=i-85;
        if(hypot(x,min(0,j-88))>85)return null;
        const bar=abs(j-65)<5||abs(j-172)<6;
        const nail=bar&&hypot(i%20-10,j<100?j-65:j-172)<2;
        if(i>106&&hypot(i-113,j-142)<6)return ink(yew,4+cos(j));
        if(nail)return 0x725031;
        if(i%19===0&&!bar)return 0x061614;
        const t=.78+grain(i,j)+.52*hs(floor(i/19),9)+.32*sin(j*.048);
        return blend(ink(bar?pale:yew,t+.46*fall((j-42)/35,(i-60)/68)),ink(mire,2.13+grain(i,j)+2*fall((i-123)/7,0)),(i/124)**6);
      });
      for(const s of sides){
        const path=[];
        for(let i=0;i<=12;i++){
          const a=max(0,(i-6)*PI/12),x=s*(1.58*cos(a)+.11*sin(i+1.5));
          path.push([...front(x,min(i,6)*.47+1.81*sin(a),door-.27),.32-.008*i]);
        }
        bole(path,s+2);
      }
      // Inward splayed dormer, level with the exterior moonseed.
      const windowDepth=5.1;
      const branch=etching(316,316);
      function fork(x,y,a,l,r,n,seed){
        const X=x+cos(a)*l,Y=y+sin(a)*l,mx=(X+x)*.5+(hs(seed,n)-.5)*l*.24,my=(Y+y)*.5;
        branch.line(x,y,mx,my,r,0x100e10,r*.77);
        branch.line(mx,my,X,Y,r*.8,0x100e10,r*.62);
        if(!n)return;
        for(const s of sides)fork(X,Y,a+s*(.25+.63*hs(seed,s,n)),l*(.62+hs(n,s,seed)*.21),r*.57,n-1,seed*2+s);
      }
      fork(154,311,-1.62,103,13,6,9);
      fork(151,235,-2.62,77,6,5,3);
      fork(155,226,-.51,85,6,5,4);
      panel(0,ring-R,windowDepth,R*2,R*2,316,316,(u,v)=>{
        const a=u-158,b=v-158,d=hypot(a,b);
        if(d>157)return null;
        if(d>150)return ink(yew,2.77+cos(d));
        const glass=branch.get(u,v);
        if(glass)return glass;
        const m=fall((a+19)/115,(b-22)/119);
        const cloud=.26*sin(a*.074+cos(b*.053))+.21*sin(v*.13+u*.054)+.16*cos(b*.19+a*.23);
        const pits=.28*hs(floor(u/3),floor(v/3))+.16*hs(u,v);
        return ink(ember,1.61+3.71*m+cloud+pits-.34*abs(sin(.17*a+sin(b*.24))));
      });
      for(let layer=0;layer<3;layer++){
        const path=[];
        for(let j=0;j<=48;j++){
          const a=j*PI/24,r=R+.15+layer*.17+.042*sin(a*7);
          path.push([...front(r*sin(a),ring+r*cos(a),windowDepth-.18+layer*.083),.19+.059*sin(a*4+layer)]);
        }
        bole(path,layer?2:4);
      }
      for(const s of sides){
        bole([[1.48+s*1.65,0,-3.69,.55],[1.41+s*1.77,3.21,-3.82,.38],[1.15+s*1.43,4.73,-3.85,.38],
          [1.32+s*.58,5.79,-4.21,.26],[1.66+s*1.43,6.83,-4.27,.18]],s+1);
      }
      // The old guardian tree carries the sleeping gallery, off centre.
      const tree=[[-3.9,-.31,-2,1.15],[-3.65,1.38,-2.07,.91],[-3.83,2.67,-2.17,.82],[-3.24,4.54,-2.72,.79],
        [-3.02,6.28,-2.41,.63],[-2.25,7.63,-2.54,.46],[-1.28,8.52,-2.93,.36],[-.6,10.58,-3.45,.17]];
      bole(tree,1);
      bole([tree[2],[-2.97,4.2,-2.23,.57],[-2.22,5.2,-2.68,.37],[-.63,5.65,-3.29,.19],[1.49,6.26,-4.24,.046]],0);
      bole([tree[4],[-3.93,7.33,-2.23,.37],[-4.37,8.76,-1.16,.22],[-4.16,11,-.5,.1]],3);
      for(let n=0;n<9;n++){
        const a=n*.66;
        bole([tree[1],[-3.68+cos(a)*.95,.49,-2+sin(a)*.9,.45],[-3.7+cos(a)*1.75,.17,-2+sin(a)*1.75,.19],
          [-3.7+cos(a+.23)*2.1,.046,-2+sin(a+.23)*2.1,.08],[-3.7+cos(a)*2.71,0,-2+sin(a)*2.71,.012]],n%4);
      }
      // Load-bearing ribs rise from different depths along the curve of the roof.
      for(const [x,z] of [[-5.8,1.3],[5.86,.19],[4.29,-3.75],[-4.9,3.68],[4.64,3.96]]){
        bole([[x,-.45,z,.64],[x*.98,2.08,z-.22,.48],[x*.91,4.54,z,.39],[x*.79,6.38,z-.26,.32],[x*.81,8.17,z,.22],[x*.73,11.6,z,.11]],x<0?2:0);
      }
      const oak=mat(0,8,9,10,11),coal=mat(0,1,1,2),copper=mat(8,9,10,12,13);
      function board(x,y,z,w,d,thick=.14){
        // Flat returns prevent the board cores punching through the nosing.
        for(const s of sides){
          face([x+s*w/2,y-thick,z-d/2],[0,0,d],[0,thick+.024,0],24,9,
            (u,v)=>ink(yew,.78+grain(v,u)+(v===0?.73:0)));
        }
        face([x-w/2,y-thick,z-d/2],[w,0,0],[0,0,d],12,8,(u,v)=>ink(yew,.6+hs(u,v)*.32));
        face([x-w/2,y+.024,z+d/2],[w,0,0],[0,0,-d],max(10,round(w*37)),max(6,round(d*37)),
          (u,v)=>ink(yew,1.72+grain(v,u)+.41*hs(floor(v/9),z)+(v%9===1?.4:v%9===0?-.76:0)));
        pane(x,y-thick,z+d/2,w,thick+.024,round(w*36),8,(u,v)=>ink(yew,.96+grain(v,u)+(v===0?1.66:0)));
      }
      board(-2.87,3.69,-3.28,4.36,2.06,.31);
      // Narrow winder leading from beside the threshold to the loft.
      const rail=[];
      for(let i=0;i<16;i++){
        const a=i/15,x=-.32-2.42*a,z=-3.34+1.65*sin(a*PI),y=.23*(i+1);
        board(x,y,z,.98,.62);
        if(i>0)box(x+.08,y-.253,z,.74,.12,.43,oak,.078);
        if(i%3===0){
          const p=[x+.36,y+.81,z+.28];
          limb([[p[0],y,p[2]],p],.052,.038,oak);
          rail.push(p);
        }
      }
      limb(rail,.046,.042,oak);
      bole([[-.24,.04,-3.39,.12],[-.96,.6,-2.14,.16],[-1.42,1.42,-1.69,.13],[-2.13,2.52,-2.13,.14],[-2.78,3.54,-3.45,.13]],4);
      for(let j=0;j<9;j++){
        const x=-4.89+j*.41;
        limb([[x,3.69,-2.24],[x+.07*sin(j),4.47,-2.22]],.056,.035,oak);
      }
      limb([[-4.99,4.52,-2.23],[-3.19,4.46,-2.22],[-1.49,4.49,-2.24]],.068,.055,oak);

      // The rowan fastening is woven through the reveal, never across the tree.
      const wreath=etching(316,316),frost=etching(316,316),seam=etching(316,316);
      for(let i=0;i<420;i++){
        const a=i*.015,u=sin(a),v=cos(a),r=146+4*sin(7*a);
        const x=158+r*u,y=158+r*v;
        wreath.dab(x,y,2.1,0x21100d);
        if(i%5===0)wreath.line(x,y,x-9*u+6*v,y-9*v-6*u,2.28,0x23170e,.43);
        if(i%31<4)wreath.dab(x-9*u,y-9*v,2.5,0xa63317);
      }
      for(let k=0;k<8;k++){
        let x=211,y=193;
        for(let i=0;i<27;i++){
          const a=k*.785+.71*(hs(i,k)-.5),X=x+cos(a)*(5+hs(k,i)*7),Y=y+sin(a)*(6+hs(i,k)*6);
          frost.line(x,y,X,Y,1.3,0x39211f);
          frost.line(x+1.5,y,X+1.5,Y,.65,0xa8d5be);
          seam.line(x,y,X,Y,.86,0xd18c35);
          if(i%4===0)frost.line(x,y,x+18*cos(a+.61),y+18*sin(a+.61),.88,0x301b1a,.44);
          x=X;y=Y;
        }
      }
      function impression(x,y){
        let t=fall((x-220)/19,(y-179)/24);
        for(let k=0;k<5;k++){
          const f=k-2,dx=x-221-f*10+(y-163)*f*.068;
          t+=fall(dx/4.2,(y-139-6*abs(f))/(26-abs(f)*4));
        }
        return t;
      }
      for(const id of ['intact','broken','mended']){
        panel(0,ring-R,windowDepth-.04,R*2,R*2,316,316,(x,y)=>{
          if(hypot(x-158,y-158)>151||branch.get(x,y))return null;
          if(id==='intact')return wreath.get(x,y);
          if(id==='mended')return seam.get(x,y)||wreath.get(x,y);
          const cut=frost.get(x,y);
          if(cut)return cut;
          const q=impression(x,y);
          const t=fall((x-206)/92,(y-169)/104);
          const streak=.13*sin(x*.32+.91*sin(y*.054))+.14*cos(x*.094+y*.028);
          const mask=min(1,max(0,t*1.63+streak+q*.5));
          const amber=ink(ember,2.34+3.32*fall((x-177)/115,(y-136)/119)+.24*hs(x,y)+.28*sin((x-158)*.074+cos((y-158)*.053))+.21*sin(y*.13+x*.054));
          return blend(amber,ink(pale,1.34+3.14*t-2.97*q+.33*hs(x,y)+.19*cos(y*.38)),mask);
        },id);
      }
      // Sagging rafters carry reed thatch and years of lichen.
      for(let j=0;j<6;j++){
        const z=4.22-j*1.52;
        face([-7.1,9.86,z],[14.2,0,0],[0,.49,-1.59],266,32,(i,v)=>ink(yew,.61+.43*sin(i*.27)+grain(i,v)));
      }
      // Closed iron bodies and apothecary glass, with long reflected streaks.
      function lathe(x,y,z,profile,ramp,scale=1){
        const points=[],uvs=[],triangles=[],N=24;
        profile.forEach(([h,r],i)=>{
          for(let j=0;j<=N;j++){
            const angle=2*PI*(j/N-.5),n=i*(N+1)+j;
            points.push(x+r*scale*sin(angle),y+h*scale,z+r*scale*cos(angle));
            uvs.push(j/N,1-i/(profile.length-1));
            if(i&&j)triangles.push(n-N-2,n-N-1,n,n-N-2,n,n-1);
          }
        });
        const w=scale>.71?124:32,d=scale>.71?88:36;
        atlas.mesh({points,uvs,triangles},w,d,(i,j)=>{
          const u=i/w,v=j/d,light=.71+.58*cos(u*12.566)+.24*hs(i,j)+
            2.11*fall((u-.35)/.044,0)+1.16*fall((u-.68)/.023,0);
          if(scale>.71){
            const rim=v<.23||abs(v-.76)<.021;
            const fire=fall((u-.37)/.23,(v-1)/.13);
            return blend(ink(ramp,light+(rim?1.07:0)+.27*cos(i*.61)+.31*sin(i*.27+j*.11)),ink(ember,3.54+light*.61),fire);
          }
          if(v<.13)return ink(yew,light+.71);
          if(v<.24)return j%3?0x811c15:0xc93820;
          if(v>.44&&v<.48)return ink(ramp,3.84);
          return ink(ramp,light+(v>.45?.73:0));
        },{id:'vessel-'+serial++});
      }
      const jar=[[0,.38],[.13,.51],[.92,.49],[1.16,.41],[1.32,.19],[1.59,.18],[1.67,.24],[1.86,.19]];
      // The hollow tree is the medicine press. Follow the trunk instead of a grid.
      for(let k=0;k<4;k++){
        const y=.67+k*.61,x=-3.6+sin(k*1.7)*.19,z=-1.24-k*.075;
        board(x,y,z,k===3?1.39:1.75,.53,.092);
        for(let j=0;j<(k===3?2:4);j++){
          const q=x-.59+.36*j;
          if(j===1&&k!==0){
            for(let i=0;i<3;i++)box(q,y+.06+i*.098,z,.34,.079,.32,i%2?wine:oak,.086);
          }else lathe(q,y+.064,z,jar,[mire,dusk,ember][(j%2)+(k%2)],.143+.104*hs(j,k));
        }
      }
      // An angled scribe's bench, with drawers and a specimen held between vellum leaves.
      const deskX=-2.43,deskZ=-.19;
      board(deskX,1.03,deskZ,2.64,1.23,.165);
      for(const s of sides){
        for(const z of [-.61,.26]){
          const x=deskX+s*1.06;
          bole([[x+s*.09,0,z,.104],[x,.23,z,.077],[x,.67,z,.115],[x,.9,z,.14]],5);
        }
        box(deskX+s*.63,.58,deskZ,1.23,.3,1.08,oak,.102);
        pane(deskX+s*.63,.56,.395,1.21,.31,87,22,(i,j)=>{
          const d=min(i,86-i,j,21-j),r=hypot(i-43,j-10);
          return r<4?ink(yew,4+cos(r)):ink(yew,1.32+grain(j,i)+(d===2?.79:0));
        });
      }
      const print=etching(84,108);
      // The pressed leaf resembles the fingers trapped under the floor.
      for(let i=0;i<36;i++){
        const w=17*sin(i*PI/36)**.68;
        print.line(42-w,72-i,42+w,72-i,.83,ink(fern,1.05+hs(i,4)));
      }
      for(let k=0;k<5;k++){
        const u=27+k*8,v=16+abs(k-2)*6;
        print.line(42,91,u,48,1.27,0x44351e);
        print.line(u,48,u+(k-2)*3,v,3,0x382919,1.62);
        print.line(42,67,u,48,4.81,0x422c17,2.75);
        print.line(42,74,u,46,.55,0x92633a);
      }
      for(let i=0;i<8;i++)for(const s of sides)
        print.line(42,70-i*3,42+s*(11+2*sin(i)),62-i*3,.72,0x7d7435,.33);
      for(const s of sides)face([deskX,1.11,.41],[s*.55,.091,0],[0,.24,-.84],84,108,(i,j)=>{
        if(j<4||j>103||i>80)return 0x401913;
        if(s===1&&print.get(i,j))return print.get(i,j);
        const script=s<0&&i>8&&i<74&&j>14&&j%5<2&&hs(floor(i/4),j)>.27;
        return ink(yew,4.32+.54*hs(i,j)+.59*sin(i*.038)-(script?2.45:0));
      });
      for(let i=0;i<3;i++)lathe(-3.39+.29*i,1.084,-.56,jar,[ember,mire,dusk][i],.18+.13*hs(i,33));
      // Tallow tapers, with separate points of light on the brass lip.
      function taper(x,y,z,d){
        tube([x,y,z],[x,y+d,z],.046,.037,mat(9,11,12,13,14),.045);
        pane(x,y+d-.034,z+.014,.102,.218,12,24,(u,v)=>{
          const a=abs(u-6-1.42*sin(v*.24));
          return a>4.5*sin(PI*(v/24)**1.53)?null:ink(ember,6.12-.43*a);
        });
      }
      for(let i=0;i<3;i++)taper(-1.75+.16*i,1.08,-.24+.12*sin(i*3),.25+.21*hs(i,45));
      L([-1.61,1.51,-.14],2.7,.93);haze([-1.57,1.54,-.27],.64,.074,'#d58a45');
      // Smoke-blackened alcove of the still on the opposite wall.
      const X=3.78,Z=-.82;
      function stack(x,y,w,d,hgt){
        for(const s of sides)face([x+s*w/2,y,-2.36-d/2],[0,0,d],[0,hgt,0],56,28,(u,v)=>{
          const a=(u+floor(v/14)*12)%25;
          const light=fall((y-1.6)/1.44,(u-46)/18);
          return ink(pale,v%14===0||!a?.26:.74+.42*hs(floor(u/25),floor(y*2))+.69*light+(v%14===1?.36:0));
        });
        face([x-w/2,y+hgt,-2.36-d/2],[w,0,0],[0,0,d],16,12,(u,v)=>ink(pale,.82+hs(u,v)*.29));
      }
      for(let j=0;j<7;j++){
        const w=2.67-.18*j;
        stack(4.44,j*.68,w,1.56,.68);
        pane(4.44,j*.68,-1.58,w,.69,104,28,(u,v)=>{
          const k=(u+floor(v/14)*12)%26;
          const m=1.07+.45*hs(floor(u/26),j)+.22*hs(u,v);
          return ink(pale,v%14===0||k===0?.37:m+(v%14===1?.36:0));
        });
      }
      for(let i=0;i<15;i++){
        const a=2*PI*i/15;
        box(X+.92*cos(a),0,Z+.82*sin(a),.38,.29+.103*hs(i,3),.34,stone,.095);
      }
      for(let i=0;i<27;i++){
        const x=X-.72+hs(i,1)*1.44,z=Z+.43*hs(i,4);
        const len=.14+.36*hs(i,6);
        pane(x,.31,z+.19,.138,len,11,29,(u,v)=>{
          const d=abs(u-5-2.6*sin(i+v*.29));
          if(d>v*.19)return null;
          return ink(ember,1.18+v*.131+.53*hs(u,v)+.46*sin(v*.19+i));
        },'coal-flame');
      }
      lathe(X,.51,Z,[[0,.44],[.12,.66],[.39,.81],[.77,.79],[.87,.69],[.94,.76],[1,.77],[1.035,.681]],pale);
      const W=88,H=88,rgba=new Uint8Array(W*H*4),water=atlas.reserve(W,H,undefined,{rgba});
      atlas.faceRegion([X-.68,1.537,Z+.68],[1.36,0,0],[0,0,-1.36],water,{id:'tincture'});
      // In the reflected light the rowan's branches reach farther into the house.
      const rw=184,rh=310,wet=new Uint8Array(rw*rh*4);
      const echo=atlas.reserve(rw,rh,undefined,{rgba:wet}),rays=[];
      atlas.faceRegion([-.34,.016,2.4],[3.68,0,0],[0,0,-6.2],echo,{id:'mere-reflection'});
      for(let j=0;j<rh;j++){
        const row=[],z=j/rh;
        for(let i=0;i<rw;i++){
          const u=383+i,v=210+j,bg=paving(u,v);
          if(!bg||u%19===0||bg===0x04070a)continue;
          const dx=i-128+z*61;
          const f=fall(dx/(23+44*z),z*.87)*min(1,j/16,(rh-j)/68,i/18,(rw-i)/21);
          if(f<.024)continue;
          row.push({i,bg,dx,f:f*(.76+hs(floor(i/7),floor(j/2))*.24)});
        }
        rays.push(row);
      }
      function reflection(t){
        const a=t*PI/6,surge=(.5-.5*cos(a))**3;
        const length=84+221*surge;
        for(let j=0;j<rh;j++){
          const v=round(306-j*291/length),shift=sin(j*.37+a*3)*2.1+sin(j*.083-a*2)*4;
          const band=.5+.5*cos(j*.32+1.38*sin(j*.086+2*a)+4*a);
          const light=(.032+.23*surge)*(.52+.48*band);
          for(const {i,bg,dx,f} of rays[j]){
            const k=(j*rw+i)*4,u=round(158+dx*2.08+shift);
            const twig=v>0&&u>=0&&u<316&&branch.get(u,v);
            const c=twig?blend(bg,0x01050a,f*.84*min(1,v/31)):blend(bg,0x31a77d,light*f);
            wet[k]=c>>16;wet[k+1]=c>>8;wet[k+2]=c;wet[k+3]=255;
          }
        }
      }
      let moving;
      function draught(sheet,ss,t){
        if(!moving){
          moving=[];
          const verts=sheet.vertices;
          for(const c of sheet.surfaceCharts){
            const fire=c.id.startsWith('coal-flame-');
            const leaf=c.id.startsWith('herb-'),mote=c.id.startsWith('pollen-');
            if(!fire&&!leaf&&!mote)continue;
            const y=verts[5*(leaf||fire?c.end-1:c.first)+1];
            for(let i=c.first;i<c.end;i++){
              const k=5*i;
              moving.push({i,k,x:verts[k],y:verts[k+1],arm:verts[k+1]-y,mote,fire,phase:c.first*.38});
            }
          }
        }
        const verts=sheet.vertices,a=t*PI/6;
        for(const m of moving){
          const q=a+m.phase;
          const sway= m.fire ? .013*sin(q*2)+.022*sin(q*3+m.x)*(.5-.5*cos(a))**3 : .005*sin(q);
          verts[m.k]=m.x+(m.mote?.24*sin(q)+.051*cos(3*q):m.arm*sway);
          if(m.fire){
            verts[m.k]+=m.arm*.12*cos(13*q);
            verts[m.k+1]=m.y+m.arm*(.18*sin(16*q)+.09*sin(23*q));
          }
          if(m.mote)verts[m.k+1]=m.y+.23*cos(2*q)+.044*sin(5*q);
        }
        if(moving.length)ss.markGeometryDirty(sheet,{first:moving[0].i,count:moving.at(-1).i-moving[0].i+1});
      }
      h.shimmer=(sheet,ss,t)=>{
        reflection(t);ss.update(sheet,echo,{w:rw,h:rh,rgba:wet});
        draught(sheet,ss,t);
        for(let j=0;j<H;j++)for(let i=0;i<W;i++){
          const x=i-43.5,y=j-43.5,r=hypot(x,y);
          if(r>43)continue;
          const wave=sin(r*.52-2*t*PI/3+sin(y*.19+t*PI/3))+.67*sin(x*.32+t*PI/3+y*.14);
          const colour=ink(mire,3.13+1.87*fall(x/29,y/32)+.49*wave+.44*hs(i,j)),n=(j*W+i)*4;
          rgba[n]=colour>>16;rgba[n+1]=colour>>8;rgba[n+2]=colour;rgba[n+3]=255;
        }
        mere(t);ss.update(sheet,well,{w:lakeW,h:lakeH,rgba:waterInk});
        ss.update(sheet,water,{w:W,h:H,rgba});
      };
      for(const s of sides){
        for(let i=0;i<23;i++){
          const a=i/23,b=(i+1)/23;
          const pos=t=>[X+s*(.73-.63*t),1.37+2.12*t,Z+.12*t];
          tube(pos(a),pos(b),.025,.023,i%2?coal:copper,.049);
        }
      }
      limb([[X,3.46,Z],[X+.04,3.77,Z]],.045,.061,coal);
      haze([X,1.79,Z],1.16,.071,'#16ae7b');L([X,1.69,Z],3.54,1.08);
      L([X,.44,Z+.62],1.78,1.31);
      // Heights of different tiers deliberately overlap, with air between the silhouettes.
      for(let j=0;j<10;j++){
        const x=-4.89+hs(j,23)*3.94;
        plant(x,3.78,-2.47+hs(j,7)*.51,.52+1.06*hs(j,11),j===5?1:0,j);
        if(j%3===0&&x<-2.98)plant(x,3.67,-2.14,.66+.81*hs(j,66),0,j,true);
      }
      for(let j=0;j<10;j++){
        const x=-4.91+1.29*hs(j,21),z=.28+hs(j,76)*3.85;
        plant(max(-4.44,x),.014,min(z,3.44),.51+hs(j,33)*.87,j===5?2:0,j);
      }
      for(let j=0;j<7;j++){
        plant(3.21+hs(j,24)*1.67,.03,.43+hs(j,15)*1.76,.51+hs(j,81)*.69,0,j+2);
        plant(-3.39+.72*hs(j,28),.04,-2.34+.87*hs(j,17),.81+hs(j,19)*.55,j===3?2:0,j);
      }
      for(let i=0;i<14;i++){
        const y=5.2+.49*i/14,x=-3.42+i*.31;
        if(i%3===0)limb([[x,y+.42,-2.52],[x,y,-2.38]],.017,.02,oak);
        if(i%6===0)plant(x,y,-2.38,.67+hs(i,91)*.52,2,i,true);
      }
      // Soot-stained arch on the inner fireback and a lip of wrought iron.
      pane(3.91,.37,-1.54,1.61,2.73,88,146,(i,j)=>{
        const d=hypot(i-44,min(0,j-54));
        if(d>43)return null;
        if(d>35)return ink(yew,1.34+.84*sin(d*.91)+.42*hs(i,j));
        return ink(ember,.35+3.46*fall((i-44)/34,(j-137)/38)+.28*hs(i,j));
      });
      // The boards end short of the pilings. The pool is below the walking surface.
      const lakeW=242,lakeH=158,waterInk=new Uint8Array(lakeW*lakeH*4);
      const well=atlas.reserve(lakeW,lakeH,undefined,{rgba:waterInk});
      atlas.faceRegion([.34,-.16,7.3],[6.05,0,0],[0,0,-4.95],well,{id:'black-mere'});
      const beneath=etching(lakeW,lakeH);
      // A wrist is caught below a crossbeam. Refraction shifts the joints with the ripples.
      for(const s of sides){
        beneath.line(102+s*6,84,75+s*4,43,2.38,0x14413c,1.3);
        beneath.line(102+s*6,84,75+s*4,43,.75,0x316f5a,.54);
        beneath.dab(75+s*3,43,2.24,0x284f43);
      }
      for(let j=0;j<5;j++){
        const a=75+(j-2)*4,b=34+abs(j-2)*2;
        const x=75+(j-2)*6+.6*j,y=26+abs(j-2)*4;
        beneath.line(75+(j-2)*2,42,a,b,1.7,0x216250);
        beneath.line(a,b,x,y,1.33,0x318565);
        beneath.dab(a,b,1.86,0x2a725c);
        beneath.line(x,y,x-1,y-4,1.39,0x2b6857,.92);
        beneath.line(x-1,y-5,x-3,y-7,1.08,0x357b61,.55);
      }
      const depths=new Uint32Array(lakeW*lakeH);
      for(let j=0;j<lakeH;j++)for(let i=0;i<lakeW;i++){
        const light=fall((i-61)/41,j/87);
        depths[j*lakeW+i]=beneath.get(i,j)||ink(mire,.64+1.71*light+.28*sin(i*.27)+.14*hs(i,j));
      }
      function mere(t){
        for(let j=0;j<lakeH;j++){
          const shift=round(1.08*sin(j*.47+t*PI/2)+.52*sin(j*.89+t*PI/3));
          for(let i=0;i<lakeW;i++){
            const k=j*lakeW+i,r=hypot(i-59,(j-30)*1.41),wave=sin(r*.48-t*PI*5/6);
            const c=depths[j*lakeW+max(0,min(i+shift,lakeW-1))];
            const colour=wave>.91&&sin(i*.18+j*.21+t)>.21?blend(c,0x2d846d,.51*max(0,1-r/96)):c;
            waterInk[4*k]=colour>>16;waterInk[4*k+1]=colour>>8;waterInk[4*k+2]=colour;waterInk[4*k+3]=255;
          }
        }
      }
      for(let n=23;n<36;n++){
        const x=(n*19+9.5)/50-8,z=plankEnd(n);
        pane(x,-.155,z,.38,.16,18,8,(u,v)=>ink(yew,.67+grain(u,v)+(v===0?.97:0)));
      }
      bole([[4.54,.02,3.8,.26],[3.77,-.08,4.19,.21],[2.99,-.14,4.71,.16],[2.34,-.24,5.08,.06]],1);
      // Dense moss pads, with a handful of broad trailing tips. Each pad is
      // attached to the timber and remains fixed as the air moves through it.
      const veils=[];
      for(let k=0;k<4;k++){
        const art=etching(96,112);
        for(let i=0;i<14;i++){
          const x=4+i*6.8,len=16+hs(i,k)*31+34*max(0,cos(i*.87+k));
          const w=4.2+hs(i,31)*3.2;
          for(let j=0;j<len;j++){
            const t=j/len,a=x+2.7*sin(t*4+i),r=w*(1-.91*t**1.68);
            art.dab(a,j,r,ink(foliage,1.05+hs(i,k)*.7-.41*t));
            art.dab(a-r*.27,j,r*.72,ink(foliage,1.53+.66*hs(i,k)+.38*cos(j*.25+i)-.54*t));
            if(j%8===1&&t>.29)art.line(a,j,a+(j%16===1?1:-1)*4,j+7,2.51,ink(foliage,2.57-.61*t),.78);
          }
        }
        veils.push(atlas.reserve(96,112,art.get));
      }

      function lichen(x,y,z,w,d,k,dy=0){
        atlas.faceRegion([x,y-d,z],[w,dy,.11],[0,d,0],veils[k%4],{id:'beard-'+serial++});
      }
      for(let i=0;i<6;i++)lichen(-5+i*.66,3.71,-2.16,.83,.56+hs(i,2)*.75,i);
      for(let i=0;i<4;i++)lichen(-3.02+i*.99,5+i*.27,-2.44-i*.32,1.16,.83+.64*hs(i,44),i,.32);
      for(let i=0;i<5;i++){
        const x=-.23+i*.73,y=8.91+.79*sin(i*.81);
        lichen(x,y-.07,-4.19,.88,.71+.54*hs(i,5),i,.46*cos(i*.81));
      }
      for(const s of sides){
        for(let i=0;i<4;i++){
          const x=s*(4.51-i*.43),y=5.81+i*.97;
          lichen(x,y,1.41,.84*s,1.12+hs(i,s),i,-1.06);
        }
      }
      // Slate cap and a chimney disappearing between the upper boughs.
      for(let j=0;j<7;j++){
        const w=1.48-.062*j,x=4.46-.032*j;
        stack(x,4.76+.74*j,w,1.48,.74);
        pane(x,4.76+.74*j,-1.62,w,.748,64,32,(i,v)=>{
          const a=(i+11*floor(v/11))%23;
          return ink(pale,v%11===0||a===0?.36:.92+.54*hs(floor(i/23),j)+.18*hs(i,v));
        });
      }
      board(4.44,4.83,-2.16,1.94,1.5,.21);
      for(let i=0;i<5;i++){
        const x=3.63+i*.38;
        plant(x,4.88,-1.54,.99+hs(i,28)*.78,i===0?2:0,i);
        lichen(x-.2,4.87,-1.32,.56,.71+.54*hs(i,6),i);
      }
      // A bent yoke carries a heavy blackened hook, in front of the flue.
      bole([[4.89,3.98,-1.21,.17],[4.36,3.89,-1.08,.14],[3.72,3.75,-.78,.11],[3.19,3.81,-.74,.06]],5);
      // A line of drying poppy heads over the ledger. The lamp hangs from the same peg.
      const line=[];
      for(let i=0;i<27;i++){
        const x=-4.5+.13*i,y=3.78-.71*sin(i*PI/26),z=-.35-.34*cos(i*.13);
        line.push([x,y,z]);
        if(i%3===0&&i!==24){
          const l=.21+.44*hs(i,3);
          limb([[x,y,z],[x+.034,y-l,z]],.012,.013,oak);
          lathe(x+.034,y-l-.08,z,[[0,.087],[.09,.12],[.19,.084],[.22,.045],[.26,.092]],yew,.52);
        }
      }
      limb(line,.02,.02,oak);
      function lantern(x,y,z,ceiling){
        limb([[x,y+.56,z],[x,ceiling,z]],.019,.02,oak);
        lathe(x,y,z,[[0,.08],[.1,.19],[.16,.18],[.46,.16],[.52,.23],[.59,.094],[.68,.04]],yew,.93);
        pane(x,y+.13,z+.17,.245,.31,22,32,(i,j)=>{
          if(i%8===2||j%26===3)return 0x392012;
          return ink(ember,3.54+2.46*fall((i-11)/9,(j-19)/16));
        });
        haze([x,y+.29,z+.16],.66,.111,'#dd8b32');L([x,y+.26,z+.24],2.96,1.36);
      }
      lantern(-1.39,2.14,-.07,3.64);
      lantern(-3.8,4.56,-2.01,6.51);
      // Roots follow the inner arch and obscure the join with the planks.
      for(const s of sides){
        const root=[];
        for(let i=0;i<=15;i++){
          const a=i/15;
          root.push([...front(s*(1.68+1.34*sin(a*PI)-1.21*a),3.12+a*6.91,4.11+.43*a),.23-.13*a]);
        }
        bole(root,s+2);
      }
      for(let i=0;i<3;i++){
        const a=i*1.1;
        plant(-4.18+i*.43,.04,1.83+i*.5,1.42+.32*cos(a),i===1?1:3,i);
      }
      // A low wash of light crosses the path from the open leaf, fading below the plants.
      const breath=h.KIT.atmosphere.sphere({at:[1.28,-1.83,-1.12],radius:2.86,density:.072,color:'#397f69'});
      h.fog.push(breath);
      const moonwash=h.KIT.atmosphere.sphere({at:[1.63,7.89,-4.26],radius:2.52,density:.028,color:'#9e652c'});
      h.fog.push(moonwash);
      haze([-3.61,1.53,-1.06],1.22,.037,'#b85c26');
      for(let k=0;k<9;k++){
        const a=k*.77;
        plant(3.75+.46*cos(a),.04,1.28+.61*sin(a),.52+.47*hs(k,84),k===2?3:0,k);
      }
      // Waterlight in the gap between the door and the step.
      const leak=h.KIT.atmosphere.sphere({at:[2.24,1.16,-3.74],radius:1.88,density:.062,color:'#32c28f'});
      h.fog.push(leak);
      h.drift=t=>{
        const a=t*PI/6,surge=(.5-.5*cos(a))**3;
        breath.at[0]=1.05+.71*cos(a+.8);
        breath.at[1]=-2.28+.28*surge;
        breath.at[2]=-1.92+1.91*surge;
        breath.density=.058+.035*surge;
        moonwash.density=.031-.022*surge;
        leak.density=.031+.022*surge+.006*sin(3*a);
      };
      for(let i=0;i<122;i++){
        const x=-4.13+8.76*hs(i,4),y=.3+6.94*hs(i,3),z=-3.48+4.32*hs(i,96);
        const r=.014+.033*hs(i,1);
        pane(x,y,z,r,r,1,1,()=>ink(fern,2.24+hs(i,7)*3.31),'pollen');
      }

      // Flecks of foxfire hang low among the fern crowns.
      for(let j=0;j<12;j++){
        const s=j%3===0?1:-1,r=.012+.014*hs(j,14);
        pane(s*(3.28+hs(j,25)*.99),.28+hs(j,51)*1.13,s>0?1.84:3.18,r,r,1,1,
          ()=>ink(mire,3.54+hs(j,72)*1.67),'pollen');
      }
      // Cold vapour tumbles towards the coals.
      for(let i=0;i<14;i++){
        const side=i%2?1:-1;
        pane(X+side*(.35+.34*hs(i,4)),1.28+.17*hs(i,18),Z+.76,.16,.39,11,29,(u,v)=>{
          const a=abs(u-5-2.5*sin(v*.29+i));
          return a<1.38*sin(PI*v/29)?ink(mire,2.38+sin(i+v*.12)):null;
        },'steam');
      }
    },
    castle_in(h){
      const {variant}=h, dynasty=variant===3;
      const jade=[0x050c0d,0x0b1919,0x142b28,0x23443c,0x40655a,0x759584,0xb7c7aa];
      const bronze=[0x0a1010,0x172120,0x303935,0x4a5249,0x746e54,0x96896c];
      // Veins follow a warped field across the polished stone, with fine mineral inclusions.
      function marble(x,y,t){
        const p=x*.13+y*.066+sin(y*.17+x*.034)+.38*sin(x*.32-y*.23)+.1*cos(x*.74+y*.4);
        const grain=abs(sin(p+.1*sin(p*13)));
        return shade(jade,t+.21*cos(p*2)+.18*sin(y*.26+x*.14)+(grain<.049?1.31:grain<.13?.47:0));
      }
      const {box,ball,tube,limb,face,pane,haze,hs,L,atlas,stone,table}=h;
      const slate=mat(0,1,1,2,3,4), basalt=mat(0,0,1,2,3), rim=mat(1,2,3,4,5);
      // Soft transitions within one hue ramp keep the coloured glass free of stipple.
      function shade(r,t){
        const q=Math.max(0,Math.min(r.length-1.001,t)),i=floor(q),k=q-i;
        let c=0;
        for(const shift of [16,8,0])c|=Math.round(((r[i]>>shift)&255)*(1-k)+((r[i+1]>>shift)&255)*k)<<shift;
        return c;
      }
      const pick=(r,v)=>r[Math.min(r.length-1,Math.max(0,floor(v)))];
      const rock=[0x050810,0x121a27,0x1c2938,0x283b50,0x3c5267,0x374963,0x536281];
      const glassBlue=[0x070b13,0x101a22,0x161b2c,0x282640,0x435064,0x788897,0xc6d3cc];
      // Courses cut to the same grid on all pier faces. Chips cluster at mortar edges.
      const slateTones=[0x05080e,0x0b121e,0x172334,0x26394b,0x405669,0x6a8490];
      function facing(x,z,width,height,side){
        const cols=Math.round(width*31), rows=Math.round(height*31);
        pane(x,0,z,width,height,cols,rows,(i,j)=>{
          const course=floor(j/12),u=i+11*(course%2),block=floor(u/25);
          const edge=Math.min(u%25,24-u%25),v=j%12;
          const chip=hs(floor(i/3),floor(j/2),5);
          const distance=side>0?i/cols:1-i/cols;
          const light=2.2*(1-distance)**2+.95*hs(block,course,2);
          const streak=hs(floor(i/3),floor(j/61),3)*.28+.17*sin(i*.36+j*.046);
          if(edge===0||v===11||chip>.91&&(edge<3||v<2))return 0x080d15;
          if(dynasty&&width>2){
            const inset=distance*width;
            const falloff=1-Math.exp(-inset*6);
            return marble(i,j,.22+falloff*(.42+.48*hs(block,course,2)+streak+(v===0?.38:0)));
          }
          if(dynasty)return marble(i,j,light+.47+streak+(v===0?.85:0));
          return shade(slateTones,.52+light+streak+(v===0?.85:0)+(edge===1?.26:0));
        });
      }
      // The centre aisle has deep joints and broken reflections from the high glass.
      function paving(u,v){
        if(dynasty){
          // Match the UV breaks below. Keep the original pattern in world units.
          const q=u-384;
          u=384+Math.sign(q)*(abs(q)<=320?abs(q)*.5:160+(abs(q)-320)*3.5);
          v=v<32?v*11.75:376+(v-32)*.5;
        }
        const x=abs(u-384), a=floor(v/28), b=floor((x+28*(a%2))/56);
        if(dynasty&&x<33&&v>365){
          const y=abs(v%48-24),fold=.22*sin(x*.58)+.11*cos(v*.43)+.11*hs(floor(x/2),floor(v/5));
          if(abs(x-31)<.6||abs(x-25)<.6||x>25&&abs(abs(v%10-5)-x+26)<.4)return shade(bronze,3.2+fold);
          if(x>24)return 0x111a14;
          const knot=abs(x+y-18)<1.15||abs(x+abs(y-12)-9)<.9;
          const weave=.105*cos((x+v)*PI);
          return shade(jade,1.14+fold+weave+(knot?.85:0)+.36*cos(v*.13));
        }
        if(x<33&&v>365){
          if(x===31||x===26||x>26&&abs(v%14-7)===x-26)return 0x784736;
          return shade([0x100b12,0x210b14,0x340e18,0x541522],1.68+.18*hs(floor(x/3),floor(v/6))+.21*sin(v*.045)+.22*cos(x*.33)+.1*cos(v*.31));
        }
        const bands=abs(x-57), joint=(x+28*(a%2))%56;
        if(dynasty&&bands<9){
          const inlay=bands<1||bands===8||abs(bands-abs(v%16-8))<.8;
          return inlay?shade(bronze,2.1+.52*cos(v*.07)):0x0b1111;
        }
        if(bands<1||abs(bands-8)<1)return 0x464042;
        if(bands<8)return 0x1c2633;
        const axis=x+sin(v*.19)*0.37+hs(b,a)*2,beam=Math.exp(-axis*axis/1200);
        const edge=v%28===0||joint===0;
        const ref=beam*(.9+.3*cos(axis*.21)+.16*sin(v*.27));
        if(dynasty){
          const pool=Math.exp(-((axis-103)**2)/360);
          const bevel=joint===.5||v%28===.5?.52:joint===55.5||v%28===27.5?-.31:0;
          const glint=pool*(.23*cos(v*.41)+.14*sin(v*1.58+x*.07));
          const contact=Math.max(0,1-abs(x-108)/18)*Math.max(0,1-abs(v-480)/62);
          // Occlusion beneath the east bench and its four feet, in world units.
          const dx=abs((u-384)*19/384-5.36), dz=abs((v-480)/20);
          let shadow=0;
          if(dx<1.6&&dz<3.1){
            const r=Math.max(0,1-hypot(Math.max(0,dx-.35),Math.max(0,dz-1.83))/1.08);
            const foot=hypot(dx-.37,dz-1.86);
            shadow=1.07*r*r*(3-2*r)+1.55*Math.max(0,1-foot/.32)**2;
          }
          return marble(u+hs(a,b)*38,v,1.03+hs(a,b)*.62+pool*1.35+ref*2.7
            +glint+bevel-shadow-contact*1.27-(edge?1.25:0));
        }
        return shade([0x06090e,0x0e151e,0x192431,0x2d3944,0x495258,0x65584d],
          .58+hs(a,b)*.34+ref*2.7+.23*sin(v*.43+x*.048)+.18*hs(floor(u/9),floor(v/3))+Math.exp(-((axis-106)**2)/440)*.96-(edge?.79:0));
      }
      if(dynasty){
        // Spend the same atlas area on twice the linear resolution in the nave.
        const points=[],uvs=[],triangles=[];
        for(const [z,v] of [[-26,0],[-7.2,32],[10,720]]){
          for(const [x,u] of [[-19,0],[-19*160/384,64],[19*160/384,704],[19,768]]){
            const k=points.length/3;
            points.push(x,.012,z);uvs.push(u/768,v/720);
            if(v&&u)triangles.push(k-5,k-1,k,k-5,k,k-4);
          }
        }
        atlas?.mesh({points,uvs,triangles},768,720,paving,{id:'nave-paving'});
      }else face([-19,.012,10],[38,0,0],[0,0,-36],768,720,paving);
      // Recessed east end and the clerestory. Individual leaded lancets sit between structural ribs.
      pane(0,0,-24,40,30,4,4,()=>0x04070c);
      function glass(x,y,z,w,d){
        pane(x,y,z,w,d,41,256,(i,j)=>{
          const a=abs(i-20), m=j-a*1.48-a*a*.06;
          if(m<0)return null;
          if(m<4||a>18)return 0x28334b;
          if(a>15||m<11||j%58<3||a<1&&j>64)return 0x090d1a;
          if(abs(hypot(a,j-42)-9)<1.6||abs(j-66-a*1.8)<2)return 0x161324;
          const lead=(j+i)%27===0||(j-i)%27===0;
          const q=.25*hs(floor((j+i)/27),floor((j-i)/27));
          return shade(glassBlue,.85+q+3.69*sin(j*.013)-a*.047-(lead?.62:0));
        });
      }
      for(let i=-6;i<=6;i++){
        const x=i*2.35,top=23-abs(i)*1.48;
        glass(x,1,-23.48,2.1,top);
        box(x+1.16,0,-23,.35,top+2,.88,stone,.68);
      }
      function vault(x,z,w,spring,peak,r){
        for(const s of sides){
          const pts=[];
          for(let k=0;k<=8;k++){
            const t=k/8;
            pts.push([x+s*w*(1-t*t),spring+(peak-spring)*(t*1.38-.38*t*t),z]);
          }
          limb(pts,r,r*.75,slate);
        }
      }
      function votive(x,y,z,d){
        if(!dynasty)return h.candle(x,y,z,d);
        const wax=[0x1b201c,0x514b39,0x968564,0xd7bd88,0xffefbf];
        pane(x,y,z,.092,d,9,24,(u,v)=>v===0&&u%3===0?null:
          shade(wax,.55+1.52*(1-v/24)+.95*sin(u*.46)+.34*cos(u*1.8)));
        pane(x,y+d-.01,z+.002,.09,.158,11,19,(u,v)=>{
          const a=abs(u-5-1.7*sin(v*.27+x)),r=.32+4.4*sin(PI*(v/19)**1.64);
          return a>r?null:v>15?0xbf7836:a>r*.64?0xe9a351:0xfff1bd;
        });
      }
      // Ribbed piers flank an unbroken procession route. The viewer stands below the capitals.
      for(const z of [-20,-12,-4,4]){
        for(const s of sides){
          const x=s*7.9;
          facing(x,z+1.12,2.78,14,s);
          facing(s*14,z-1.94,.76,12,s);
          for(const [y,w] of [[.25,3.38],[.76,3.08],[6.62,2.66],[7.02,2.88]]){
            pane(x,y,z+w*.5+.15,w,.23,88,9,(i,j)=>{
              const line=abs(i%11-5)+abs(j-4);
              return shade(slateTones,j===0?3.7:j===8?.28:line===3?3.1:1.04+.76*sin(i*.3));
            });
          }
          // Close the return with cut stone. Rounded samples here used to
          // poke through the inner arris in the entrance view.
          if(dynasty){
            for(const sign of sides){
              const a=x+sign*1.39;
              face([a,0,z+1.12],[0,0,-2.24],[0,14,0],64,434,(u,v)=>{
                const row=floor(v/12),t=(u+row%2*17)%36;
                const light=.63+.51*hs(row,floor((u+row%2*17)/36),s)
                  +.54*sin(u*.039)+.34*cos(v*.036);
                return marble(u,v,light*(1-.64*Math.exp(-u*.21))
                  +(v%12===11||!t?-.71:v%12===0?.34:0));
              });
            }
            pane(x,0,z-1.12,2.78,18,2,2,()=>0x070d10);
          }else for(const [off,r,y] of [[0,1.04,18],[-.91,.27,14],[.92,.34,19]]){
            box(x+s*off,0,z,2*r,y,r*1.95,stone,.94);
          }
          for(let i=-2;i<=2;i++){
            const px=x+i*.46;
            if(dynasty){
              // Fluted ribs with solid returns and a broken, low-sheen bevel.
              for(const sign of sides)face([px+sign*.17,.32,z+1.45],[0,0,-.34],[0,12.85,0],6,260,
                (u,v)=>marble(u+i*17,v,.52+.45*sign*s+.32*cos(u*.33)+.22*sin(v*.05)));
            }else box(px,.3,z+1,.32,13,.44,basalt,.65);
            pane(px,.32,z+1.45,.34,12.85,dynasty?18:10,dynasty?260:260,(u,v)=>{
              if(dynasty){
                const t=(s>0?17-u:u)/17;
                const grazing=(.87+.28*sin(v*.048+i)+.22*hs(i,floor(v/12)));
                return marble(u+29*i,v,.57+grazing*(.5*t+1.03*Math.exp(-((t-.8)**2)*37))
                  +(v%36===0?-.41:v%36===1?.23:0));
              }
              const edge=s>0?9-u:u;
              return shade(rock,.18+hs(i,floor(v/24))*.21+3.15*(edge/9)**3+(v%24===1?.44:0));
            });
            tube([px,8+abs(i)*.67,z+1],[px,11+abs(i)*.67,z+1],.34,.01,slate,.4);
          }
          for(const [y,w,d] of [[0,3.3,.52],[.55,2.97,.23],[1,2.7,.16],[6.5,2.5,.23],[6.89,2.7,.13],[12,3,.32]]){
            if(!dynasty||z!==4){box(x,y,z,w,d,w,slate,.6);continue;}
            const half=w*.5, rows=Math.max(6,Math.round(d*42));
            for(const sign of sides){
              for(const front of [true,false]){
                const p=front?[x-half,y,z+sign*half]:[x+sign*half,y,z-half];
                face(p,front?[w,0,0]:[0,0,w],[0,d,0],20,rows,(u,v)=>{
                  const profile=v===0?1.48:v===1?.92:v===rows-1?.09:.56;
                  return marble(u,v+floor(y*71),profile+.28*sin(u*.32)+.19*hs(floor(u/11),y));
                });
              }
              face([x-half,y+(sign>0?d:0),z-half],[w,0,0],[0,0,w],6,6,
                (u,v)=>marble(u,v,sign>0?1.14:.16));
            }
          }
          vault(s*12,z,3.1,4,11,.33);
          glass(s*12,1,z-2.6,2.6,11);
          for(const t of sides)box(s*12+2*t,0,z-2.7,.66,16,.91,stone,.85);
          // Slim rain-streaks of silver on the nave-facing mouldings.
          if(!dynasty)pane(x-s*.95,.8,z+1.48,.24,12,7,192,(i,j)=>shade(rock,.65+.16*hs(i,floor(j/24))+2.28*sin(i*.58)**2));
        }
        for(const k of [0,1])vault(0,z+k*.42,6.8-k*.48,6.9,17.4-k,.36-k*.12);
      }
      for(const s of sides){
        face([s*16,0,-25],[0,0,38],[0,26,0],4,4,()=>0x05080e);
        for(let i=0;i<13;i++)box(s*10,0,-6-i*.54,3.4,.22*(i+1),.6,stone,.48);
        table(s*5.36,-2,1.06,4);

        // Frayed mourning standards, with a thin embroidered shed skin.
        pane(s*5.92,2.32,-11,1.55,8.5,42,238,(u,v)=>{
          const a=u-21,n=hs(floor(u/4),floor(v/18));
          if(v>222-abs(a)*1.8+hs(u,1)*18)return null;
          if(dynasty){
            const fold=sin(u*.53+v*.009)+.43*cos(u*.93);
            const d=abs(a),crest=hypot(a,v-72),border=d===18||d===15&&v%7<4;
            const crown=v>37&&v<54&&d<12&&v>38+abs(d%6-3)*3;
            const sigil=abs(crest-13)<1||crown||v>61&&v<152&&abs(a-s*8*sin(v*.093))<1.6;
            if(border||sigil)return shade(bronze,3.07+fold*.75+n*.38);
            return shade(jade,1.65+fold*.78+n*.26-v*.003);
          }
          if(abs(abs(a)-18)<1||v>38&&v<151&&abs(a-10*sin(v*.085))<1.6)return n<.45?0x604137:0x7f6041;
          return shade([0x08070b,0x190b13,0x300f19,0x481320,0x591e27],1.84+sin(u*.48)+n*.26-v*.004);
        });
      }
      // Profile rings for forged armour and fractured schist. Surface lighting is baked
      // along facets; local patina stays attached while the camera pans.
      const steel=[0x030708,0x0b1416,0x1c2b2d,0x334445,0x536768,0x8c9990,0xc0cbbb];
      let relic=0;
      function forge(x,z,rows,kind,side=1,count=16){
        const points=[],uvs=[],triangles=[],id=relic++;
        const width=count*5,height=Math.max(16,Math.min(96,Math.round((rows.at(-1)[0]-rows[0][0])*43)));
        rows.forEach(([y,w,d,dx=0,dz=0],j)=>{
          for(let i=0;i<=count;i++){
            const a=(i/count-.5)*2*PI,b=kind==='mantle'?1+.11*cos(a*10):1;
            points.push(x+dx+w*b*sin(a),y,z+dz+d*b*cos(a));
            uvs.push(i/count,1-j/(rows.length-1));
            const k=j*(count+1)+i;
            if(j&&i)triangles.push(k-count-2,k-count-1,k,k-count-2,k,k-1);
          }
        });
        atlas.mesh({points,uvs,triangles},width,height,(u,v)=>{
          const a=((floor(u/5)+.5)/count-.5)*2*PI,t=v/height;
          const ridge=u%5===0,age=.18*sin(v*.43+u*.14)+.18*hs(floor(u/3),floor(v/4),id);
          const light=Math.max(0,cos(a+side*.83));
          let l=.52+light*2.7+.86*cos(a*4)+age+(ridge?.45:0);
          if(kind==='rock'){
            const q=v+u*.46+2*sin(u*.23+id);
            return shade(jade,.45+light*1.72+age+(ridge?.66:0)+(q%13<1?.52:0)-t*.7);
          }
          if(kind==='armrest'){
            const band=abs(t-.27)<.024||abs(t-.79)<.024;
            return shade(steel,.45+light*1.63+age+.49*cos(a*5)
              +(band?1.84:0)+(ridge?.54:0)+1.62*Math.exp(-t*9));
          }
          if(kind==='mantle')return shade(steel,.32+light*1.66+.8*cos(a*10)+age);
          if(kind==='helm'&&abs(a)<1.32){
            const h=t-.053*abs(a);
            if(h>.35&&h<.435)return 0x020405;
            if(h>.54&&h<.81&&abs(a)<.89&&u%4<2)return 0x060909;
            if(abs(h-.68)<.026)return 0x868878;
            if(abs(h-.34)<.025||abs(a)<.11)return 0x809589;
          }
          if(kind==='scale'){
            const row=floor(v/8),b=abs((u+row%2*5)%10-5);
            l=1.04+light*1.68+age+(v%8>6-b*.74?-1.24:v%8<1?.5:0);
          }
          if(kind==='plate'&&t>.83)l+=t>.94?-1.7:1.55;
          return shade(steel,l);
        },{id:'relic-'+id});
      }
      function oathkeeper(x,z,s){
        forge(x,z,[[1.58,.89,.67],[1.76,.86,.64],[2.92,.62,.49],[3.91,.54,.42],[4.72,.76,.43],[5.06,.53,.35]],'mantle',s,40);
        forge(x,z+.06,[[3.47,.5,.4],[3.68,.54,.45],[4.43,.68,.48],[4.86,.75,.49],[5.06,.34,.3]],'scale',s,24);
        forge(x,z+.18,[[4.94,.37,.31],[5.08,.54,.42],[5.18,.39,.33]],'plate',s);
        forge(x,z+.25,[[5.02,.16,.28,0,.14],[5.28,.34,.43,0,.09],[5.56,.39,.43],[5.76,.33,.36],[5.96,.14,.21],[6.17,.008,.01,0,-.12]],'helm',s,24);
        for(const t of sides){
          const a=x+t*.69;
          for(let i=0;i<3;i++){
            const y=4.42+i*.18;
            forge(a,z+.1,[[y,.41,.42],[y+.1,.4,.4],[y+.28,.29,.31],[y+.39,.05,.09]],'plate',s);
          }
          limb([[a,4.58,z+.08],[x+t*.87,4.03,z+.32],[x+t*.26,4.2+t*.14,z+.98]],.23,.155,slate);
          const y=4.13+t*.145;
          forge(x+t*.21,z+.94,[[y-.13,.15,.13],[y,.22,.21],[y+.16,.135,.16]],'plate',s,12);
          for(let i=0;i<4;i++){
            const b=y-.112+i*.07;
            forge(x+t*.041,z+1.09,[[b,.108,.086],[b+.045,.113,.09],[b+.068,.094,.084]],'plate',s,10);
          }
          limb([[x,3.88,z+1.05],[x+t*.33,3.82,z+1.05],[x+t*.59,3.97,z+1.05],[x+t*.57,4.07,z+1.05]],.068,.022,rim);
          // Mineral growth up one side of the cloak, different on each effigy.
          for(let k=0;k<6;k++){
            const b=1.82+hs(k,s*t)*1.24+(t===s?.62:0);
            forge(x+t*(.42+.069*k),z+.53-.045*k,[[1.58,.21,.23],[b*.43+.92,.128,.16],[b,.007,.012,-t*.17]],'rock',s,7);
          }
        }
        forge(x,z+1.05,[[1.58,.01,.01],[2,.107,.052],[3.68,.154,.064],[3.87,.12,.064]],'plate',s,8);
        pane(x,1.61,z+1.12,.27,2.2,21,154,(i,j)=>{
          const d=abs(i-10);
          if(j>125+(10-d)*2.8)return null;
          if(d===0&&j<119||d===10)return 0xa2aea2;
          if(d<3&&j%13<8&&abs(d-j%4)<1)return 0x253332;
          return shade(steel,(i<10?2.21:3.74)+.33*sin(.12*j)+.17*hs(i,j));
        });
        forge(x,z+1.05,[[3.84,.086,.084],[4.39,.075,.078],[4.5,.143,.126],[4.68,.01,.01]],'plate',s,10);
        L([x-s*1.7,5.86,z+1.23],4.5,.94);
      }
      // Hooded stone mourners carrying inverted swords at the crossing.
      for(const s of sides){
        const x=s*6.86,z=-2.41;
        box(x,0,z,1.58,1.46,1.3,stone,.29); facing(x,z+.79,1.58,1.46,s);
        box(x,1.43,z,1.79,.16,1.47,slate,.21);
        if(dynasty){oathkeeper(x,z,s);continue;}
        const robes=mat(0,1,29,2,23,3,4);
        tube([x,1.72,z],[x,4.78,z],.81,.49,robes,.22);
        for(let i=-4;i<=4;i++){
          const a=i*.34;
          limb([[x+.77*sin(a),1.69,z+.75*cos(a)],[x+.48*sin(a),3.24,z+.53*cos(a)],[x+.53*sin(a),4.71,z+.34*cos(a)]],.124,.059,i%2?basalt:slate);
        }
        ball(x,4.86,z,.85,.53,.56,robes,.18);
        limb([[x,4.98,z],[x,5.63,z+.09],[x,6.12,z-.16]],.54,.035,slate);
        ball(x,5.43,z+.49,.34,.49,.18,mat(0),.095);
        for(const t of sides){
          limb([[x+t*.59,4.86,z],[x+t*.8,3.8,z+.23],[x+t*.12,4.13,z+.86]],.32,.19,robes);
          limb([[x+t*.43,5,z+.33],[x+t*.38,5.57,z+.49],[x,5.96,z+.39]],.092,.039,rim);
        }
        tube([x,4.35,z+1],[x,1.71,z+1],.094,.018,rim,.11);
        box(x,3.79,z+1,.92,.077,.11,gold,.11);
        ball(x,4.41,z+1,.119,.149,.12,gold,.1);
        // Engraved borders follow the robe's folds, broken by the sword arm.
        for(const t of sides){
          face([x+t*.22,1.72,z+.78],[t*.127,0,-.045],[t*.22,2.1,-.38],7,100,(u,v)=>{
            const stitch=abs(u-3)+abs(v%9-4);
            return u===0||u===6?0x475357:stitch===3?0x705038:0x151e2c;
          });
          limb([[x+t*.44,5.08,z+.45],[x+t*.32,5.65,z+.59],[x,5.94,z+.46]],.035,.013,mat(2,3,4,5));
        }
        // Cut facets catch cold light on the blade. Recesses stay black.
        pane(x,1.76,z+1.15,.22,2,11,94,(u,v)=>{
          if(v>82+2*Math.min(u,10-u))return null;
          return shade(rock,u===5?6:u<5?2.36+v*.013:4.96-v*.012);
        });
        for(const t of sides){
          for(let j=0;j<3;j++){
            const y=4.95-j*.14;
            limb([[x+t*.22,y+.07,z+.54],[x+t*.61,y,z+.48],[x+t*.89,y-.22,z+.28]],.054,.031,rim);
          }
          limb([[x+t*.035,3.98,z+1.07],[x+t*.44,3.8,z+1.07],[x+t*.58,3.93,z+1.07]],.044,.022,gold);
        }
        L([x-s*1.7,5.86,z+1.23],4.5,.94);
      }
      // Dais: each tread has a bevel and a separate riser.
      const tread=dynasty&&atlas?.reserve(256,16,(u,v)=>{
        const seam=u%43;
        return marble(u,v,.73+.49*cos(u*.23)+.22*sin(u*.44)+
          (seam===0?-.64:v===15?2.16:v===14?.91:v<3?-.52:0));
      });
      for(let j=0;j<14;j++){
        const z=-7.55-j*.59,y=j*.205,w=12.4-j*.48;
        if(tread){
          atlas.faceRegion([-w/2,y+.205,z+.49],[w,0,0],[0,0,-.61],tread,{id:'tread-'+j});
        }else box(0,y,z,w,.21,.65,slate,.27);
        pane(0,y,z+.49,w,.205,164,5,(i,k)=>dynasty?shade(steel,(k===0?2.45:.73)+.35*cos(i*.14)+.26*hs(floor(i/28),j)):shade(rock,(k===0?3.6:1.04)+hs(floor(i/28),j)*.34));
        for(const s of sides)if(j%3===0){
          box(s*w*.5,y,z,.54,.73,.68,stone,.22);
          tube([s*w*.5,y+.7,z],[s*w*.5,y+1.76,z],.24,.012,slate,.17);
        }
      }
      box(0,0,-18,8,2.86,5,stone,.59);
      // A black iron cathedra, cut from the same material as the gate.
      box(0,2.87,-16.32,2.4,.72,1.4,slate,.18);
      box(0,3.54,-16.69,1.92,2.58,.44,mat(0,1,18,19),.16);
      for(let i=-5;i<=5;i++){
        const y=7.8-abs(i)*.46;
        tube([i*.23,3.4,-17],[i*.33,y,-17],.19,.018,rim,.15);
      }
      for(const s of sides){
        if(!dynasty)box(s*1.04,3.56,-15.87,.26,.58,1.95,slate,.14);
        tube([s*1.12,3.22,-16.43],[s*1.12,6.72,-16.43],.2,.018,rim,.14);
      }
      // The assize throne. Each projecting finial breaks the silhouette of the moon.
      const gilt=dynasty?steel:[0x180f11,0x382121,0x69412a,0x96603b,0xcd9254,0xffdb8b];
      const velvet=dynasty?jade:[0x0b080e,0x200b14,0x3c0e18,0x5c1621,0x802130];
      const dusk=[0x05080d,0x101622,0x192331,0x2d3e50,0x557180,0x91abb3];
      pane(0,2.4,-20.3,12,16,324,432,(i,j)=>{
        const x=i-162,a=abs(x),y=j-180,r=hypot(x,y);
        if(j<a*.87+a*a*.003)return null;
        if(variant===2){
          const bay=Math.round(x/40),u=abs(x-40*bay),v=j-32-abs(bay)*41;
          if(v<2*u||u>17)return shade(rock,1+sin(x*.6)*.8);
          if(u>14||v<2*u+7||v%75<4||abs(v-46-u*2)<2)return 0x08060c;
          const lead=(v+x)%29===0||(v-x)%29===0;
          return shade([0x260610,0x630b19,0x9e1520,0xe64325,0xff9750],3.7-u*.07-.008*abs(j-193)+.38*sin(j*.093+bay)-(lead?1.6:0));
        }
        if(variant===3){
          // Cut the backlight into nested lancets. Lead and stone stay sharp at grazing angles.
          const bay=Math.round(x/24),rank=abs(bay),d=abs(x-24*bay);
          const h=j-88-22*rank-7*rank*rank,arch=h-2*d-.12*d*d;
          if(rank>3||arch<0||d>10){
            const rim=rank<=3&&arch>-4&&d<=11;
            return marble(x*.6,j*.6,rim?1.86:.48+.28*cos(x*.17+j*.023));
          }
          if(arch<4||d>=9)return shade(jade,arch<1||d===10?2.83:.54);
          const lead=abs((j+2*d)%36-18)<1||abs((j-2*d)%36-18)<1;
          const ray=1.28*Math.exp(-d*d/18)+.24*cos(x*1.6);
          const light=3.92+ray-.37*rank-.012*abs(j-158);
          return shade(jade,light-(lead?1.74:0)-(j%68<3?2.65:0));
        }
        const sky=3.6-r*.018+.25*sin(j*.09+.49*sin(x*.05));
        if((a+26)%53<3||abs(j-28-a*.93)<3)return 0x080c12;
        if(r<106){
          const cloud=.4*sin(x*.017+j*.21)+.27*sin(x*.072+j*.13);
          if(variant===1)return shade([0x242025,0x594841,0x917455,0xc9ac75,0xefd59d],3.7-r*.015-y*.006+cloud*.7);
          return shade(gilt,4.19-r*.018-y*.009+cloud*.57+.21*hs(floor(i/4),floor(j/3)));
        }
        if(r<122)return shade(rock,1.3+cos(r*.86)+.42*sin(x*.24));
        return shade(dusk,sky);
      });
      if(variant===2){
        for(const s of sides)for(let k=0;k<4;k++){
          const x=s*(.76+k*1.48),height=16.95-k*1.5;
          box(x,2,-19.85,.21,height-2,.67,stone,.48);
          limb([[x,7,-19.34],[x,11-k*.72,-19.34],[x*.65,13.2-k*.61,-19.34],[0,14.6-k*.63,-19.34]],.15,.048,basalt);
        }
        haze([0,10,-18],6.8,.071,'#b02426');
      }
      if(variant===3){
        // Tapered ridges on the hanging roots. Lit edges follow the bends.
        let rootId=0;
        function tendril(a,b,r,seed){
          const points=[],uvs=[],triangles=[];
          for(let q=0;q<=12;q++){
            const t=q/12,w=r*(1-t*.98),bend=sin(PI*t)*r*(sin(t*8+seed)*1.13+.34*cos(t*19));
            for(const sign of sides){
              points.push(a[0]+(b[0]-a[0])*t+bend+sign*w,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t);
              uvs.push((1+sign)/2,t);
            }
            const n=q*2;
            if(q)triangles.push(n-2,n-1,n,n,n-1,n+1);
          }
          atlas.mesh({points,uvs,triangles},12,80,(u,v)=>shade(jade,.24+.73*sin(u*1.6+v*.11)+2.25*(u/11)**4),{id:'hang-'+rootId++});
        }
        // Fractured ribs on either side of the breach. Roots descend from the vault.
        for(const s of sides){
          for(let k=0;k<7;k++){
            const x=s*(3.28+.47*k),z=-16.95+.43*k;
            const y=5+hs(k,s)*5.5;
            forge(x,z,[[2,.57,.53],[y*.6,.49,.42,s*.18],[y*.8,.26,.35,-s*.05],[y,.01,.01,-s*.61]],'rock',s,8);
            const base=[s*(6.55+k*.24),16,-12+k*.54];
            const elbow=[s*(4.41+hs(k,s)*1.7),11.47+hs(k,1)*2,-12+k*.54];
            const tip=[s*(1.14+hs(k,8)*3),8+hs(k,6)*4,-12+k*.54];
            tendril(base,elbow,.24,k);
            tendril(elbow,tip,.174,k+3);
            tendril(elbow,[elbow[0]-.73*s,elbow[1]-1.71-hs(k,s)*2.34,elbow[2]],.098,k);
            tendril(tip,[tip[0]-.26*s,tip[1]-hs(k,s)*1.62,tip[2]],.045,k+7);
          }
        }

      }
      // Recesses of black iron, gold leaf worn away along the ribs.
      for(let i=-6;i<=6;i++){
        const a=abs(i),x=i*.34,y=11.54-a*.82+(a%2?.13:0),z=-17.42+a*.104;
        box(x,2.91,z,.37,y-4.92,.56,basalt,.21);
        pane(x,2.91,z+.39,.43,y-2.91,17,192,(u,v)=>{
          const edge=abs(u-8);
          if(v<edge*5)return null;
          if(v<edge*5+2||u===1||u===15||v===48||v===51)return shade(gilt,dynasty?2.18+1.94*Math.exp(-v*.019)+.44*cos(v*.13):2.9+cos(v*.13));
          if(v>60&&v<126&&edge<5&&v>60+edge*2)return 0x04070c;
          return shade(rock,.48+1.6*(u/17)+.45*sin(u*1.35));
        });
        if(a%2===0)tube([x,y-1.6,z],[x,y+.4,z],.15,.011,slate,.16);
      }
      box(0,3.43,-15.86,2.23,.26,1.47,slate,.14);
      box(0,3.68,-15.92,1.78,.13,1.16,wine,.13);
      pane(0,3.65,-16.22,2.05,3.55,dynasty?126:63,dynasty?218:109,(i,j)=>{
        if(dynasty){i=(i-.5)*.5;j*=.5;}
        const x=abs(i-31),edge=j-x*1.26;
        if(edge<0)return null;
        if(edge<4||x>27||j>103)return shade(gilt,2.7+sin(i*.28)+.7*cos(j*.4));
        if(dynasty&&edge<5)return shade(steel,edge<1?5.15:edge<2?2.1:3.3+.64*cos(i*.43));
        if(abs(edge-9)<1||abs(x-24)<.5)return dynasty?0x49564d:0x905637;
        if(dynasty){
          const b=abs((i+floor(j/8)%2*5)%10-5),h=j%8;
          const lip=h+b*.72-6,shine=Math.max(0,1-abs(lip+.62)*1.6);
          return shade(jade,2.96-x*.067+.28*cos(i*.26)-j*.004
            +(lip>0?-1.26:shine*1.32)+.28*cos(b*.77));
        }
        return shade(velvet,3.6-x*.079+.38*cos(i*.53)-j*.008);
      });
      if(dynasty){
        // Catch the clerestory on the seat lip, leaving the recess below in shadow.
        pane(0,3.4,-15.025,1.78,.41,96,24,(u,v)=>{
          const center=1-abs(u-48)/48;
          if(v<7)return shade(jade,1.73+center*1.01+.28*cos(u*.39)+(v===0?1.6:0));
          return shade(steel,.53+center*.63+.28*sin(u*.28)+(v===8||v===20?2.51:0));
        });
        face([-.89,3.835,-15.025],[1.78,0,0],[0,0,-1.2],96,48,(u,v)=>
          shade(jade,1.58+1.07*sin(u*PI/96)+.42*cos(u*.28+v*.035)+v*.014));
      }
      // Inlaid imperial sunburst around the removable seal.
      if(dynasty)for(const side of sides){
        pane(side*1.22,2.93,-15.08,.46,1.96,19,78,(i,j)=>{
          const a=abs(i-9);
          if(a>8)return null;
          if(a===7||abs(a-5*sin(j*.21))<1)return shade(bronze,3.5+.7*sin(j*.37));
          return marble(i,j,1.6);
        });
      }
      // The mountain is swallowing the seat along the bedding planes.
      if(dynasty)for(const s of sides){
        // Narrow armrests emerge from the original seam of rock.
        forge(s*.99,-15.86,[[3.22,.19,.65],[3.39,.21,.87],[3.47,.17,.84],
          [3.84,.17,.9],[3.93,.23,.96],[4.12,.24,.96],[4.19,.18,.91],[4.22,.14,.87]],'armrest',s,16);
        for(let i=0;i<10;i++){
          const x=s*(1.71+i*.14),z=-15.43-.12*i;
          const y=3.92+hs(i,s)*2.14+(s<0?.29:0);
          forge(x,z,[[2.84,.37,.35],[3.48,.29,.28],[y-.32,.139,.161,-s*.3],[y,.007,.013,-s*.48]],'rock',s,7);
        }
        for(let k=0;k<4;k++){
          const d=s*(1.06+.21*k);
          limb([[d,3.09,-14.9],[d+.12*s,3.46,-14.95],[d+.34*s,3.61,-15.25]],.104,.021,basalt);
        }
      }
      h.intervention(0,4.65,-16.14,1.3,1.6,'seal');
      for(const s of sides){
        for(const x of [1.23,1.62]){
          const a=s*x;
          box(a,2.87,-15.7,.28,2.03,.82,slate,.16);
          if(dynasty){
            forge(a,-15.48,[[4.68,.215,.23],[4.91,.17,.19],[5.12,.133,.16],[5.86,.008,.012,s*.08]],'rock',s,8);
            continue;
          }
          tube([a,4.8,-15.48],[a,6.1,-15.48],.18,.01,gold,.12);
          for(const y of [3.05,4.54,4.83])box(a,y,-15.7,.38,.085,.94,gold,.1);
        }
        for(let i=0;i<6;i++)votive(s*(1.93+i*.205),2.88,-15.73+.22*sin(i),.18+.75*hs(i,s));
        // Heavy suspended censers at the sides of the raised court
        for(const [x,y,z] of [[4.47,7.96,-6.8]]){
          const a=s*x;
          for(const t of sides){
            face([a+t*.43,y,z],[.045,0,0],[t*.22,7,0],2,128,(i,j)=>j%4===0?0x54382a:0x151218);
            tube([a+t*.46,y-.12,z],[a+t*.55,y+.67,z],.084,.005,basalt,.1);
          }
          ball(a,y-.13,z,.55,.24,.53,slate,.12);
          ball(a,y,z,.51,.069,.51,gold,.09);
          for(let i=-2;i<=2;i++)votive(a+i*.14,y,z+.09*cos(i),.11+.18*hs(i,z));

        }
        // Court records, lead seals, ink and rolled warrants.
        for(let i=0;i<4;i++){
          const x=s*5.36,z=-.6-i*.69;
          box(x,1.052,z,.62,.034,.45,mat(10,11,12,14,33),.086);
          tube([x-.31,1.12,z-.17],[x+.31,1.12,z-.17],.064,.066,mat(10,12,14,33),.078);
          ball(x+.14,1.1,z+.11,.071,.029,.068,wine,.05);
        }
        for(let j=0;j<3;j++)votive(s*(5.17+j*.18),1.04,-.24,.23+.19*j);
        L([s*5.36,1.76,-.38],2.42,1.24);
        for(let i=0;i<17;i++){
          const t=i/16,x=s*(4.7+1.44*t),y=1.36-.89*sin(t*PI);
          pane(x,y,-6,.16,.135,9,7,(u,v)=>{
            const r=hypot((u-4)*.75,v-3);
            return r>3||r<1.6?null:v<3?0x516071:0x13161a;
          });
        }
        box(s*4.68,0,-6,.12,1.43,.12,slate,.13);
        box(s*6.16,0,-6,.12,1.43,.12,slate,.13);
        // A stepped stack of narrow lights continues below the rose.
        for(let i=0;i<3;i++)glass(s*(3.48+i*.83),2.6,-19.3,.68,4.1+i*.75);
        for(let j=0;j<5;j++){
          const x=s*(4.75+j*.41);
          if(dynasty)forge(x,-18,[[4,.42,.46],[7,.34,.39],[9.3+j*1.14,.014,.01,-s*.41]],'rock',s,7);
          else tube([x,4,-18],[x,9.3+j*1.14,-18],.28,.022,stone,.42);
        }
        for(const [x,z,y] of [[5.24,-6,0],[3.52,-14.8,2.6],[6.3,1,0]]){
          const a=s*x;
          box(a,y,z,.48,1.67,.51,stone,.24);
          for(let j=-2;j<=2;j++)votive(a+.1*j,y+1.66,z+.08*sin(j),.13+hs(j,x)*.3);
          if(z>0)haze([a,y+2,z],.75,.135,'#cd7744');
          L([a,y+2,z+.32],2.42,.84);
        }
      }
      L([0,5,-14],5,1.29);L([0,11,-11],16,.94);L([0,3,1],10,1.34);
      for(const s of sides)L([s*4.8,5,-2],8,.86);
      // Cold light through the ironwork.
      if(!dynasty)haze([0,5.3,-17.9],3.15,.117,variant===2?'#8f1722':variant===1?'#383948':'#12674f');
      for(const sign of sides){
        pane(sign*2.83,2.9,-18.48,1.9,6.8,43,156,(i,j)=>{
          const u=abs(i-21);
          if(j<3*u||u>18||i%11===0)return null;
          return shade(variant===2?[0x120911,0x30101a,0x671325,0xbf4223]:variant===1?[0x080910,0x18202b,0x394550,0x82755c]:[0x060b16,0x0b282b,0x183e41,0x3c7778],2.95-u*.088-abs(j-94)*.028-.48*cos(i*.52));
        });
      }
      // Silver thread in the runner. Fixed geometry, only the pigment shifts.
      if(atlas){
        const w=64,height=280,rgba=new Uint8Array(w*height*4),threads=[];
        for(let j=0;j<height;j++)for(let i=0;i<w;i++){
          const x=abs(i-31.5),v=abs(j%40-20);
          if(abs(x-10-6*sin(j*PI/20))>.68&&abs(x+v-12)>.6&&!(x===23.5&&j%10<6))continue;
          const k=(j*w+i)*4;
          threads.push([k,j*.046+sin(i*.33),.62+.38*hs(i,j)]);
          rgba[k+3]=255;
        }
        const rect=atlas.reserve(w,height,undefined,{rgba});
        atlas.faceRegion([-1.26,.033,6.6],[2.52,0,0],[0,0,-13.7],rect,{id:'silver-thread'});
        h.shimmer=(sheet,ss,t)=>{
          for(const [k,a,strength] of threads){
            const light=strength*(.5+.5*cos(a+t*PI/6))**3;
            rgba[k]=44+light*31;rgba[k+1]=34+light*79;rgba[k+2]=52+light*109;
          }
          ss.update(sheet,rect,{w,h:height,rgba});
        };
      }
      if(!dynasty)haze([0,10,-19.7],5.9,.018,'#af8355');
      // Mist centres live under the paving. Only their feathered tops spill into the nave.
      const banks=[];
      for(let i=0;i<6;i++){
        const side=i%2?1:-1,z=-7.6+i*2.08;
        const mist=h.KIT.atmosphere.sphere({at:[side*2,-2.3,z],radius:3.74,density:.075,color:'#819cb2'});
        banks.push({mist,z,side});
        h.fog.push(mist);
      }
      h.drift=t=>{
        for(let i=0;i<banks.length;i++){
          const {mist,z,side}=banks[i],a=t*PI/6+2.31*i;
          mist.at[0]=side*(2.55+1.83*cos(a));
          mist.at[1]=-2.48+.21*sin(a);
          mist.at[2]=z+.62*sin(a);
          mist.density=.086+.021*sin(a+.7);
          // Let the eastern mist curl back into the aisle as it reaches the bench.
          if(dynasty&&side>0&&z>-4){
            const reach=Math.max(0,(mist.at[0]-2)/2.38);
            mist.at[0]-=1.33*reach*reach;
            mist.at[1]-=.52*reach*reach;
          }
        }
      };
    },

    stables(h){
      const {atlas,face,pane,hs,box,tube,limb,haze,L}=h;
      const {max,min,round,exp}=Math;
      const oak=[0x04070a,0x100e11,0x23191a,0x443027,0x76472c,0xba7740,0xf3c87c];
      const frost=[0x04060d,0x101322,0x1b2737,0x314854,0x577380,0x94b6b4,0xd9ede1];
      const flameRamp=[0x130b0a,0x331514,0x732916,0xb45524,0xef9839,0xffd979,0xfff5c2];
      const coat=[0x03050a,0x090b15,0x141822,0x252c3b,0x45495d,0x777684,0xb7c4bf];
      const copper=mat(0,9,10,11,12),iron=mat(0,1,2,3,4),log=mat(0,8,9,10,11),hide=mat(0,8,9,10);
      const fall=(x,y)=>exp(-x*x-y*y);
      function mix(a,b,f){
        const t=min(1,max(0,f)),s=1-t;
        return round((a>>16)*s+(b>>16)*t)<<16|round((a>>8&255)*s+(b>>8&255)*t)<<8|round((a&255)*s+(b&255)*t);
      }
      function ink(p,k){
        const t=max(0,min(5.999,k)),i=floor(t);
        return mix(p[i],p[i+1],t-i);
      }
      function grain(u,v){
        const p=u+.65*sin(v*.082+u*.17)+.43*cos(v*.26-u*.092);
        return .31*sin(p*1.64)+.14*sin(p*.72)+.21*hs(floor(p),floor(v/15));
      }
      function timber(u,v,t){
        const a=u%14,b=v%71;
        if(!a)return 0x09080c;
        if(abs(a-7)<1.6&&abs(b-7)<1.6)return b<7?0x453632:0x0a0a0f;
        return ink(oak,t+.44*hs(floor(u/14),floor(v/108))+grain(u,v)+(a===1?.54:a===13?-.38:0));
      }
      // Solid timber section, with the lit end grain on the arris.
      function post(x,y,z,w,d,height,light){
        pane(x,y,z+d/2,w,height,18,round(height*32),(u,v)=>ink(oak,light+grain(u,v)+(u===0?.81:u>15?-.55:0)));
        for(const s of sides)face([x+s*w/2,y,z-d/2],[0,0,d],[0,height,0],14,round(height*32),
          (u,v)=>ink(oak,light-.42+grain(u,v)));
        face([x-w/2,y+height,z+d/2],[w,0,0],[0,0,-d],12,12,(u,v)=>ink(oak,light+.46+.27*sin(hypot(u-6,v-5))));
      }
      function beam(x,y,z,w,d,height,light=1.53){
        box(x,y,z,w-.05,height*.75,d*.76,log,.21);
        pane(x,y,z+d/2,w,height,round(w*32),12,(u,v)=>ink(oak,light+grain(v,u)+(v===0?.89:v>9?-.71:0)));
        face([x-w/2,y+height,z+d/2],[w,0,0],[0,0,-d],round(w*24),9,(u,v)=>ink(oak,light+.47+grain(v,u)));
      }
      // Worn stable setts, peat, short cut straw and a pair of trails under the door.
      const size=768;
      const straw=new Uint8Array(size*size);
      for(let k=0;k<23500;k++){
        const u=floor(hs(k,8)*size),v=floor(hs(k,1)*size);
        const field=.21+.68*abs(sin(.017*u+.031*v)+.6*cos(u*.029-v*.012));
        if(abs(u-384)<81&&hs(k,6)>.2||hs(k,9)>field)continue;
        const a=hs(k,4)*PI+.38*sin(u*.02),n=3+hs(k,2)*12;
        for(let j=0;j<n;j++){
          const x=round(u+j*cos(a)),y=round(v+j*sin(a));
          if(x>=0&&x<size&&y<size)straw[x+y*size]=1+floor(hs(k,5)*5);
        }
      }
      function ground(u,v,open){
        const x=u/48-8,z=v/48-9,reed=straw[u+v*size];
        const aisle=abs(x)<1.87+.09*cos(z*4),row=floor(v/17),a=(u+row%2*13)%29;
        const joint=aisle&&(!a||v%17===0);
        const moon=fall((x-.58+.098*(z+8))/(open?1.93:.73),(z+6.9)/(open?10:5.3));
        const warm=fall((x+2.93)/2.05,(z-.02)/2.7)+fall((x-3.68)/1.46,(z-1.93)/2.07);
        let t=.76+hs(floor((u+row%2*13)/29),row)*.42+.19*hs(u,v)+.22*sin(.044*u+.091*v);
        if(joint)t-=.79;
        if(reed)t+=reed*.35;
        const cold=ink(frost,t+moon*(2.4+.35*sin(v*.34)+.28*cos(u*.33))+(v%17===1&&aisle?.51:0));
        const amber=ink(oak,t+warm*1.86+(reed?.35:0));
        return mix(cold,amber,(aisle?.17:.57)+warm-.57*moon);
      }
      face([-8,.01,7],[16,0,0],[0,0,-16],size,size,(u,v)=>ground(u,v,false));
      const trail=new Uint8Array(240*540);
      for(let j=0;j<17;j++)for(let k=0;k<2;k++){
        const u=round(118+(k?1:-1)*j*4.7+(j%2?7:-7)+hs(j,k)*5),v=19+j*28+k*9;
        for(let y=-9;y<=9;y++)for(let x=-6;x<=6;x++){
          const d=hypot(x*.93,y*.63);
          if((k?d<5&&abs(y-2)>1:d<5&&d>2.6&&y<5)&&hs(x,y,j)>.12)trail[u+x+240*(v+y)]=1;
        }
      }
      face([-2.5,.021,2.25],[5,0,0],[0,0,-11.25],240,540,(i,j)=>{
        const c=ground(i+264,j,true);
        return trail[i+j*240]?mix(c,0x07090e,.84):mix(ground(i+264,j,false),c,min(i,239-i,539-j)/27);
      },'broken');
      // A cold yard seen between the two leaves. One timber bar actually swings away.
      pane(.53,0,-8.78,18,12,630,420,(u,v)=>{
        const x=u-315;
        const moon=fall((x-9)/77,(v-261)/112);
        const wall=v>326+10*sin(u*.061)+7*cos(u*.14);
        const pine=abs((u+6)%31-15)<(v-247-51*hs(floor((u+6)/31),1))*.15+1.8*sin(v*.63);
        if(v>383)return ink(frost,1.79+moon*2.14+.36*cos(v*.81));
        return ink(frost,(wall?.57:pine?.97:2.17)+moon*(pine||wall?1.79:3.74)+.26*sin(x*.07+v*.035));
      });
      for(const s of sides){
        pane(.54+s*4.98,0,-7.85,6.04,10.9,252,431,(u,v)=>timber(u,v,.54+.51*cos(u*.07)+.43*hs(floor(u/14),2)));
        post(.54+s*2,0,-7.61,.34,.42,8.41,1.72);
        // Open gate leaves stay against the inner reveals.
        face([.54+s*1.9,0,-7.51],[s*.71,0,1.77],[0,4.09,0],94,185,(u,v)=>timber(u,v,1.37+.77*cos(v*.06)));
        for(const phase of ['intact','mended']){
          pane(.54+s*.936,0,-7.54,1.86,4.12,92,198,(u,v)=>{
            const inner=s===1?u:91-u;
            if(inner<6+.65*sin(v*.26)||u%16===0&&hs(u,v)>.76)return null;
            const diagonal=abs(v-40-inner*1.36)<6;
            const bar=v<12||v>178||diagonal;
            const t=1.04+2.54*exp(-inner*.074)+.54*cos(v*.052);
            if(bar)return ink(oak,t+grain(v,u));
            return mix(timber(u,v,t),ink(frost,t+1.33),exp(-inner*.126));
          },phase);
        }
      }
      for(const phase of ['intact','mended'])pane(.54,1.42,-7.39,4.27,.24,216,12,(u,v)=>{
        const band=abs(abs(u-108)-87)<6||phase==='mended'&&abs(u-108)<13;
        return ink(band?frost:oak,(band?2.1:1.58)+grain(v,u)+(v===0?1:0));
      },phase);
      beam(.54,4.1,-7.61,4.45,.43,.38);
      pane(.54,4.47,-7.66,4,4.91,162,199,(u,v)=>{
        const d=abs(u-81);
        if(v>35+d*1.18&&v<168&&u%21>3&&v%63>4&&abs(v-149+d*.71)>2)return null;
        return timber(u,v,.92+.4*sin(v*.05));
      });
      // Long bays, different floor heights and open slats looking onto the yard.
      for(const s of sides){
        face([s*7.1,0,-8],[0,0,15],[0,9.4,0],442,291,(u,v)=>{
          if(u%14===0&&v>87&&v<231)return ink(frost,2.45+.74*sin(u));
          return timber(u,v,.68+.54*cos(u*.048+v*.022));
        });
        face([s*7.19,5.17,-8],[-s*7.19,4.23,0],[0,0,15],242,427,(u,v)=>timber(v,u,.67+.24*cos(v*.15)));
      }
      for(const z of [-7.17,-3.63,.64,4.34]){
        for(const s of sides){
          const x=s*5.63;
          post(x,0,z,.48,.51,6.57,z>1?1.24:1.98);
          limb([[x,4.16,z],[x*.91,4.98,z],[x*.67,5.68,z],[x*.48,5.97,z]],.23,.134,log);
          limb([[x,5.28,z],[s*3.4,7.05,z],[0,9.11,z]],.19,.155,log);
          for(const y of [.23,3.83,4.02])beam(x,y,z,.61,.65,.135);
        }
        if(z<4)beam(0,5.91,z,12.31,.48,.31);
        post(.04,6.13,z,.27,.29,2.97,1.04);
      }
      // A haystack follows a rough mound, each stalk cuts across the neighbouring clumps.
      function hay(x,y,z,w,d,seed){
        const n=round(w*54),m=round(d*54);
        pane(x,y,z,w,d,n,m,(u,v)=>{
          const h=m*(.19+.087*cos(u*.062)+.061*sin(u*.14+seed)+.14*hs(floor(u/6),seed));
          if(v<h+hs(u,v)*10)return null;
          const r=u+.54*v+2.6*sin(u*.11+v*.092+seed)+.51*cos(u*.25-v*.29);
          return ink(oak,1.36+.93*hs(floor(r/2),floor(v/8))+.41*cos(r*1.48)+.56*(1-v/m)+.48*hs(u,v));
        });
      }
      beam(-3.61,3.79,-2.67,6.28,4.67,.4);
      hay(-4.31,4.18,-.39,4.6,1.86,7);
      hay(-1.6,4.18,-.63,1.79,1.04,23);
      for(let k=0;k<6;k++)post(-6.26+k,4.17,-.29,.11,.11,.72,.92);
      beam(-3.68,4.83,-.29,5.43,.16,.099);
      for(const s of sides)limb([[-1.52+s*.34,0,-2.18],[-1.58+s*.34,4.56,-.29]],.057,.062,log);
      for(let i=0;i<12;i++){
        const y=.24+.36*i,z=-2.18+.415*y;
        limb([[-1.56-.34,y,z],[-1.56+.34,y,z]],.051,.047,log);
      }
      // A stall front the mare can lean over.
      function stall(x,z,w,light){
        pane(x,0,z,w,1.43,round(w*52),72,(u,v)=>timber(u,v,light+.49*cos(u*.067)-v*.009));
        for(const s of sides)post(x+s*w/2,0,z,.27,.28,2.02,light+.25);
        for(const y of [.12,1.33])beam(x,y,z,w,.21,.185,light);
        pane(x,.13,z+.127,w,1.32,154,69,(u,v)=>abs(v-66+u*.42)<4?ink(oak,light+.47+grain(v,u)):null);
      }
      stall(-3.95,-.02,3.15,1.85);


      hay(-5.03,.02,.41,1.53,1.01,12);
      // Cross sections from the jaw to the poll follow the inclined nasal bone.
      let serial=0;
      function form(rows,ramp,paint,tag='yard',count=26){
        const points=[],uvs=[],triangles=[];
        rows.forEach(([x,y,z,w,d],i)=>{
          for(let j=0;j<=count;j++){
            const a=2*PI*(j/count-.5),n=points.length/3;
            points.push(x+w*sin(a),y,z+d*cos(a));uvs.push(j/count,1-i/(rows.length-1));
            if(i&&j)triangles.push(n-count-2,n-count-1,n,n-count-2,n,n-1);
          }
        });
        const width=count*4,H=tag==='mare'?208:rows.length*11;
        atlas.mesh({points,uvs,triangles},width,H,(u,v)=>{
          const a=(u/width-.5)*2*PI,t=v/H;
          const f=.77+1.53*max(0,cos(a-.71))+.61*sin(a*4+t*3)+.14*hs(u,v);
          return paint?.(a,t,f)??ink(ramp,f);
        },{id:tag+'-'+serial++});
      }
      // The mare. Local coordinates are lateral, vertical and along the stall.
      const marePoint=(x,y,z)=>[-3.87+.839*x+.544*z,y,.21+.839*z-.544*x];
      const velvet=[0x03040a,0x0d0e18,0x1c1c2a,0x353544,0x575766,0x848692,0xbec5c8];
      let blink=0,flare=0;
      const patches=[];
      function rings(rows,N,W,H,shape,paint,tag='mare'){
        const points=[],uvs=[],triangles=[];
        rows.forEach((row,i)=>{
          for(let j=0;j<=N;j++){
            const a=(j/N-.5)*2*PI,k=points.length/3;
            points.push(...shape(row,sin(a),cos(a),i));
            uvs.push(j/N,i/(rows.length-1));
            if(i&&j)triangles.push(k-N-2,k-N-1,k,k-N-2,k,k-1);
          }
        });
        const color=(u,v)=>paint((u/W-.5)*2*PI,v/H,hs(u,v));
        const region=atlas.reserve(W,H,color);
        atlas.meshRegion({points,uvs,triangles},region,{id:tag+'-'+serial++});
        if(shape===skullPoint){
          // Prepaint small eyelid and nostril regions, leaving the coat untouched.
          for(const side of sides)for(const eye of [true,false]){
            const w=eye?48:80,h=eye?32:60,x=W/2+side*(eye?67:58)-w/2,y=eye?50:157;
            const rect={x:region.x+x,y:region.y+y,width:w,height:h},frames=[];
            for(let step=0;step<=12;step++){
              if(eye)blink=step/12;else flare=step/12;
              const rgba=new Uint8Array(w*h*4);
              for(let v=0,k=0;v<h;v++)for(let u=0;u<w;u++){
                const rgb=color(x+u,y+v);
                rgba[k++]=rgb>>16;rgba[k++]=rgb>>8;rgba[k++]=rgb;rgba[k++]=255;
              }
              frames.push({w,h,rgba});
            }
            blink=flare=0;
            patches.push({eye,frames,rect,last:0});
          }
        }
      }
      function silk(a,t,n){
        const f=1.28+.58*cos(3*a-t*5)+.39*cos(a*7+t*3)+.26*n;
        return mix(ink(velvet,f+1.6*fall((a+.83)/.29,(t-.39)/.27)),ink(oak,3.8+.6*cos(9*a)),.88*fall((a-1.42)/.42,(t-.36)/.47));
      }
      // Barrel and sloping shoulder, then a curved crest and recessed throat.
      rings([[-3.51,.03,.09],[-3.23,.54,.56],[-2.81,.69,.78],[-2.18,.61,.71],[-1.42,.71,.83],[-.83,.69,.82],[-.49,.53,.63],[-.29,.17,.34]],26,128,112,
        ([z,w,h],s,c)=>[-4.22+w*s,1.58+c*h,z],silk);
      rings([[1.12,-.97,.45,.43],[1.55,-.9,.61,.86],[1.96,-.84,.58,.84],[2.25,-.81,.475,.68],[2.51,-.72,.414,.55],[2.78,-.57,.356,.458],[3,-.36,.306,.407],[3.14,-.12,.27,.325],[3.19,.02,.17,.23],[3.15,.17,.04,.06]],32,176,154,
        ([y,z,w,d],s,c)=>marePoint(s*w+max(0,-z-.31)*.23,y,z+d*c),silk);
      // Sections perpendicular to the bridge. The underside swells at the
      // mandible, recedes under the cheek and rounds out again at the lips.
      const profile=[
        [-.21,.06,.05,.06],[-.14,.245,.224,.19],[0,.315,.32,.334],
        [.14,.358,.373,.442],[.27,.352,.387,.494],[.4,.32,.362,.49],
        [.53,.28,.333,.397],[.66,.25,.307,.277],[.78,.224,.293,.19],
        [.91,.221,.286,.148],[1.02,.246,.296,.166],[1.12,.261,.306,.186],
        [1.194,.229,.285,.148],[1.246,.173,.249,.073],[1.285,.111,.202,-.025],[1.303,.005,.123,-.119]];
      function skullPoint([l,w,top,under],s,c){
        const d=c*(c>0?top:under);
        return marePoint(w*s,2.973-.819*l+.574*d,.098+.574*l+.819*d);
      };
      rings(profile,56,384,256,skullPoint,(a,t,n)=>{
        const u=abs(a),hair=.18*n+.12*sin(91*a+7*t);
        const x=(u-1.089)/.224,y=(t-.256+.008*x)/.028;
        const eye=hypot(x,y*(1+.62*abs(x)));
        if(eye<1.38){
          const seam=.38-.38*x*x;
          if(blink>0&&y<seam*blink-1.42*(1-blink)){
            const edge=seam*blink-1.42*(1-blink)-y;
            return edge<.2?0x07060b:ink(velvet,2.52+.58*cos(x*3)-edge*.53);
          }
          if(blink>.93)return y<seam+.19?0x05040a:ink(velvet,1.81);
          if(eye>1)return ink(velvet,y<0?3.76:2.31);
          if(hypot(x+.29,y+.38)<.218)return 0xfff4cd;
          if(abs(y)<.24||eye>.86)return 0x030207;
          return ink(oak,2.95+y);
        }
        const nostril=hypot((u-.954+(t-.729)*2.1)/(.215+.108*flare),(t-.729)/(.055+.021*flare));
        if(nostril<1.24)return nostril<.92?0x030309:ink(velvet,2.87+sin(a*7)+hair);
        if(abs(t-.817+.041*cos(a))<.013&&u>1.52)return 0x050408;
        const disc=hypot((u-1.723)/.212,(t-.357)/.041);
        if(disc<1)return ink(oak,disc>.86?4.7:disc>.69?2.45:4.19+sin(a*34)*.86);
        const bridle=min(abs(t-.619)*5,abs(t-.167)*6,t<.62?abs(u-1.775+.21*t):3);
        if(bridle<.091)return ink(oak,bridle>.067?3.54:1.55+.47*n+.52*cos(a));
        const blaze=abs(a+.046*sin(t*21)+.026*sin(t*59)+.028*n);
        if(t>.137&&t<.77&&blaze<.079+.237*fall((t-.241)/.078,0)+.079*fall((t-.714)/.047,0))
          return ink(frost,4.62+.51*n-.83*cos(11*t)-.61*blaze);
        const rim=fall((u-1.5)/.43,(t-.42)/.24);
        const value=1.73+.61*cos(5*a+.9)+.43*sin(18*t+u*2)+hair+1.15*rim
          -1.6*fall(eye/1.76,0)+1.08*fall((u-.47)/.22,(t-.46)/.34);
        return mix(ink(velvet,value),ink(oak,value+1.35),.86*fall((a-1.16)/.65,(t-.39)/.48));
      });
      for(const side of sides){
        rings([[3.096,.18,.01,.083],[3.21,.203,.018,.1],[3.341,.224,.033,.104],[3.472,.263,.077,.068],[3.581,.298,.137,.009]],18,78,78,
          ([y,x,z,r],s,c)=>marePoint(side*x+r*s,y,z+r*c*.68-side*.036), (a,t,n)=>
            abs(a)<.89&&t>.13&&t<.86?ink(oak,1.26+.73*n+.54*cos(5*a)):silk(a,t,n),'ear');
        const line=Array.from({length:23},(_,i)=>i/22);
        rings(line,6,16,56,(t,s,c)=>marePoint(side*(.226+.19*sin(PI*t))+.016*s,2.22-.406*sin(PI*t)+.06*t+.022*c,.654-1.04*t),
          (a,t,n)=>ink(oak,1.6+.81*cos(a)+.21*n));
      }
      // Tapered locks lie over the poll and along the arched neck.
      for(let i=0;i<26;i++){
        const fore=i<9,r=hs(i,44),b=hs(i,63),k=fore?i/9:(i-9)/17;
        rings([0,.17,.32,.51,.73,.89,1],6,16,42,(t,s,c)=>{
          const w=(1-t)*(.034+r*.053),curl=.044*sin(t*6+b*4);
          if(fore)return marePoint(-.18+k*.34+w*s+curl+.116*t,3.179+.029*sin(PI*t)-t*t*(.184+.17*r),.072+.433*sin(1.63*t)+c*w);
          return marePoint(-.14-.35*sin(t*2.39)+curl+w*s,3.21-.56*k*k-t*(.51+.65*b),-.097-.93*k-.22*t+c*w);
        },(a,t,n)=>ink(velvet,.44+.72*r+.86*cos(a*3+4*t)+.24*n),'mane');
      }
      // The keep's travelling coach is still here, under a weather-stained hood.
      const lacquer=[0x03040a,0x070911,0x111624,0x222d3a,0x465365,0x80949b,0xb5c6bf];
      const cx=4.87,cz=-4.57;
      function coachPanel(x,y,z,w,d,side=false){
        face([x,y,z],side?[0,0,-w]:[w,0,0],[0,d,0],144,176,(u,v)=>{
          const a=abs(u-72),arch=v-61+a*.24;
          const edge=abs(a-61)<2||abs(v-14)<2||abs(v-162)<2;
          const light=.81+.64*cos(u*.067)+.29*sin(v*.071);
          if(edge)return ink(oak,2.18+.73*sin(u*.097+v*.17));
          if(a<53&&arch>0&&v<89){
            const pleat=cos(u*.38+v*.054);
            if(a>29+(v-54)*.38)return ink([0x08070b,0x190c15,0x35131c,0x531e23,0x762a23,0xa6482c,0xc06438],1.6+.79*pleat);
            return u%23<3?0x483b32:ink(frost,1.08+.44*pleat+(89-v)*.017);
          }
          const r=hypot((u-72)*.9,v-124);
          if(abs(r-24)<1.35||r<19&&abs(u-72-9*sin((v-124)*.19))<2.13)
            return ink(oak,3.57+.73*cos(u*.34));
          return ink(lacquer,light+.33*cos(u*.31)+.22*hs(u,v));
        });
      }
      beam(cx,1.03,cz,3.3,1.94,.21);
      coachPanel(cx-1.47,1.24,cz+1,2.94,2.72);
      for(const s of sides){
        coachPanel(cx+s*1.47,1.24,cz+1,2,2.72,true);
        post(cx+s*1.46,1.16,cz+1,.16,.16,3.03,1.62);
        const a=cx+s*1.29;
        const r=s>0?1.13:.91;
        for(const depth of [cz+1.24,cz-1.13]){
          const rim=[];
          for(let i=0;i<=36;i++){
            const angle=PI*i/18,p=[a+r*cos(angle),r+.07+r*sin(angle),depth];
            rim.push(p);
            if(i%3===0&&i<36)limb([[a,r+.07,depth],p],.061,.036,log);
          }
          limb(rim,.077,.073,iron);
          tube([a,r+.07,depth-.08],[a,r+.07,depth+.17],.19,.144,copper,.068);
        }
        form([[a,4.04,cz+1,.094,.094],[a,4.24,cz+1,.12,.12],[a,4.63,cz+1,.009,.009]],lacquer);
      }
      form([[cx,3.88,cz,2.42,1.57],[cx,4.04,cz,2.49,1.65],[cx,4.21,cz,2.18,1.52],[cx,4.54,cz,1.49,1.14],[cx,4.67,cz,.18,.22]],
        lacquer,(a,t,f)=>ink(lacquer,f+.48*cos(a*12)+(t>.77?.92:0)), 'roof',32);
      // The saddle blanket was put up to dry. Two short bars identify the keep's stock.
      pane(-4.72,.59,.163,1.03,1.02,61,62,(u,v)=>{
        if(v>58+3*sin(u*.36))return null;
        const mark=abs(u-31)<13&&abs(v-29)<9&&v%10<3;
        const fold=.38*cos(u*.48+v*.039)+.23*sin(u*.21);
        if(mark||v===53||u===4||u===56)return ink(oak,3.44+fold);
        return ink([0x0a060c,0x180c12,0x35131a,0x4f1821,0x772427,0x9c4028,0xc16e42],2.35+fold-.019*v);
      });
      // Tack hooks by the entrance. Each loop hangs under its own weight.
      for(const s of sides){
        beam(5.66*s,3.11,.98,.92,.16,.14,2.36);
        for(let i=0;i<3;i++){
          const p=[],x=s*(5.39+i*.29),d=.41+.19*hs(i,s);
          for(let j=0;j<=20;j++){
            const t=j*PI/10;
            p.push([x+.143*sin(t),3.14-d+d*cos(t),1.12+.047*cos(t)]);
          }
          limb(p,.027,.031,i===1?copper:hide);
          tube([x,3.16,1.04],[x,3.16,1.26],.058,.043,iron,.041);
        }
      }

      // The master's desk faces the water. The last account is pinned beneath the keys.
      beam(4.83,.94,-2.13,1.98,1.06,.18,2.32);
      for(const s of sides)post(4.83+s*.87,0,-2.13,.21,.57,.99,2);
      for(let i=0;i<4;i++)beam(5.33,1.18+i*.106,-2.13,.64,.52,.098,1.15+i*.36);
      for(const s of sides)face([4.39,1.15,-1.62],[s*.399,.056,0],[0,.215,-.69],42,61,(i,j)=>{
        if(i>38||j<3||j>58)return 0x451a14;
        const entry=j>11&&j%4===0&&i>3&&i<34&&hs(i,j)>.21;
        return ink(oak,4.64+.34*hs(i,j)-(entry?2.17:0)-(i===29?1.07:0));
      });
      // Casks and a shallow, tarred oak trough with a worn iron rim.
      function barrel(x,z,y,r){
        form([[x,0,z,.84*r,.84*r],[x,.11*y,z,.91*r,.91*r],[x,.48*y,z,r,r],[x,.93*y,z,.92*r,.92*r],[x,y,z,.87*r,.87*r]],oak,
          (a,t,f)=>abs(t-.22)<.034||abs(t-.82)<.044?ink(frost,f+.42):ink(oak,f+.44*cos(a*18)));
        face([x-r,y,z+r],[r*2,0,0],[0,0,-r*2],42,42,(i,j)=>hypot(i-21,j-21)<18?timber(i*2,j,1.4):null);
      }
      barrel(5.43,-.66,1.06,.53);barrel(5.69,.56,.96,.51);barrel(-5.11,1.71,1.13,.55);
      const X=3.56,Z=.26;
      for(const s of sides){
        beam(X,.24,Z+s*.48,2.48,.13,.51,1.44);
        beam(X,.749,Z+s*.48,2.61,.16,.093,2.34);
        post(X+s*1.19,.12,Z,.14,1.09,.71,1.82);
        post(X+s*.91,.02,Z,.18,1.2,.77,1.56);
      }
      const w=152,d=56,rgba=new Uint8Array(w*d*4),water=atlas.reserve(w,d,undefined,{rgba});
      atlas.faceRegion([X-1.11,.786,Z+.421],[2.22,0,0],[0,0,-.842],water,{id:'yard-water'});
      function lamp(x,y,z,ceiling){
        limb([[x,y+.57,z],[x,ceiling,z]],.024,.021,iron);
        form([[x,y,z,.11,.11],[x,y+.068,z,.182,.182],[x,y+.13,z,.132,.132],[x,y+.45,z,.127,.127],[x,y+.5,z,.194,.194],[x,y+.62,z,.047,.047]],oak,
          (a,t,f)=>t>.39&&t<.615&&abs(sin(a*4))>.19?ink(flameRamp,5.24+.67*cos(a*2)):ink(oak,f+.89));
        L([x,y+.27,z+.14],4.1,1.45);haze([x,y+.28,z],.94,.127,'#ec913b');
      }
      lamp(-2.21,2.51,.39,3.81);lamp(3.12,2.89,-1.69,5.91);lamp(-4.54,4.76,.01,5.91);
      lamp(5.23,3.63,2.62,6.12);
      L([.54,3.14,-5.87],6.5,.99);
      const fog=h.KIT.atmosphere.sphere({at:[.6,1.65,-7.44],radius:3.8,density:.037,color:'#6f979f'});
      h.fog.push(fog);
      for(let i=0;i<108;i++){
        const x=.44+(hs(i,1)-.5)*6,y=.59+hs(i,81)*5.4,z=-5.8+hs(i,71)*6.8;
        pane(x,y,z,.026,.026,1,1,()=>ink(frost,2.23+hs(i,51)*2.52),'chaff');
      }
      // Water answers a hoofbeat before the mare raises her head.
      // Cache the fixed spatial terms of the water shader.
      const fields=new Float32Array(w*d*6);
      for(let j=0;j<d;j++)for(let i=0;i<w;i++){
        const r=.58*hypot(i-51,j-32),l=j*.77+i*.046;
        fields.set([sin(r),cos(r),sin(l),cos(l),1.64*fall((i-38)/24,j/44),fall((j-22)/26,0)],6*(j*w+i));
      }
      let poses;
      h.shimmer=(sheet,ss,t,phase)=>{
        const beat=t%6,ripple=exp(-beat*.98),alarm=fall((beat-1.49)/.51,0);
        const breath=.5-.5*cos(beat*2*PI/3+.35*sin(beat*PI/3));
        const pulse=(at,width)=>fall((beat-at)/width,0);
        const lids=min(1,1.31*pulse(.84,.103)+1.4*pulse(4.23,.131));
        for(const patch of patches){
          const step=round(12*(patch.eye?lids:breath));
          if(step!==patch.last){ss.update(sheet,patch.rect,patch.frames[step]);patch.last=step;}
        }
        const left=.67*pulse(.54,.24)+.32*pulse(3.62,.45);
        const right=.51*pulse(1.13,.32)+.79*pulse(4.86,.24);
        const ca=cos(beat*11)*ripple,sa=sin(beat*11)*ripple,cl=cos(t*PI/3),sl=sin(t*PI/3);
        for(let j=0;j<d;j++)for(let i=0;i<w;i++){
          const k=(j*w+i)*6,wave=fields[k]*ca-fields[k+1]*sa;
          const v=1.02+.48*wave+.23*(fields[k+2]*cl+fields[k+3]*sl);
          const cold=ink(frost,v+fields[k+4]);
          const c=abs(i-94)>23?cold:mix(cold,ink(flameRamp,3.5+wave),fields[k+5]*fall((i-94+4*wave)/6,0));
          const n=(j*w+i)*4;rgba[n]=c>>16;rgba[n+1]=c>>8;rgba[n+2]=c;rgba[n+3]=255;
        }
        ss.update(sheet,water,{w,h:d,rgba});
        fog.density=phase===1?.067:.029;
        if(!poses){
          poses=[];
          for(const c of sheet.surfaceCharts){
            const tag=c.id.split('-')[0];
            if(!['mare','ear','eye','mane','chaff'].includes(tag))continue;
            for(let i=c.first;i<c.end;i++){
              const k=i*5,[x,y,z]=sheet.vertices.subarray(k,k+3);
              const lateral=.839*(x+3.87)-.544*(z-.21);
              const muzzle=fall((y-2.17)/.228,(z-.89)/.32);
              const chest=fall((y-1.83)/.52,(z+.74)/.78);
              poses.push({k,x,y,z,tag,q:c.first*.36,side:lateral<0?-1:1,
                rise:max(0,y-3.18),expand:.14*lateral*muzzle+.047*(x+4.14)*chest});
            }
          }
        }
        const v=sheet.vertices,angle=.065*alarm+.014*sl+.011*breath,sn=sin(angle),cs=cos(angle)-1;
        for(const p of poses){
          const {k,x,y,z,tag,q}=p;
          if(tag==='chaff'){v[k]=x+.22*sin(q+t*PI/3);v[k+1]=y+.15*cos(q+t*PI/3);continue;}
          const f=min(1,max(0,(z+.51)*1.4)),turn=phase===1?.154:0;
          const a=z-.17,b=y-3.04;
          const twitch=tag==='ear'?(p.side<0?left:right):0;
          const lean=p.rise*sin(twitch),lateral=p.side*lean+breath*p.expand;
          v[k]=x+f*(.038*sl+turn*a)+.839*lateral-.26*lean;
          v[k+1]=y+f*(a*sn+b*cs)-p.rise*(1-cos(twitch))+(tag==='mane'?.023*sin(t*PI/3+q):0);
          v[k+2]=z+f*(a*cs-b*sn)-.544*lateral-.41*lean;
        }
        if(poses.length)ss.markGeometryDirty(sheet,{first:poses[0].k/5,count:(poses.at(-1).k-poses[0].k)/5+1});
      };
    },
    forest(h){
      const {hs,atlas,pane,face,L,haze}=h;
      const {max,min,exp,round,sqrt}=Math;
      const clamp=x=>max(0,min(1,x)),g=x=>exp(-x*x);
      const blend=(a,b,k)=>{
        const t=clamp(k),s=1-t;
        return round((a>>16)*s+(b>>16)*t)<<16|round((a>>8&255)*s+(b>>8&255)*t)<<8|round((a&255)*s+(b&255)*t);
      };
      const ink=(r,k)=>r[max(0,min(r.length-1,floor(k)))];
      const pine=[0x03070b,0x080e10,0x101d20,0x192f2c,0x2a483b,0x456549,0x78905b,0xb6b979];
      const rock=[0x040810,0x10141e,0x192231,0x283644,0x45535b,0x72817e,0xa9b8a7,0xe3e0bb];
      const gold=[0x0d0b10,0x25191b,0x4c3021,0x865126,0xbc8040,0xffc460,0xffe6a0,0xfffcd3];
      let seed=2305,serial=0;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      // Raster brushes for pine needles, chipped stone and winter branches.
      function canvas(w,d){
        const data=new Int32Array(w*d).fill(-1);
        function dot(x,y,c){x=round(x);y=round(y);if(x>=0&&y>=0&&x<w&&y<d)data[x+y*w]=c;}
        function stroke(x,y,X,Y,r,R,c){
          const n=max(1,Math.ceil(max(abs(X-x),abs(Y-y))));
          for(let i=0;i<=n;i++){
            const t=i/n,b=r+(R-r)*t;
            for(let a=-floor(b);a<=floor(b);a++)for(let j=-floor(b);j<=floor(b);j++)
              if(a*a+j*j<=b*b)dot(x+(X-x)*t+a,y+(Y-y)*t+j,c);
          }
        }
        return {dot,stroke,paint:(x,y)=>data[x+y*w]<0?null:data[x+y*w],data};
      }
      function fir(p,x,y,H,c,lit){
        const w=H*(.07+.088*rand()),bend=(rand()-.5)*w;
        p.stroke(x,y,x+bend,y-H,H*.009,.3,c);
        for(let j=0;j<52;j++){
          const t=rand()*.93,s=rand()<.5?-1:1,a=x+bend*(1-t),b=y-H*(1-t);
          const l=s*w*(.14+.93*t)*(.44+.68*rand()),h=abs(l)*(.23+.82*rand());
          p.stroke(a,b,a+l,b+h,H*.006,0,c);
          for(let k=0;k<15;k++){
            const q=rand(),u=a+l*q,v=b+h*q;
            p.stroke(u,v,u+l*.32,v+h*.29+H*rand()*.052,H*.005,0,k%8?c:lit);
          }
        }
      }
      const sky=canvas(1024,432);
      for(let y=0;y<432;y++)for(let x=0;x<1024;x++){
        const f=.42*sin(x*.034+y*.021)+.24*sin(x*.053-y*.051)+.12*sin(y*.16+x*.037);
        const v=clamp(.19+.76*g((y-304)/128)+.09*f+.033*rand());
        sky.dot(x,y,blend(0x160f26,0x71948e,v*(.66+.32*g((x-611)/132))));
      }
      // Distant ochre light is occluded by both ridgelines.
      for(let y=0;y<432;y++)for(let x=0;x<1024;x++){
        const d=hypot(x-585,y-304),n=hs(x,y);
        const e=sky.data[x+1024*y],glow=g(d/83);
        sky.dot(x,y,d<47?blend(0x885429,0xd1a657,.32+.44*n+.17*cos(y*.24+x*.08)):blend(blend(e,0x21172c,.59),0xa46133,glow*.74));
      }
      for(let k=0;k<3;k++)for(let i=0;i<78;i++){
        const x=rand()*1024,H=47+rand()*123+k*13;
        fir(sky,x,410+15*rand()-abs(x-614)*.144+16*sin(x*.024),H,[0x3c545f,0x243b49,0x142530][k],[0x435c68,0x2d4550,0x1b2c33][k]);
      }
      pane(0,-2,-34,79,33,1024,432,sky.paint);
      for(let k=0;k<2;k++){
        const p=canvas(896,384);
        for(let i=0;i<36;i++){
          const x=rand()*896;
          if(x>452&&x<633)continue;
          fir(p,x,389,166+rand()*278,k?0x0c1a21:0x1d313e,k?0x192c30:0x263e48);
        }
        pane(0,-.7,-26+k*6,59-k*10,24-k*3,896,384,p.paint);
      }
      const savedSeed=seed,bank=canvas(704,132);
      for(let x=0;x<704;x++){
        const y=95+9*sin(x*.047)+4*sin(.141*x);
        bank.stroke(x,y,x,132,1,1,0x0b191f);
        if(x%4===0)fir(bank,x,y+11,16+rand()*67,0x0e1e25,0x182b31);
      }
      pane(4,-.92,-19.94,36,6.6,704,132,bank.paint);
      seed=savedSeed;
      const edge=x=>-3.23-12/(1+exp((x+.4)*2.1))+.41*sin(2*x)+.13*sin(5*x);
      const path=z=>-1.42+.32*z+1.25*sin(z*.53+.33);
      face([-20,.018,10],[40,0,0],[0,0,-36],1024,896,(u,v)=>{
        const x=u/25.6-20,z=-26+v*36/896,n=hs(u,v),b=z-edge(x);
        if(b<-.12*n)return null;
        const w=x-path(z),a=abs(w+.08*sin(v*.14)+.13*sin(u*.12+v*.046)),l=hs(floor(u/4),floor(v/3));
        const pool=g((w-.18)/1.52)*(.63+.38*sin(z*1.35))+.27*g((x+3)/2);
        if(a<1.24+.38*l+.26*sin(v*.06)){
          const crack=abs(sin(v*.22+sin(u*.064)+.2*l));
          const gleam=sin(x*14+z*2)+sin(z*15+x*.64)+.4*l;
          if(gleam>1.3&&crack>.43)return blend(0x151c24,0x658474,clamp(pool*.73+n*.21));
          const moss=g((z+4.6)/2.8)*.62+g((z-2)/2)*.24;
          const lit=blend(0x344055,0x499c7c,moss);
          const base=blend(0x080a12,lit,clamp(.11+l*.16+pool*.42+n*.11-(crack<.23?.24:0)));
          const wake=g((x+2.77+.16*sin(z*5))/.68)*g((z+3.46)/2.48);
          return blend(base,0x56bda1,wake*(.48*l+.19*n));
        }
        if(b<.32)return ink(rock,n+1.4+l);
        const light=.24+.57*g((x+3)/1.52)*g((z+.46)/2)+.32*g((x-2.6)/1.8);
        const litter=sin(u*.064+v*.21)+sin(v*.056-u*.32);
        if(n>.942&&litter>.41)return blend(0x20161a,0x936137,l*light);
        const glow=g((x+2.79)/.78)*g((z+3.26)/2.6);
        return blend(blend(0x04080d,0x33452f,light*clamp(.31*l+.39*n+.2*litter+.2)),0x4ca078,glow*(.21+.34*l));
      });
      // Swept bark surfaces follow a local cross-section along each root.
      // The fissures split around old knots. Grazing light picks out one lip
      // of the crack; the other side stays wet and almost black.
      const skins=[];
      function rind(key,w,H,side,warm){
        const knots=Array.from({length:13},(_,j)=>[hs(j,key)*w,hs(key,j)*H,4+hs(j,key,4)*10]);
        return atlas.reserve(w,H,(u,v)=>{
          const a=u/w*2*PI,n=hs(u,v,key),y=v/H;
          let b=u+3.1*sin(v*.036+key+u*.068)+1.2*sin(v*.077+u*.14)+.46*sin(v*.41+u*.32);
          let knot=0;
          for(const [x,z,r] of knots){
            if(abs(v-z)>r*3.4||abs(x-u)>r*2)continue;
            const d=hypot(u-x,(v-z)*.53)/r;
            b+=.8*(u-x)*g(d*.81);
            knot+=g(d)*(.87*cos(d*19)-1.22*g(d*4));
          }
          const split=sin(b*.63+sin(b*.17+v*.025)+.16*n);
          const cut=.55*sin(b*1.35+v*.011)+.34*sin(b*2.7)+.42*n;
          const ridge=.71*split+cut*.71+knot;
          const moon=max(0,cos(a-(side>0?4.7:1.75)))**3;
          const shaft=.16+.72*g((y-.24+.08*sin(a*2+key))/.14)+.46*g((y-.073)/.055);
          const moss=sin(b*.17+v*.055)+.62*cos(b*.26-v*.081)+.37*sin(v*.33+u*.14)+n;
          const base=clamp(.19+.17*ridge+.53*moon*shaft-.19*g((split+.88)/.14));
          let col=blend(0x03050a,0x293339,base);
          if(moss>1.16+.4*y)col=blend(col,0x456433,clamp((moss-.88)*.54)*(.31+base));
          if(moss>2.16&&n>.76)col=blend(col,0x94a569,.21+.36*moon);
          const wash=warm*g((y-.128)/.043)*g((a-3.1)/.96);
          col=blend(col,0xcb762e,wash*max(0,.24+.19*ridge));
          return blend(col,0x61ae90,moon*shaft*max(0,.094+.186*ridge));
        });
      }
      for(let i=0;i<6;i++)skins.push(rind(i,128,288,i%2?1:-1,0));
      const giants=[rind(11,272,832,-1,1),rind(17,272,832,1,0),rind(15,272,832,1,.71)];
      function sweep(rows,tex,N=10,tag='wood'){
        const points=[],uvs=[],triangles=[];
        rows.forEach(([x,y,z,r],i)=>{
          const a=rows[max(0,i-1)],b=rows[min(rows.length-1,i+1)];
          let X=b[0]-a[0],Y=b[1]-a[1],Z=b[2]-a[2];
          const D=hypot(X,Y,Z)||1,H=hypot(X,Y)||1;
          for(let j=0;j<=N;j++){
            const t=j/N*PI*2,k=points.length/3,s=r*sin(t),c=r*cos(t);
            points.push(x+s*Y/H+c*X*Z/(H*D),y-s*X/H+c*Y*Z/(H*D),z-c*H/D);
            uvs.push(j/N,i/(rows.length-1));
            if(i&&j)triangles.push(k-N-2,k-N-1,k,k-N-2,k,k-1);
          }
        });
        atlas.meshRegion({points,uvs,triangles},tex,{id:tag+'-'+serial++});
      }
      const twig=atlas.reserve(8,28,(u,v)=>u<4?0x070b10:0x121c1d);
      function trunk(x,z,r,d,lean,key){
        const skin=skins[key%6],rows=[];
        const distant=z<-10;
        for(let i=0;i<=10;i++){
          const t=i/10;
          rows.push([x+t*lean+r*.33*sin(8*t+key),t*d-.18,z+.19*sin(key+t*7),r*(1.07-.67*t+(i===0?.73:0))]);
        }
        sweep(rows,z<-9?skin:giants[x< -7?1:x<0?0:x<2?2:1],z<-9?12:22);
        for(let i=0;i<7;i++){
          const a=rand()*6.28,dx=cos(a)*r,dz=sin(a)*r;
          if(x>-.3&&z<-2&&(z+dz*4<edge(x+dx*4)||z+dz*2<edge(x+dx*2)))continue;
          if(distant)continue;
          sweep([[x,1.76*r,z,r*.55],[x+dx,.65*r,z+dz,r*.48],[x+dx*2,.24*r,z+2*dz,r*.29],[x+dx*3.1,.19*r,z+dz*2.8,r*.16],[x+dx*4,0,z+dz*4,.014]],skin,7);
        }
        for(let i=0;i<9;i++){
          const [a,b,c]=rows[3+i%7],s=i%2?1:-1,l=s*(1.1+rand()*3.4),h=.41+rand()*1.7;
          // Sample all branch tips before LOD selection to keep the seeded grove stable.
          const tips=[rand(),rand(),rand()];
          if(distant&&i>=4)continue;
          sweep([[a,b,c,.36*r],[a+l*.38,b+h*.78,c-.13,.22*r],[a+l*.72,b+h*.81,c,.124*r],[a+l,b+h,c+.24,.018]],skin,7);
          for(let j=0;j<3;j++){
            if(distant)break;
            const X=a+l*(.44+j*.14),Y=b+h*.81;
            sweep([[X,Y,c,.065],[X+l*.076,Y+.54,c,.032],[X+l*.23,Y+.84+tips[j],c,.005]],twig,4);
          }
        }
      }
      for(let i=0;i<23;i++){
        const x=-19+rand()*18,z=-10-rand()*12;
        if(abs(x-path(z))>1.5)trunk(x,z,.17+rand()*.42,13+rand()*10,rand()*3-1.5,i);
      }
      for(const row of [[-8,-4,1,16,2,1],[-6.3,1.5,.87,13,.4,4],[-4.74,-3.3,1.03,13,1.05,2],[.16,-5.27,.91,14,-1.69,3],[7.38,-2.61,1.16,15,-2,4],[5.83,2.09,.73,15,.47,1],[-3.2,-9.6,.59,15,2,2],[10,-9,1,19,-1,0]])trunk(...row);
      // A living vault over the old funeral road.
      for(let k=0;k<5;k++)for(const s of sides){
        const z=-3.9-k*.19,dx=rand()*.52;
        sweep([[-2.44+s*(2.08+dx),.12,z,.36],[-2.44+s*2.38,2.6,z,.41],[-2.44+s*1.88,4.24+dx,z,.311],[-2.44+s*.89,5.02+dx,z,.24],[-2.44-s*.22,5.81+dx,z,.113],[-2.44-s*.69,7,z,.029]],skins[(k+3)%6],10);
      }
      // The wake is visible only in the cold light beyond the rowan.
      // Layers sit at different depths so parallax breaks the procession.
      // The grove beyond the last graves: cold backlight broken by stems,
      // with the brightest part below the canopy, just behind the shrouds.
      const thicket=canvas(492,392);
      for(let j=0;j<392;j++)for(let i=0;i<492;i++){
        const x=i-252,y=j-319,n=hs(i,j);
        const shaft=sin(.18*i+.023*j)+sin(.057*i+.014*j)+.42*sin(.36*i+.06*j);
        const pool=g(x/132)*g(y/146);
        const f=.24+.36*g(x/211)+.24*shaft+sin(j*.32+.21*sin(i*.21))*.047;
        const deep=blend(0x040913,0x126255,pool*(.54+f*.42)+n*.038);
        thicket.dot(i,j,blend(deep,0x8cdfab,g(x/72)*g(y/104)*(.65+.25*f)+.09*pool));
      }
      for(let i=0;i<53;i++){
        const x=hs(i,33)*488,y=319+hs(i,77)*72,k=hs(i,71);
        const tint=blend(0x08131b,0x29605b,k*.8);
        let a=x,b=y;
        for(let l=0;l<11;l++){
          const u=a+hs(i,l)*19-9,v=b-40;
          thicket.stroke(a,b,u,v,3.54-k*3,3.04-k*3,tint);
          thicket.stroke(u,v,u+hs(l,i)*39-19,v-29,1,0,tint);
          a=u;b=v;
        }
      }
      pane(-4.37,-.38,-12.37,8.46,8.76,378,392,(u,v)=>{
        const bank=331+5*sin(v*.036)+2*sin(v*.19)+12*g((v-365)/36);
        if(u>bank||v>376+3*sin(u*.09))return null;
        return blend(thicket.paint(u,v),0x07121b,clamp((u-288)/43)*.94);
      });
      sweep([[-1.28,-.06,-12.21,.53],[-1.33,1.32,-12.21,.31],[-1.17,4.18,-12.21,.26],[-1.31,9,-12.21,.15]],skins[1],9);
      const vapor=[];
      for(let i=0;i<2;i++){
        const f=h.KIT.atmosphere.sphere({at:[-2.65,.66,-7-i*1.17],radius:2.15+i*.17,density:.031,color:'#299579'});
        vapor.push(f);h.fog.push(f);
      }
      // Shared fine rootlets catch the blue light on the inside of the vault.
      for(let j=0;j<8;j++){
        const silk=canvas(96,180);
        for(let i=0;i<16;i++){
          let x=hs(i,j)*86,y=0;
          const d=42+hs(j,i,3)*132;
          for(let k=0;k<10;k++){
            const a=x+sin(k*.94+i)*3.1,b=y+d/10;
            silk.stroke(x,y,a,b,.6,0,ink(pine,1+hs(i,k,j)*3.1));
            if(k>4&&hs(k,j,i)>.64)silk.stroke(a,b,a+1,b+3,1,0,k>7?0x83a983:0x325245);
            x=a;y=b;
          }
        }
        const x=-4.22+j*.478,H=.42+.81*hs(j,19);
        pane(x,4.51+1.01*cos((x+2.52)*1.12)-H,-3.78,.74,H*1.31,96,180,silk.paint);
      }
      // Moss-covered bracket fungi on the wet side of the nearest trunks.
      const caps=[];
      for(let i=0;i<4;i++)caps.push(atlas.reserve(74,38,(u,v)=>{
        const x=(u-37)/35,y=(v-18)/13,n=hs(u,v);
        const r=hypot(x,y+.22*sin(x*4+i));
        if(r>.94+.043*n)return null;
        if(y>.28)return blend(0x091012,0x5e4937,.33+.17*sin(34*x)+.27*n);
        return blend(0x1e1b19,0xc3aa6b,.22+.16*sin(r*21)+.16*n+(r>.84?.46:0));
      }));
      for(const [x,y,z,sign] of [[-4.16,.78,-2.37,1],[-5.66,1.05,2.1,1],[5.44,.71,2.68,-1],[.64,.67,-4.56,1]]){
        for(let i=0;i<9;i++){
          const r=.14+.36*hs(i,x);
          atlas.faceRegion([x+sign*.092*sin(i)-r*.43,y+.112*i,z+.04*cos(i)],[r,r*.19*sin(i*3),0],[0,r*.39,0],caps[i%4],{id:'conk-'+serial++});
        }
      }
      // Shielded beeswax lights. The iron housing is also visible from the path.
      const wick=atlas.reserve(44,76,(i,j)=>{
        const x=abs(i-22),n=hs(i,j);
        if(j<13){if(x>2)return null;return 0x54432a;}
        if(j<29){if(x>(j-11)*1.17)return null;return ink(gold,1.43+n+1.6*g((x-8)/2));}
        if(x>17||j>71)return null;
        if(j<33||j>62||x>14||abs(x-10)<1.5)return ink(gold,1.6+n+1.12*g((j-62)/2));
        const l=g(x/6)*g((j-49)/13);
        return ink(gold,3.8+l*4.2+n-.067*x);
      });
      function vigil(x,y,z,r){
        atlas.faceRegion([x-r*.29,y,z],[r*.58,0,0],[0,r,0],wick,{id:'vigil-'+serial++});
        if(r>.5)haze([x,y+.39*r,z+.13],r*.73,.084,'#d88740');
        L([x,y+.42*r,z+.14],1.7,.73);
      }
      // Hollow trunks carry the same tally as the parish register. Amber
      // votives burn below the wax seals; the names appear on reading it.
      for(const [x,y,z,w] of [[-4.58,1.08,-2.16,1.22],[-.04,1.54,-4.23,.84],[-6.06,.87,2.38,1.25]]){
        pane(x,y,z,w,2*w,96,192,(u,v)=>{
          const a=(u-48)/41,b=(v-90)/85,n=hs(u,v);
          const f=abs(a+.088*sin(b*6)+.02*sin(v*.41)),r=f+.78*abs(b)**1.39;
          if(r>.94+.055*n||v>175)return null;
          if(r>.52){
            const ridge=sin(48*r+4.6*sin(b*5)+n*2)+.46*cos(98*r);
            return ink(pine,1.4+ridge+.7*n+.97*g((r-.61)/.046));
          }
          if(v<79&&v>46&&abs(f-.18)<.11&&abs(b+.27-.16*f)<.013)return 0x423626;
          return ink(gold,.17+3.45*g(f/.42)*g((b-.29)/.28)+n*.7);
        });
        vigil(x,y+w*.39,z+.067,w*.64);
        pane(x,y+w*.95,z+.035,w*.44,w*.255,54,30,(u,v)=>{
          if(v<2||v>27||u<2||u>51)return null;
          if(v%6===0&&u>6&&u<46&&hs(u,v)>.18)return 0xf3d694;
          return ink(gold,1.64+hs(u,v));
        },'mended');
      }
      // Black fir boughs, ragged hanging lichen, and a second line of
      // processional lights to lead the eye through the arch.
      const sprays=[];
      for(let k=0;k<6;k++){
        const p=canvas(180,120);
        for(let i=0;i<26;i++){
          const x=rand()*174,y=rand()*39,d=18+rand()*65;
          const c=ink(pine,.5+rand()*2.2);
          p.stroke(x,y,x-21,y+d,2,0,c);
          for(let j=0;j<21;j++){
            const t=rand(),u=x-t*21,v=y+d*t;
            p.stroke(u,v,u-12+rand()*19,v+rand()*20,1,0,j%8?c:0x233d30);
          }
          if(i%3===0)p.stroke(x,y,x-5,y+rand()*113,.7,0,0x263628);
        }
        sprays.push(atlas.reserve(180,120,p.paint));
      }
      for(let i=0;i<68;i++){
        const x=rand()*23-11,z=rand()*10-8,w=1+rand()*3.8;
        const y=4.47+rand()*2.7+(x>1&&x<5?1.27:0);
        atlas.faceRegion([x-w/2,y,z],[w,.41*sin(i),.3],[0,w*.71,0],sprays[i%6],{id:'needles-'+i});
      }
      for(let i=0;i<13;i++){
        const z=-3.1-i*.71,x=path(z)+1.44*(i%2?1:-1),y=.61+rand()*.45;
        sweep([[x,0,z,.092],[x+.07,y,z,.046]],skins[1],6);
        vigil(x+.07,y-.06,z,.37);
      }
      // Paired pinnae, low broad-leaved rosettes, and drooping foxgloves.
      const plants=[],botanySeed=seed;
      for(let k=0;k<12;k++){
        const p=canvas(152,144),fern=k<5,flowers=k>=9;
        function blade(x,y,X,Y,r,lit){
          const l=max(1,hypot(X-x,Y-y)),dx=(Y-y)/l,dy=(x-X)/l;
          for(let j=0;j<=l;j++){
            const t=j/l,b=r*sin(PI*t)**.73,u=x+t*(X-x),v=y+t*(Y-y)-r*sin(PI*t)*.46;
            for(let f=-floor(b);f<=floor(b);f++){
              const shade=lit+(f>0?.83:0)+(f===0?.97:0)+t*.72+rand()*.45;
              p.dot(u+dx*f,v+dy*f,ink([0x040a10,0x071518,0x112725,0x224032,0x3c6041,0x688050,0x9ca76b],shade));
            }
          }
        }
        for(let i=0;i<(fern?8:15);i++){
          const a=(rand()-.5)*2.87,H=(fern?69:33)+rand()*41,x=72+rand()*12;
          const X=x+sin(a)*min(H,68),Y=143-H*(1-.64*abs(a));
          if(!fern){blade(x,144,X,Y,5+rand()*9,.45+rand()*1.8);continue;}
          let A=x,B=143;
          for(let j=1;j<=16;j++){
            const t=j/16,u=x+(X-x)*t,v=143+(Y-143)*t-24*sin(t*PI)*abs(a);
            const dx=u-A,dy=v-B,D=max(1,hypot(dx,dy));
            p.stroke(A,B,u,v,.5,0,0x405335);
            for(const s of sides){
              const r=sin(t*PI)**.65*(10+rand()*6);
              blade(u,v,u+r*(.61*dx-s*dy)/D,v+r*(.61*dy+s*dx)/D,1.96-t,.35+t*1.84+.57*rand());
            }
            A=u;B=v;
          }
        }
        if(flowers)for(let i=0;i<3;i++){
          const x=48+rand()*62,H=83+rand()*52,bend=rand()*41-20;
          for(let j=0;j<20;j++){
            const t=j/20,u=x+bend*t*t,v=142-H*t,s=j%2?1:-1;
            p.stroke(u,v,x+bend*(t+.05)**2,v-H*.05,.8,0,0x486245);
            if(j<10)continue;
            const w=4.8-3.35*(t-.5),h=2*w+2;
            for(let b=0;b<h;b++)for(let a=-4;a<=4;a++){
              if(abs(a)>w*(.57+.42*b/h))continue;
              const light=.37+.37*cos(a*.73)+.21*rand()-.44*(b>h-2);
              p.dot(u+s*(4+b*.38)+a,v+b,blend(0x261731,k===11?0xa9d6c2:0xb39ac8,light));
            }
          }
        }
        plants.push(atlas.reserve(152,144,p.paint));
      }
      seed=botanySeed;
      for(let j=0;j<390;j++){
        const x=rand()*22-11,z=rand()*20-14;
        if(z<edge(x)||abs(x-path(z))<1.37||z>-.5&&abs(x)<3.15)continue;
        const w=.41+rand()*1.08;
        atlas.faceRegion([x-w*.5,.014,z],[w,0,.33*sin(j)],[0,w*.81,0],plants[j%12],{id:'frond-'+j});
      }
      for(let i=0;i<46;i++){
        const s=i%2?1:-1,z=1.6+rand()*4.1,x=s*(2.25+rand()*3.84),w=.52+rand()*.99;
        atlas.faceRegion([x-w*.5,.014,z],[w,0,.34*sin(i)],[0,w*.71,0],plants[(i*5)%11],{id:'fringe-'+i});
      }
      // Rowan: crimson fruit and old strips of votive linen.
      const crimson=atlas.reserve(12,40,(i,j)=>ink([0x280f19,0x581622,0x942930,0xc45c38],1.3+sin(i*.28+j*.15)+hs(i,j)));
      for(let k=0;k<17;k++){
        const x=-4.61+rand()*4.1,z=-3.37-rand()*.43,y=4.46+1.1*cos((x+2.56)*.91)+rand()*.44;
        const l=.21+rand()*.92;
        sweep([[x,y+.26,z,.026],[x-.03,y-.12,z,.051],[x+.07,y-l*.69,z,.038],[x-.038,y-l,z,.008]],crimson,5);
      }
      for(let k=0;k<9;k++){
        const p=canvas(132,100);
        for(let i=0;i<26;i++){
          const x=rand()*123,y=rand()*67;
          p.stroke(x,y,x+13,y+6,1,0,ink(pine,2+rand()*4));
          if(i%4===0)for(let j=0;j<14;j++){
            const a=x+rand()*16,b=y+rand()*11;
            p.stroke(a,b,a,b+2,2,1,0x7d1b27);p.dot(a,b,0xed7441);
          }
        }
        pane(-5.3+rand()*2.3,2.91+rand()*1.62,-2.06-rand(),1.82,1.41,132,100,p.paint);
      }
      let seal,sealStep=-1;
      const pulses=[];
      // Rain-worn markers along the path and the half-buried parish seal.
      for(let j=0;j<19;j++){
        const z=j===0?-.92:-2.1-rand()*12,x=j===0?-3.12:path(z)+(j%2?1:-1)*(1.57+rand()*.94),H=j===0?1.69:.38+rand()*.96;
        if(z<edge(x))continue;
        const w=H*.55;
        sweep([[x,0,z,w*.64],[x,H*.72,z,w*.49],[x+.04,H*.89,z,w*.41],[x,H,z,w*.08]],skins[2],8);
        const etch=(i,v,lit)=>{
          const a=abs(i-35),n=hs(i,v);
          if(v<4+a*.79+n*3||a>29+v*.046)return null;
          const glyph=(abs(a-9-5*sin((v-54)*.054))<1.25&&v>49&&v<83||abs(hypot(a,v-68)-22)<1.07||abs(v-83)<1&&a<17);
          if(glyph||a<2&&v>25&&v<104)return j?0x0b161a:blend(0x35685d,0xc0ffcb,lit);
          const ore=ink(rock,1.41+1.58*n+.52*cos(i*.26+v*.14)+(a>26?.94:0));
          return j?ore:blend(ore,0x54c293,g((hypot(a,v-68)-21)/9)*lit*.74);
        };
        const tablet=atlas.reserve(70,128,(u,v)=>etch(u,v,.44));
        atlas.faceRegion([x-w/2,.04,z+w*.62],[w,0,0],[0,H,0],tablet,{id:'tablet-'+j});
        if(!j){
          seal=tablet;
          for(let l=0;l<=20;l++){
            const rgba=new Uint8Array(70*128*4);
            for(let v=0,k=0;v<128;v++)for(let u=0;u<70;u++){
              const c=etch(u,v,l/20);
              rgba[k++]=c>>16;rgba[k++]=c>>8;rgba[k++]=c;rgba[k++]=c===null?0:255;
            }
            pulses.push({w:70,h:128,rgba});
          }
        }
      }
      // Rushes, slate and the warm weathercock left by the flood.
      for(let i=0;i<80;i++){
        const x=1.14+hs(i,92)*6.45,z=edge(x),r=.064+hs(i,4)*.24;
        h.ball(x,.006,z,r,r*.49,r*.72,mat(0,1,2,3),.084);
        if(abs(x-3.1)<1.07)continue;
        for(let j=0;j<4;j++){
          const a=x+.18*hs(i,j),b=z-.15*hs(j,i),y=.21+.59*hs(j,i,9);
          sweep([[a,0,b,.014],[a-.063,y*.63,b,.012],[a-.096,y,b+.09,.003]],skins[1],4);
        }
      }
      const vane=canvas(88,72);
      vane.stroke(45,28,40,70,2,1,0xb28b46);
      vane.stroke(8,39,81,46,2,1,0xb28b46);
      vane.stroke(7,39,19,32,1,2,0xd7b16a);vane.stroke(7,39,19,47,1,2,0xd7b16a);
      vane.stroke(56,34,41,23,9,10,0x846532);vane.stroke(40,22,35,10,7,5,0xa58641);
      vane.stroke(35,10,23,13,3,0,0xe3bd6e);
      for(let j=0;j<5;j++)vane.stroke(55,33,67+j*3,11+j*5,4,0,0xb89958);
      pane(1.67,.04,-3.14,.66,.54,88,72,vane.paint);
      // Suspended bronze and a boatman's punt just off the bank.
      for(let i=0;i<38;i++){
        const x=hs(i,28)*3.49,y=4.26+min(1,x*.73)*.51,z=-5.89;
        if(x>1.18&&x<2.77)continue;
        const d=.29+1.91*hs(i,77);
        sweep([[x,y,z,.043],[x-.059,y-d*.5,z-.08,.028],[x+.017,y-d,z,.003]],skins[1],5);
      }
      const bronze=atlas.reserve(144,112,(i,j)=>{
        const u=i/144,c=cos(u*2*PI-2.24),n=hs(i,j);
        const line=abs(j-31)<2||abs(j-86)<2||abs(j-99)<2||abs(j-52-12*cos(i*.53))<1.6;
        if(j>100)return ink(pine,1.3+c+n);
        if(abs(i-59+sin(j*.32)*1.4+(j-74)*.21)<1.07&&j>45)return 0x040608;
        if(abs(i-62-4*sin(j*.26))<1.7&&j>64)return 0x0a1013;
        return ink(sin(i*.23+j*.06)+n>1.48?pine:gold,1.16+1.47*c+n+(line?1.09:0));
      });
      sweep([[0,3.8,-5.24,.49],[.94,4.35,-5.69,.36],[1.84,4.67,-5.75,.26],[2.88,4.72,-5.76,.165],[3.58,5.15,-5.84,.016]],skins[4]);
      sweep([[2.12,4.68,-5.73,.062],[2.12,4.36,-5.73,.073],[2.12,4.27,-5.73,.29],[2.12,4.14,-5.73,.374],[2.12,3.73,-5.73,.44],[2.12,3.48,-5.73,.58],[2.12,3.42,-5.73,.65],[2.12,3.36,-5.73,.64]].map(([x,y,z,r])=>[x,y>4.4?y:4.45+(y-4.45)*1.58,z,r*1.72]),bronze,32,'bronze');
      sweep([[2.12,2.95,-5.73,.051],[2.12,2.64,-5.73,.097],[2.12,2.56,-5.73,.063]],bronze,9,'striker');
      sweep([[2.12,2.59,-5.73,.021],[2.26,2,-5.7,.023],[2.78,1.04,-5.63,.023]],bronze,6,'rope');
      for(const s of sides){
        const o=[];
        for(let i=0;i<=12;i++){
          const f=i/6-1;
          o.push([3.29+1.71*f,.27+.21*f*f,-5.73+s*.49*(1-f*f),.082]);
        }
        sweep(o,skins[3],8);
      }
      pane(3.29,-.06,-5.36,3.44,.63,192,42,(i,j)=>{
        const u=abs(i/96-1);
        if(j<17-12*u*u||j>44-u**8*36)return null;
        return ink(gold,j%7===0?2.45:.73+.65*sin(i*.09+j)+hs(i,j));
      });
      const hood=atlas.reserve(56,74,(i,j)=>ink(rock,.92+1.43*sin(i*.113)+.61*sin(i*.57+j*.053)+hs(i,j)*.56));
      sweep([[3.46,.17,-5.58,.46],[3.37,.67,-5.66,.31],[3.24,1.04,-5.69,.269],[3.19,1.18,-5.64,.15],[3.16,1.33,-5.61,.189],[3.17,1.49,-5.62,.136],[3.28,1.57,-5.73,.012]],hood,14);
      sweep([[3.23,1.08,-5.57,.14],[3.04,.81,-5.43,.107],[2.78,1.04,-5.63,.071]],hood,8,'sleeve');
      pane(3.01,1.16,-5.51,.18,.27,20,30,(i,j)=>hypot(i-10,j*.68-9)<9?0x040608:null);
      // Flooded transept, vaulted windows and a slender, asymmetrical bell tower.
      function spire(x,z,w,H,n){
        const dark=atlas.reserve(96,168,(u,v)=>{
          const a=abs(u%24-12),b=v%52;
          if(b>9+a*1.6&&b<40&&a<6)return a<1||b%11<2||a>4?0x193236:n?0x829e86:0xdbad67;
          return ink(rock,1.32+hs(u,v)+.61*sin(u*.26)-(v%5===0?.58:0));
        });
        sweep([[x,-.4,z,w],[x,H*.51,z,w],[x,H*.53,z,1.06*w],[x,H*.56,z,.91*w],[x,H*.67,z,.9*w]],dark,8,'church');
        sweep([[x,H*.66,z,w*1.18],[x,H*.76,z,w*.63],[x,H*.92,z,w*.16],[x,H,z,.011]],skins[0],8,'church');
        for(const s of sides)sweep([[x+s*w*.79,H*.54,z,w*.17],[x+s*w*.79,H*.71,z,w*.14],[x+s*w*.79,H*.81,z,.006]],skins[4],6,'church');
      }
      for(const row of [[4.39,-16.3,1.39,8.36,0],[2.44,-15.27,.66,5.67,1],[7.38,-15.3,.67,6.14,1],[6.02,-18.54,1.05,7.26,1]])spire(...row);
      pane(5,-.35,-14.62,5.6,5.48,290,276,(u,v)=>{
        const a=abs(u-145),r=hypot(a,v-130),phi=Math.atan2(v-130,u-145);
        if(v<14+a*.96)return null;
        if(abs(v-14-a*.96)<6||a>126&&a%11<4)return ink(rock,2.6+hs(u,v));
        if(r<42)return r>37||abs(sin(phi*8))<.27||abs(r-19)<2?0x162831:ink(gold,3.86+hs(u,v)*2);
        if(v>157+a*1.34&&a<47){
          if(a>37||v<172+a*1.34)return ink(rock,1.81+1.4*cos(a)+hs(u,v));
          return a<1.6?0x94bba1:abs(v-234)<2||abs(v-252)<2?0x192a29:0x060e13;
        }
        if(a>68&&abs(a-93)<16&&v>155+abs(a-93)*1.76&&v<229)
          return a%9<3||v%23<3?0x0d1521:ink(gold,2.5+hs(u,v)*2);
        if(abs(a-59)<7||v%64<3)return ink(rock,1.69+hs(u,v)+sin(a*.74));
        return ink(rock,1.3+hs(u,v)+.46*sin(u*.21)-(v%6===0?.61:0));
      },'church');
      for(const s of sides){
        for(let i=0;i<4;i++){
          const x=5+s*(.93+i*.54),z=-14.27-.18*i,H=4.4-.54*i;
          sweep([[x,-.4,z,.17],[x,H*.61,z,.122],[x,H,z,.049],[x,H+.65,z,.008]],skins[1],6,'church');
        }
      }
      for(let i=0;i<31;i++){
        const x=2.43+rand()*5.13,y=4.91-abs(x-5)*1.03;
        sweep([[x,y,-14.53,.036],[x+.043,y-.32,-14.49,.034],[x-.03,y-.41-rand()*.72,-14.48,.006]],skins[4],5,'church');
      }
      // Ripples sample a vertical reflection rather than a fixed checker texture.
      const W=736,H=188,pixels=new Uint8Array(W*H*4);
      const lake=atlas.reserve(W,H,undefined,{rgba:pixels});
      atlas.faceRegion([-7,-.019,-2],[24,0,0],[0,0,-18],lake,{id:'lake'});
      face([-28,-.04,-1],[56,0,0],[0,0,-32],24,24,()=>0x09161c);
      const still=new Uint32Array(W*H),distort=new Float32Array(W*H);
      for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const k=j*W+i,n=hs(floor(i/6),j),x=i-352;
        const light=g(x/87)*(.27+.6*g((j-45)/70))*(.48+.38*hs(14,j)+.15*n);
        still[k]=blend(0x040d15,0x34615b,light+.071*n);
        distort[k]=sin(i*.086+3*j)+.47*sin(i*.27+j*7.81)+.62*hs(i,j);
      }
      const waterRows=new Uint8Array(H);
      for(let j=0;j<H;j++)waterRows[j]=hs(j,17)*21;
      const wake=[];
      // The shrouds are empty. Their hems trail back into the forest floor.
      for(let i=0;i<5;i++){
        const x=-2.79+(i%2?-1:1)*(.43+hs(i,28)*.71),z=-6.66-i*.89;
        const H=1.89+.44*hs(i,21),lean=i%2?.13:-.09;
        const shroud=atlas.reserve(146,216,(u,v)=>{
          const a=(u/146-.5)*PI*2,t=v/216,n=hs(u,v);
          const f=abs(a+.21*sin(7*t+i)+.048*sin(27*t));
          const brow=.063+.093*f*f,inside=t>brow&&t<.287-.105*f;
          if(inside&&f<1.01)return 0x020609;
          const fold=cos(10*a+2.2*sin(8*t+i)+.39*sin(13*t+3*a))+.49*sin(24*a+12*t);
          const rim=g((t-brow)/.012)*g(f/.98)+g((f-1.42)/.26)*.51;
          const thread=abs(t-.272-.11*cos(a))<.007&&f<1.64;
          if(thread)return blend(0x25382e,0x9ca486,n);
          if(t>.8+.087*sin(a*8+i)+.069*sin(a*21)+.046*n)return null;
          return blend(0x040913,0x679689,clamp(.17+.108*fold+.36*rim+.038*n-.13*t));
        });
        const rows=[[x+lean,H,z-.105,.014],[x+lean,H*.963,z,.124],[x+lean,H*.876,z+.044,.174],
          [x+lean,H*.811,z+.042,.169],[x,H*.773,z,.264],[x,H*.713,z,.318],
          [x,H*.61,z,.284],[x,H*.51,z,.247],[x,H*.39,z-.035,.256],[x,H*.21,z-.063,.31],
          [x,H*.083,z-.127,.407],[x,-.19,z-.36,.52]];
        sweep(rows,shroud,24,'mourner');
      }
      // A chain of pale fungal threads travels from the witnesses to the seal.
      const threads=[];
      const fiber=atlas.reserve(20,32,(i,j)=>blend(0x124137,0xb4f6c3,.37+.48*hs(i,j)+.3*cos(i*.31)));
      for(let i=0;i<13;i++){
        const x=-2.14+.42*sin(i*.88),z=-5.85+i*.49;
        const r=.119+.124*hs(i,2);
        for(let j=0;j<3;j++){
          const a=x+.18*sin(5*j+i),b=z+.09*cos(j);
          sweep([[a,.021,b,.022],[a+.04,r*.74,b-.013,.012],[a+.073,r,b,.014]],fiber,5,'glint');
          sweep([[a+.073,r+.041,b,.005],[a+.073,r,b,.039],[a+.073,r-.011,b,.042]],fiber,7,'glint');
        }
      }
      for(let i=0;i<52;i++){
        const x=rand()*14-7,z=-rand()*9,y=.48+rand()*4;
        pane(x,y,z,.013+rand()*.022,.022,2,2,()=>i%4?0x789165:0xffcb62,'mote');
      }
      const wet={x:lake.x+256,y:lake.y,width:224,height:H},ripples=new Uint8Array(224*H*4);
      const ghost=new Int32Array(W*H);
      for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const x=abs(i-369),b=j-69,r=hypot(x,b-21),k=j*W+i;
        const arch=x<36&&b>0&&b<58-x*.98;
        const spire=b>0&&(x<14*(1-b/86)||abs(x-39)<8*(1-b/48));
        if(arch||spire){
          let c=x%9<2?0x286453:0x0b382d;
          if(r<10&&r>2&&abs(sin(6*Math.atan2(x,b-21)))>.31||abs(x-24)<3&&b<21)c=0xc89942;
          ghost[k]=c;
        }
        const col=still[k];
        pixels[k*4]=col>>16;pixels[k*4+1]=col>>8;pixels[k*4+2]=col;pixels[k*4+3]=255;
      }
      function enchant(sheet,ss,t,rise){
        const beat=t*PI/4;
        const light=round(20*clamp(.39+.17*sin(beat*2)+.55*g((rise-.77)/.16)+.28*rise));
        if(sealStep!==light){ss.update(sheet,seal,pulses[light]);sealStep=light;}
        for(let j=0;j<vapor.length;j++){
          const f=vapor[j];
          f.at[0]=-2.77+.39*sin(beat+j);
          f.at[1]=-1.68+.21*sin(beat*2+j);
          f.density=.031+.009*sin(beat+j)+rise*.015;
        }
        if(!wake.length)for(const c of sheet.surfaceCharts){
          if(c.id.startsWith('mourner-'))wake.push({c,rest:sheet.vertices.slice(c.first*5,c.end*5)});
          if(c.id.startsWith('glint-'))threads.push({c,rest:sheet.vertices.slice(c.first*5,c.end*5)});
        }
        wake.forEach(({c,rest},i)=>{
          const step=sin(beat+i*.88),away=clamp(rise*1.62-i*.14);
          for(let k=c.first;k<c.end;k++){
            const n=5*(k-c.first);
            sheet.vertices[k*5]=rest[n]+.105*sin(beat*2+rest[n+1]*3+i)*g(rest[n+1]/.78)+step*.088+rest[n+1]*.015*sin(beat*2+i)+(i%2?-1:1)*away*.67;
            sheet.vertices[k*5+1]=rest[n+1]+.051*cos(beat*2+i)-2.96*away*away;
            sheet.vertices[k*5+2]=rest[n+2]+.21*step;
          }
        });
        threads.forEach(({c,rest},i)=>{
          const open=g((rise*17-floor(i/6)-1)/2.8);
          const lift=.034+.042*sin(beat*2-i*.23)+open*.14;
          for(let k=c.first;k<c.end;k++)sheet.vertices[k*5+1]=rest[(k-c.first)*5+1]*(.64+lift*5);
        });
      }
      let motes;
      h.shimmer=(sheet,ss,t,state,rise=0)=>{
        enchant(sheet,ss,t,rise);
        if(!motes)ss.update(sheet,lake,{w:W,h:H,rgba:pixels});
        for(let j=0;j<H;j++){
          const shift=sin(j*3+t*PI/2)*6+sin(j*7-t*PI)*3+waterRows[j]-11;
          const flick=cos(j*.73+t*PI);
          for(let i=256;i<480;i++){
            const k=j*W+i,x=i-365+shift+distort[k]*4;
            const omen=ghost[k+round(shift*.23+distort[k]*1.6)];
            let col=omen?blend(still[k],omen,(1-rise)*(.62+.19*flick)):still[k];
            if(abs(x)<rise*69&&j>56){
              col=blend(col,0x050a11,.63);
              if(abs(x)<10+4*flick&&waterRows[j]>11&&j<134)
                col=blend(0x17342f,0xddae61,.34+.21*flick);
            }
            if(abs(x)<49&&distort[k]+flick>2.42)col=0x5c887b;
            if(rise>.08&&rise<.98&&abs(hypot(x*.28,j-59)-rise*75)<1.2&&distort[k]>.04)col=0x739692;
            const n=(j*224+i-256)*4;
            ripples[n]=col>>16;ripples[n+1]=col>>8;ripples[n+2]=col;ripples[n+3]=255;
          }
        }
        ss.update(sheet,wet,{w:224,h:H,rgba:ripples});
        if(!motes)motes=sheet.surfaceCharts.filter(c=>c.id.startsWith('mote-')).map(c=>({c,v:sheet.vertices.slice(c.first*5,c.end*5)}));
        motes.forEach(({c,v},i)=>{
          for(let k=c.first;k<c.end;k++){
            const q=5*(k-c.first);
            sheet.vertices[k*5]=v[q]+.23*sin(i+t*PI/4);
            sheet.vertices[k*5+1]=v[q+1]+.17*sin(i*7+t*PI/2);
          }
        });
        ss.markGeometryDirty(sheet,{first:wake[0].c.first,count:motes.at(-1).c.end-wake[0].c.first});
      };
      L([-2,3,1],7,1.33);L([4,3,1],6,.81);
      for(let i=0;i<2;i++)haze([-1.46+i*3.1,-2.62,-6-i%3],3.71,.045,'#678e87');
    }
  };

  function intervention(h,x,y,z,w,d,kind){
    h.pane(x,y,z,w,d,81,104,(i,j)=>{
      const a=i-40,r=hypot(a,j-51);
      if(kind==='lattice'){
        if(abs(r-35)<1.6||abs(a)<1||abs(j-50-abs(a))<2||abs(j-51+abs(a))<2)return 0x411a1c;
        return r<6?0xe64527:null;
      }
      if(kind==='seal'&&h.variant===3){
        const b=j-51,edge=abs(a)+abs(b)*.69;
        if(edge>20)return null;
        if(edge>18)return a>b?0x253832:0x849083;
        if(edge>16)return 0x071411;
        if(abs(a-6*sin(b*.24))<1.6&&abs(b)<16)return 0x799586;
        if(abs(b+14)<2&&abs(a-1)<4)return 0xb7bf9c;
        return abs(a)<2&&abs(b)<19?0x41554d:0x0c1819;
      }
      if(kind==='seal')return r<23?(abs(a-10*sin(j*.17))<3||r>20?0xf9bd57:0x891f29):null;
      return j%44<5||abs(i-j*.79)<5||abs(80-i-j*.79)<5?0x905330:i%9<2?0x180f15:0x3c2220;
    },'intact');
    h.pane(x,y,z+.03,w,d,81,104,(i,j)=>kind==='gate'&&j>57?(j%19<3?0x885738:0x321f24):abs(i-40)<2&&j>32&&j<72||abs(j-48)<2&&abs(i-40)<12?0xafe68a:null,'mended');
  }

  function effects(W, SS, shimmer, drift){
    const sheet=W.spriteSurfaces;
    if(!sheet)return;
    const verts=sheet.vertices, charts=sheet.surfaceCharts.filter(c=>/^(church|bronze|rope|striker|sleeve|wake|steam|intact|broken|mended)-/.test(c.id));
    if(!charts.length)return;
    const rest=charts.map(c=>verts.slice(c.first*5,c.end*5));
    let state=0, rise=0, last=-1, elapsed=0;

    function move(t){


      const swing=.32*sin(25*rise)*Math.exp(-4*rise)*(1-rise);
      const pull=.37*sin(PI*Math.min(1,rise*5));
      charts.forEach((c,n)=>{
        const steam=c.id.startsWith('steam'),church=c.id.startsWith('church');
        const phase=c.id.startsWith('mended')?2:c.id.startsWith('broken')?1:0;
        const dy=steam ? -.91*((t/3+n*.618)%1)
          : church ? (sin(PI*.5*Math.max(0,(rise-.12)/.88))-1)*9
          : state===phase ? 0 : -18;
        for(let j=c.first;j<c.end;j++){
          const k=(j-c.first)*5;
          verts[j*5+1]=rest[n][k+1]+dy;
          const x=rest[n][k], y=rest[n][k+1];
          if(/^(bronze|striker)/.test(c.id)){
            verts[j*5]=2.12+(x-2.12)*cos(swing)-(y-4.45)*sin(swing);
            verts[j*5+1]=4.45+(x-2.12)*sin(swing)+(y-4.45)*cos(swing);
          }else if(c.id.startsWith('rope')){
            verts[j*5]=x+((2.59-y)/1.55*pull+(y-1.04)/1.55*1.86*sin(swing));
            verts[j*5+1]=y+((y-1.04)*1.2*(1-cos(swing))-(2.59-y)*pull*.284);
          }else if(c.id.startsWith('sleeve')&&x<2.91){
            verts[j*5]=x+pull;
            verts[j*5+1]=y-pull*.44;
          }else if(c.id.startsWith('wake')){
            const f=(rise*2+n*.143)%1;
            verts[j*5+1]=rise>.07&&rise<.99&&f<.85?.066:-1;
            verts[j*5+2]=rest[n][k+2]+f*3;
          }
          if(steam){
            verts[j*5]=x+.055*sin(t*PI/2+n+y*6);
            if(dy>-.06||dy<-.86)verts[j*5+1]=-2;
          }
        }
      });
      SS.markGeometryDirty(sheet,{first:charts[0].first,count:charts[charts.length-1].end-charts[0].first});
    }
    W.setDomainState=(value,instant=false,wardBroken=true)=>{
      // Only a forced entry leaves prints. A voluntary unbinding clears the glass.
      state=W.spaceId==='hut_in'&&value===1&&!wardBroken ? -1 : value||0;
      elapsed=0;
      if(!state||instant)rise=state?1:0;
      move(0);
    };
    move(0);
    shimmer?.(sheet,SS,0);
    const anim=W.anim||{}, update=anim.update;
    W.anim=anim;
    anim.update=function(dt,t){
      update?.call(anim,dt,t);
      elapsed+=Math.max(0,dt||0);
      if(!Number.isFinite(t)||floor(t*24)===last)return;
      last=floor(t*24);
      if(W.spaceId==='forest'&&shimmer){
        if(state&&rise<1){rise=Math.min(1,rise+elapsed/5.6);move(t);}
        shimmer(sheet,SS,t,state,rise);elapsed=0;return;
      }
      if(shimmer){
        drift?.(t);shimmer(sheet,SS,t,state);elapsed=0;
        if(W.spaceId!=='hut_in')return;
      }
      if(state&&rise<1)rise=Math.min(1,rise+elapsed/5.6);
      else if(W.spaceId!=='hut_in')return;
      elapsed=0;
      move(t);
    };
  }



  function buildSpace(def, seed, opts) {
    opts = opts || {};
    const kit = opts.kit, G = opts.G || root.EGCast;
    // Keep cast indices intact. Use the landscape slots for additional slate tones.
    // Art review: ?hall=1, 2 or 3. The green court is the default. Use hall=0 for the original.
    const variant=def.id==='castle_in' ? Number(opts.hall ?? new URLSearchParams(root.location?.search || '').get('hall') ?? 3) : 0;
    const env = def.id === 'castle_in' ? [
      0x06080e,0x101621,0x202c3b,0x36495a,0x566d7c,0x829eaa,0xa2b4bf,0xe1e7de,
      0x100d12,0x22181b,0x392226,0x603329,0x874732,0xa76140,0xd18e56,
      0x744533,0xbb7448,0xe7b370,0x210b14,0x400f1c,0x661e2a,0x8c3541,
      0x2a2536,0x314358,0x394765,0xbd612e,0xe5994e,0xffcf82,0xffebc2,
      0x161f2b,0x2a394b,0x345065,0x51799c,0xb4dec5
    ] : ENV;
    const schemes = {
      1:[0x08090c,0x151619,0x2a2929,0x48433d,0x686153,0x968870,0xcac1aa,0xffefd0],
      2:[0x070810,0x15131f,0x282437,0x41364b,0x68495b,0x97737c,0xc6abb0,0xffe6d3],
      3:[0x030708,0x0d1616,0x192b29,0x2d4640,0x536d61,0x859d88,0xb6c4a4,0xe2e1bb]
    };
    if(schemes[variant]){
      env.splice(0,8,...schemes[variant]);
      env.splice(29,4,...schemes[variant].slice(1,5));
      if(variant===2)env.splice(18,4,0x300913,0x640c19,0xa52025,0xed5235);
      if(variant===3){
        env.splice(8,14,0x120f0c,0x241d16,0x392f21,0x3c3930,0x575041,0x776b51,0xa38b65,0x36403c,0x616359,0x94866a,0x091315,0x102420,0x235246,0x4ea480);
        env.splice(29,5,0x122021,0x233634,0x296964,0x62baa0,0xd7d4a9);
      }
    }
    const PAL = G && G.padPalette ? G.padPalette(env) : env.slice();
    const KIT = kit.KIT, V = KIT.V;
    const B = kit.makeBuilder(seed || def.seed || 7, PAL), S = KIT.sculpt(kit.makeSculpt(B));
    const HK = def.id === 'castle_in' ? 26 : 32;
    S.pixel = true; S.pixelSize(HK);
    S.sun = V.norm(def.sun || [0.25, 0.85, 0.4]); S.sunK = def.sunK == null ? 0.1 : def.sunK; S.amb = def.amb == null ? 0.16 : def.amb; S.sky = def.sky == null ? 0.06 : def.sky; S.aoK = def.aoK == null ? 0.24 : def.aoK;
    const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
    const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
    // RS = authored splat density factor; opts.spacing coarsens everything for phone / low detail (1.55 → ~2.4x fewer splats).
    // RF is mutable: cast sculpting temporarily restores the authored density (DS) so people stay crisp.
    const RS = def.id === 'castle_in' ? (variant===3 ? .575 : .78) : .64, SP = opts.spacing != null ? +opts.spacing : 1; let RF = RS * SP;
    const box = (x, yBase, z, w, hgt, d, mat, res, tag) => S.box([x, yBase + hgt / 2, z], [w / 2, hgt / 2, d / 2], mat, { res: (res || 0.14) * RF, ...(tag ? { tag } : {}) });
    const ball = (x, y, z, rx, ry, rz, mat, res, tag) => S.ball([x, y, z], [rx, ry, rz], mat, { res: (res || 0.12) * RF, ...(tag ? { tag } : {}) });
    const tube = (a, b, r1, r2, mat, res, tag) => S.tube([a, b], r1, r2, mat, { res: (res || 0.12) * RF, ...(tag ? { tag } : {}) });
    const atlas = kit.SpriteSurface?.make(2048), fog = [];
    const h = { S, B, V, L, box, ball, tube, hs, atlas, fog, KIT };
    tools(h);
    h.variant=variant;
    BUILD[def.id](h);
    // cast (optional, same pattern as tavern.js): Mira & Bram as imported ink meshes, the rest as splat puppets
    const ALL = (G && G.ALL_IDS) || [];
    const actorList = Array.isArray(opts.actors) ? opts.actors.map(a => (a && a.id) ? a : { id: a, mood: 'calm' }) : [];
    const wanted = new Set(actorList.map(a => a.id));
    let inkTags = null, inkActors = null;
    if (wanted.size && ALL.length) {
      const DS = (root.EGGraphics && typeof root.EGGraphics.detailScale === 'function') ? root.EGGraphics.detailScale() : 1;
      const prevRF = RF; RF = DS;
      inkTags = {}; inkActors = {};
      for (const id of ['mira', 'bram']) {
        if (!wanted.has(id)) continue;
        const r = G.restFor(id);
        const tk = G.sculptInkMark ? G.sculptInkMark(S, B, id, r, {}) : null;
        if (tk) Object.assign(inkTags, tk);
        const actor = G.makeInkActor ? G.makeInkActor(KIT, id) : null;
        if (actor) inkActors[id] = actor; else G.sculptPerson(S, B, id, G.lookOf(id), r[0], r[1], r[2]);
      }
      for (const id of ALL) { if (id === 'mira' || id === 'bram' || !wanted.has(id)) continue; const r = G.restFor(id); G.sculptPerson(S, B, id, G.lookOf(id), r[0], r[1], r[2]); }
      RF = prevRF;
    }
    const tags = KIT.deform.tags(S);
    if (inkTags) Object.assign(tags, inkTags);
    S.bake();
    const W = B.finish({ cam: Object.assign({ sway: 0 }, def.cam), detail: HK, radius: def.radius || 9, dither: def.id === 'castle_in' ? 0 : 0.17, volumeQuality: { scale: 4, steps: 10 }, atmosphere: fog, ...(atlas ? { spriteSurfaces: atlas.finish() } : {}), look: { pixel: true } });
    W.spaceId = def.spaceId; W.kernelLoc = def.kernelLoc; W.spaceName = def.name;
    W.playerSpot = (def.playerSpot || [0, 2.6]).slice();
    W.actorOverride = {};
    W.setActorOverride = (id, st) => { if (st) W.actorOverride[id] = st; else delete W.actorOverride[id]; };
    W.clearActorOverrides = () => { for (const k of Object.keys(W.actorOverride)) delete W.actorOverride[k]; };
    W.stageFx = { hearth: def.fire ? 1 : 0, lamps: 1, candles: 1, chandelier: 0, moon: 1 };
    W.getHotspots = () => (def.hotspots || []).map(o => Object.assign({ kind: 'object' }, o));
    W.livingScene = null; W.livingParts = {}; W.paintedFaces = null; W.atlas = null; W.palOriginal = null;
    if (wanted.size && G && G.attachCast) {
      // simple per-space choreography: k-th present actor stands on the k-th spot (idle); the stage re-directs actors each turn
      const spots = def.spots || [[0, 1.3, 180], [-1.5, 1.1, 20], [1.5, 1.1, -20], [0, 2.1, 0]];

      const choreo = (state, id) => {
        const sp = spots[Math.max(0, state.order.indexOf(id)) % spots.length]; return { x: sp[0], z: sp[1], yaw: sp[2] || 0, mode: 'idle' };
      };
      const objects = (def.hotspots || []).map(o => ({ id: o.id, label: o.label, sub: o.sub || '', prompt: o.prompt || o.label, x: o.x, y: o.y, z: o.z }));
      const castOpts = Object.assign({}, opts, { actors: actorList });
      G.attachCast(W, KIT, tags, { playerSpot: W.playerSpot, choreo, objects, rigs: G.INK_RIGS, inkActors }, castOpts);
    }
    effects(W, kit.SpriteSurface, h.shimmer, h.drift);
    W._tags = tags; W._space = true;
    return W;
  }

  function makeSpace(name, kit, G) {
    const def = META[name];
    if (!def) throw new Error('Unknown space: ' + name);
    return { id: def.id, name: def.name, spaceId: def.spaceId, kernelLoc: def.kernelLoc, interior: !!def.interior, seed: def.seed,
      build(seed, opts) { return buildSpace(def, seed || def.seed, Object.assign({ kit, G }, opts || {})); } };
  }

  makeSpace.META = META;
  const api = { makeSpace, META, BUILD, ENV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGMakeDomain = makeSpace;
})(typeof globalThis !== 'undefined' ? globalThis : this);
