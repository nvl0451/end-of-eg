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
      cam:{target:[0,height,-1],yaw:0,pitch:id==='castle_in'?-.065:.135,dist,fov:.89},sun:[-.6,.78,.28],sunK:.24,amb:.15,sky:.06,aoK:.45,
      hotspots:points.map(([id,label,x,y,z])=>({id,label,x,y,z}))};
  }
  const META={
    hut_in:place('hut_in','hut_in','herbalist_shack',"Elyra’s Stillroom",41,9.3,1.98,
      [[-1.42,.4,15],[2,.5,-28],[-2.8,2,40],[1,2,-30],[3.6,1,-45]],
      [['hearth','The green still',-3,1.4,-3],['shelves','Nightshade press',3,2,-4],['table','Herbarium',0,1,-1.7],['ward','Rowan lattice',0,3,-5],['go_square','Door to the mere',5,1,2]]),
    castle_in:place('castle_in','castle_in','lord_castle','Hall of the Shed Skin',53,14,3.55,
      [[-1.95,-5,15],[2.1,-3,-30],[-3.4,-1,25],[4.4,1,-35],[-4.8,1,35],[-2.65,2,35],[1.2,2,0],[3,3,-30]],
      [['throne','The coiled throne',0,5,-16],['banner_w','Harmon standard',-6,5,-12],['table','Treaty table',-5.36,1,-2],['solar','Lady’s solar',9,4,-11],['go_square','Keep gate',0,1,5]]),
    stables:place('stables','stables_in','stables','The Night Yard',21,10,2,
      [[-1,0,20],[1,1,-10],[-3,2,40],[3,2,-40],[0,3,0],[3,0,-30]],
      [['horse','The black mare',-3,1.8,-2],['middle_stall','Hayloft ladder',0,2,-4],['trough','Water trough',3,1,-2],['go_square','Yard gate',0,1,4]]),
    forest:place('forest','forest','forest','The Drowned Parish',33,11,2,
      [[-1,1,-20],[-2,1,40],[3,2,-32],[-3,2,45],[0,3,0],[-4,0,20]],
      [['mere','Black mere',2,.4,-6],['rune_stone','Parish stone',-3,1,-1],['bell','Cracked vespers bell',-2,3,-4],['go_square','Village path',0,1,4]])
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
      const {wood,stone,face,pane,haze,limb,table,box,tube,L,hs,atlas}=h;
      const timber=[0x05080d,0x100f16,0x26171b,0x462820,0x754126,0xad6931,0xf5bd62];
      const moss=[0x040a0f,0x081919,0x0d3128,0x20533a,0x498348,0xa0ad55,0xd3dc74];
      const verdigris=[0x03070c,0x0b141c,0x102c2e,0x185346,0x229975,0x52e6a0,0xd7ffbe];
      const violet=[0x0a0a13,0x161426,0x27223e,0x4b365f,0x94568b,0xd891ae,0xffcbba];
      const brassware=[0x08090e,0x22181a,0x583126,0x99512c,0xd98337,0xffcf70,0xffefb5];
      function colour(r,v){
        v=Math.max(0,Math.min(5.999,v));
        const l=floor(v),f=v-l;
        let c=0;
        for(const n of [0,8,16])c|=Math.round(((r[l]>>n)&255)*(1-f)+((r[l+1]>>n)&255)*f)<<n;
        return c;
      }
      const fall=(x,y)=>Math.exp(-x*x-y*y);
      function grain(u,v){
        const k=u+.77*sin(v*.067+u*.16)+.49*cos(v*.21+u*.13);
        return .25*sin(k*1.14)+.13*cos(k*2.7)+.33*hs(floor(k),floor(v/14));
      }
      function blend(a,b,t){
        let c=0;
        for(const n of [0,8,16])c|=Math.round(((a>>n)&255)*(1-t)+((b>>n)&255)*t)<<n;
        return c;
      }
      // An octagonal shell of oak staves. The floor retains the colours of the still and the mere.
      face([-7,.008,8],[14,0,0],[0,0,-15],700,750,(u,v)=>{
        const x=u/50-7,z=v/50-7,p=floor(u/23),a=u%23,b=(v+51*(p%3))%171;
        const slit=a===0||!b,edge=a===1||b===1;
        const moon=fall(x/1.94,(z+2)/4.7),pool=fall((x+3.18)/1.53,(z+2.55)/2.37);
        const dark=fall(x/1.6,(z+1.64)/.85)+fall((abs(x)-4.5)/1.1,(z-1.6)/2);
        let light=.73+.34*hs(p,floor((v+p%3*51)/171))+grain(u,v)-dark+(edge?.6:0);
        if(slit)return 0x070810;
        light+=.75*fall((x-3.54)/1.44,(z+2.6)/2);
        const base=colour(timber,light+moon*1.5+.32*sin(u*.07));
        return blend(base,colour(verdigris,light+pool*2.08+.16*sin(v*.68)),Math.min(1,pool*1.54));
      });
      function wall(p,d){
        const w=Math.round(hypot(...d)*38);
        face(p,d,[0,8,0],w,320,(i,j)=>{
          const a=i%18,t=1.28+.62*hs(floor(i/18),3)+grain(i,j)-.008*abs(j-193);
          return colour(timber,a===0?.14:a===1?t+.5:t);
        });
      }
      wall([-4,0,-5.75],[8,0,0]);
      for(const s of sides){
        wall([4*s,0,-5.75],[1.87*s,0,2.4]);
        wall([5.87*s,0,-3.35],[0,0,10]);
        face([s*5.87,4.2,-6],[-s*5.87,3.35,0],[0,0,13],208,362,
          (i,j)=>colour(timber,.75+grain(j,i)+(j%19===1?.71:0)));
      }
      // The upper light is amber from the garden. Below the sill the mere reflects its trees.
      pane(0,1.28,-5.48,4.36,4.36,256,256,(i,j)=>{
        const x=i-127.5,y=j-127.5,r=hypot(x,y),a=Math.atan2(y,x);
        if(r>127)return null;
        if(r>105){
          const groove=abs(r-114)<1||abs(r-124)<1;
          return colour(timber,groove?.44:1.55+sin(r*1.4)*.68+.46*sin(a*37+r*.31)+(r<109?2.16:0));
        }
        const light=fall((x+14)/91,(y+15)/86),etch=.22*sin(i*.27+j*.08)+.19*hs(i,j);
        if(r>99||r>93&&abs(sin(a*32))<.17)return colour(timber,r>102?2.16:1.04);
        if(y>54){
          const rip=x+4*sin(y*2.27)+1.4*cos(y*.67);
          return colour(verdigris,1.1+2.55*fall(rip/39,(y-54)/37)+.33*cos(y*1.23)+etch);
        }
        if(y>42+4*sin(x*.13)+3*cos(x*.39))return 0x132321;
        if(abs(x)>58&&abs(sin(x*.137+sin(y*.046)*.29))<.32)return colour(timber,1.27+etch);
        return colour(brassware,1.91+3.54*light+etch+.19*cos(r*.11)+.16*sin(j*.47)+.32*sin(i*.27+j*.052));
      });
      // Bent timbers with continuous grain, lit inner edges and hanging moss.
      let serial=0;
      function bough(path,width,tip,seed,green=false){
        const points=[],uvs=[],triangles=[],N=10;
        path.forEach(([x,y,z],q)=>{
          const t=q/(path.length-1),r=width+(tip-width)*t;
          const p=path[Math.max(q-1,0)],b=path[Math.min(q+1,path.length-1)];
          const phi=Math.atan2(b[1]-p[1],b[0]-p[0]);
          for(let k=0;k<=N;k++){
            const a=(k/N-.5)*2*PI,f=r*(.88+.18*sin(3*a+q*.58+seed));
            points.push(x-sin(phi)*f*sin(a),y+cos(phi)*f*sin(a),z+f*cos(a));
            uvs.push(k/N,t);
            const n=q*(N+1)+k;
            if(q&&k)triangles.push(n-N-2,n-N-1,n,n-N-2,n,n-1);
          }
        });
        atlas.mesh({points,uvs,triangles},64,196,(u,v)=>{
          const p=u+2.3*sin(v*.049+seed)+.73*sin(v*.23);
          const light=1.03+.63*cos(p*.32)+.49*sin(p*1.51)+grain(p,v)+1.14*fall((u-19)/6,0);
          const growth=green&&sin(p*.21+seed)+cos(v*.071+p*.24)+.52*hs(u,v)>.57;
          return colour(growth?moss:timber,light+(growth?.86:0));
        },{id:'heartwood-rib-'+serial++});
      }
      for(const s of sides){
        for(const z of [-4.94,-.34,3.34]){
          bough([[s*5.26,-.1,z],[s*5.44,1.46,z],[s*5.03,3.12,z+.2],[s*4.4,4.24,z],[s*3.54,5.13,z],[s*1.82,5.96,z],[s*.06,6.99,z]],.64,.24,z+s,true);
          bough([[s*5.2,1.1,z],[s*4.8,2.9,z],[s*3.86,4.1,z],[s*2.1,5.41,z],[s*.4,5.72,z]],.27,.042,z,true);
        }
        bough([[s*1.42,0,-4.88],[s*1.73,1.54,-4.91],[s*2.13,3.27,-5.12],[s*1.8,4.84,-5.14],[s*.95,5.51,-5.14],[s*.2,6.46,-5.25]],.36,.13,s,true);
        for(let z=-4;z<=3;z+=2)box(s*5.57,0,z,.54,4.7,.34,bark,.18);
      }
      // The living rowan is a silhouette on the other side of the glass.
      function twig(x,y,a,l,r,n){
        const X=x+cos(a)*l,Y=y+sin(a)*l;
        limb([[x,y,-5.32],[(x+X)/2+.05*sin(y*8),(y+Y)/2,-5.3],[X,Y,-5.32]],r,r*.61,black);
        if(n)for(const s of sides)twig(X,Y,a+s*(.24+.52*hs(n,s,x)),l*(.64+.16*hs(n,s,y)),r*.56,n-1);
      }
      twig(0,1.54,1.59,1.24,.122,5);
      for(const s of sides)twig(0,2.36,1.57+s*1.13,.91,.058,4);
      L([0,3.6,-4.47],5.4,1.03);
      // Turned vessels. Narrow cold glints belong to glass, warm rings to hammered copper.
      function turned(x,y,z,profile,ramp,scale=1,cord=false){
        const points=[],uvs=[],triangles=[],N=18,last=profile.length-1;
        profile.forEach(([h,r],q)=>{
          for(let k=0;k<=N;k++){
            const angle=2*PI*(k/N-.5),n=q*(N+1)+k;
            points.push(x+r*scale*sin(angle),y+h*scale,z+r*scale*cos(angle));
            uvs.push(k/N,1-q/last);
            if(q&&k)triangles.push(n-N-2,n-N-1,n,n-N-2,n,n-1);
          }
        });
        const w=scale>.5?108:32,d=scale>.5?68:40;
        atlas.mesh({points,uvs,triangles},w,d,(i,j)=>{
          const u=i/w,v=j/d,shine=fall((u-.39)/.035,0)+.56*fall((u-.68)/.02,0);
          const f=1.04+.75*cos(u*12.566)+1.98*shine+.22*hs(i,j);
          if(cord){
            if(v<.13)return colour(timber,f+.94);
            if(v<.25)return i%4===0?0x81201c:0xe2412b;
            if(v>.51&&v<.74&&abs(u-.48)<.109&&x>2&&sin(y*14+x*7)>.24)
              return j%4===0?0x69402c:0xbd975c;
            if(v>.44&&v<.48)return colour(ramp,4.7);
            return colour(ramp,f+(v>.45?.98:.15)+(j===13?1.26:0));
          }
          return colour(ramp,f+(v<.18?1.65:0)+(j%14===0?.73:0)-v*.7);
        },{id:'stillroom-'+serial++});
      }
      function flask(x,y,z,r,i){
        turned(x,y,z,[[0,.54],[.14,.73],[.87,.78],[1.32,.66],[1.56,.29],[1.92,.26],[1.96,.34],[2.18,.34],[2.21,.29],[2.4,.31]],
          [verdigris,violet,brassware,moss][i%4],r,true);
      }
      // A low fireplace built around a copper still.
      box(-3.39,0,-4.59,2.52,5.63,.88,stone,.29);
      pane(-3.39,.11,-4.01,2.6,5.54,126,262,(i,j)=>{
        const x=i-63,y=250-j,r=hypot(x,Math.max(0,y-57)),a=Math.atan2(y-57,x);
        const block=floor((i+15*(floor(j/11)%2))/31);
        if(r<42&&y>0)return colour(brassware,.76+4.16*fall(x/33,y/54)+.2*sin(x*.25));
        if(r<55&&y>0)return colour(timber,(y>57?sin(a*25)>.88:j%12===0)?.54:1.75+1.91*(55-r)/13);
        return colour(violet,j%11===0||(i+15*(floor(j/11)%2))%31===0?.5:1.05+hs(block,floor(j/11))+.21*hs(i,j));
      });
      box(-3.3,0,-3.39,2.39,.35,1.94,stone,.17);
      for(let i=0;i<13;i++){
        const x=-3.3+(hs(i,1)-.5)*1.44;
        tube([x,.32,-3.31],[x+.09,.47+hs(i,2)*.23,-3.23],.065,.013,glow(15,25,26),.054);
      }
      turned(-3.3,.51,-3.18,[[0,.48],[.11,.65],[.42,.89],[.72,.87],[.93,.77],[.99,.86],[1.06,.87],[1.1,.76]],brassware);
      face([-4.06,1.605,-2.42],[1.52,0,0],[0,0,-1.52],80,80,(u,v)=>{
        const a=hypot(u-40,v-40);
        return a>40?null:colour(verdigris,4.6+.47*cos(a*.51)+.38*sin(u*.53+v*.19));
      });
      // Only a few narrow highlights move. The dark water remains visible through the gaps.
      const W=112,H=48,rgba=new Uint8Array(W*H*4);
      const ripples=atlas.reserve(W,H,undefined,{rgba});
      atlas.faceRegion([-.94,1.86,-5.43],[1.88,0,0],[0,.58,0],ripples,{id:'mere-glints'});

      h.shimmer=(sheet,ss,t)=>{
        rgba.fill(0);
        for(let j=2;j<44;j+=3){
          const shift=sin(t*.93+j*1.6)*6;
          for(let i=0;i<W;i++){
            const x=i-56-shift;
            if(abs(x)>43-j*.47||sin(i*.28+j+t*.73)+cos(j*.73-t*.94)<.83)continue;
            const k=(j*W+i)*4,c=colour(verdigris,2.38+1.84*fall(x/19,j/32));
            rgba[k]=c>>16;rgba[k+1]=c>>8;rgba[k+2]=c;rgba[k+3]=255;
          }
        }
        ss.update(sheet,ripples,{w:W,h:H,rgba});
      };
      for(const s of sides)limb([[-3.3+s*.8,1.41,-3.18],[-3.3+s*.91,1.74,-3.18],[-3.3+s*.29,3.14,-3.18]],.044,.025,iron);
      L([-3.3,1.8,-2.81],3.7,1.18);haze([-3.3,1.79,-3.18],1.03,.057,'#29e7ac');
      // Copper-banded hearth ledge.
      pane(-3.3,.01,-2.36,2.44,.36,132,21,(u,v)=>{
        const bevel=v===0||v===11;
        return colour(timber,(bevel?3.43:1.04)+.57*hs(floor(u/22),floor(v/11))+.19*hs(u,v)-(u%22===0?1:0));
      });
      for(const s of sides)for(let k=0;k<6;k++){
        const x=-3.3+s*(.44+k*.1);
        pane(x,.3,-2.86,.13,.19+.23*hs(k,s),9,20,(u,v)=>{
          const t=abs(u-4-1.6*sin(v*.3+k));
          return t>v*.26?null:colour(brassware,1.93+v*.148-.32*t);
        });
      }
      // Paired remedies, poisonous stock above its antidote.
      pane(3.43,.04,-4.59,3.4,4.14,146,176,(u,v)=>colour(timber,.24+grain(u,v)+.52*sin(v*.067)**2));
      for(const x of [1.81,3.45,5.06])box(x,0,-4.22,.16,4.21,.58,bark,.16);
      for(let j=0;j<5;j++){
        const y=.32+j*.89;
        box(3.44,y,-4.31,3.48,.105,.76,wood,.13);
        pane(3.44,y,-3.91,3.48,.112,164,6,(u,v)=>colour(timber,(v===0?4.44:1.91)+grain(v,u)));
        if(j===4)continue;
        for(let i=0;i<6;i++){
          const x=2.14+i*.51+(i>=3?.09:0);
          if(i===2&&j===0||i===4&&j===3){
            for(let k=0;k<3;k++){
              const Y=y+.109+k*.112;
              box(x,Y,-4.18,.44,.103,.38,k===1?wine:bark,.084);
              pane(x,Y,-3.96,.45,.105,28,6,(u,v)=>colour(timber,v===0||u%19===5?4.1:1.45+.32*cos(u*.45)));
            }
            continue;
          }
          flask(x,y+.107,-4.14,.124+.147*hs(i,j),j%2?(i%3===0?2:1):(i%3===0?3:0));
        }
      }
      for(let j=0;j<6;j++){
        const x=2.14+j*.51+(j>=3?.09:0);
        pane(x,.028,-3.88,.5,.28,32,18,(u,v)=>{
          const r=hypot(u-16,v-9);
          return colour(r<3?brassware:timber,r<3?4.3-.52*r:(u===1||v===1||u===30||v===16?3.35:1.23)+grain(v,u));
        });
      }
      L([3.54,2.46,-3.41],3.98,.93);
      // Pinned herbarium pages, with the hand-shaped impression of a drowned child.
      table(0,-1.7,2.54,1.2);
      for(const s of sides){
        face([0,1.12,-1.1],[s*.57,.09,0],[0,.17,-.76],62,80,(i,j)=>{
          if(i<2||j<2||i>59||j>77)return 0x632519;
          const x=i-31,y=j-42;
          if(s<0){
            if(abs(x-.28*y)<1||abs(x)<17&&abs(y)<26&&abs(y%10-x*.42)<2)return 0x42401b;
          }else if(hypot(x,y)<10||abs(x)<10&&y<0&&y>-24+abs(x)*.63&&i%4<3||abs(x+10+y*.7)<2&&y<5&&y>-14)return 0x663827;
          if(i>7&&i<54&&(j<13||j>64)&&j%4===0&&hs(i,j)>.2)return 0x633122;
          return colour(brassware,4.78+.54*hs(i,j)-.71*fall(i/8,0));
        });
        const wick=s>0?.46:.26;
        turned(s*.8,1.04,-1.6,[[0,.087],[.04,.091],[.06,.062],[wick,.055],[wick+.01,.048]],timber);
        pane(s*.8,1.04+wick,-1.59,.094,.185,11,22,(u,v)=>{
          const a=abs(u-5-1.42*sin(v*.27));
          return a>4.6*sin(PI*(v/22)**1.56)?null:a<2?0xffefb5:0xe8923a;
        });
        haze([s*.8,1.12+wick,-1.59],.43,.11,'#ff9340');
        flask(s*1,1.04,-1.26,.14,s+1);
        table(s*4.86,1.9,1.57,3.4);
        for(let j=0;j<5;j++)flask(s*(4.44+hs(j,s)*.53),1.04,.59+j*.59,.16+hs(j,9)*.13,j);
        L([s*4,1.83,1.58],3.8,1.24);
      }
      L([0,1.64,-1.21],3,1.14);
      // Build each bunch from a bent stalk, alternating leaflets and nodding bells.
      function spray(x,y,z,w,len,seed,bloom,rooted=false){
        const W=56,H=106,ink=new Int32Array(W*H);
        function mark(a,b,c){a=Math.round(a);b=Math.round(b);if(a>=0&&a<W&&b>=0&&b<H)ink[a+b*W]=c;}
        const lean=28*(hs(seed,3)-.5);
        for(let branch=0;branch<4;branch++){
          const tilt=lean+(branch-1.5)*7,phase=seed*3+branch;
          const end=branch?51+42*hs(seed,branch):104;
          for(let v=0;v<end;v++){
            const t=v/end,u=28+tilt*t+3.1*sin(t*5+phase)*t;
            mark(u,v,0x597043);mark(u-1,v,0x152a20);
            if(v<8||v%5)continue;
            const sign=v%10?1:-1,s=hs(seed+v,phase);
            const petal=bloom&&v>end*.62;
            const l=petal?3+s*3:4+10*s*(1-t);
            for(let j=0;j<=l;j++){
              const f=j/l,a=u+j*sign,b=v+j*(petal?.73:.45+1.24*s);
              const r=petal?1+2*f:2.26*sin(f*PI);
              for(let k=-floor(r);k<=r;k++){
                const hue=petal?violet:moss;
                mark(a,b+k,colour(hue,(petal?3.34:.81)+1.55*s+.81*f+(k===0?.73:0)-.36*k));
              }
            }
          }
        }
        pane(x,rooted?y:y-len,z,w,len,W,H,(u,v)=>ink[u+(rooted?H-1-v:v)*W]||null);
      }
      for(const s of sides){
        // Sagging line of herbs. Leave the eye of the window clear.
        const line=[];
        for(let i=0;i<15;i++){
          const x=s*(.38+i*.34),y=5.96-.42*abs(x)-.46*sin(i*.27);
          line.push([x,y,-3.47]);
          if(i>2)spray(x,y,-3.45,.42+.45*hs(i,s),.42+hs(i,s)*1.1,i+42*s,i%3===0);
        }
        limb(line,.022,.021,bark);
        for(let i=0;i<17;i++)spray(s*(4.17+.95*hs(i,4)),1.02,.37+3*hs(i,8),.87,.4+.85*hs(i,3),i+s*31,i%3===0,true);
        for(let i=0;i<14;i++)spray(s*(1.12+.85*hs(i,3)),.01,-4.51+hs(i,8),.89,.6+1.35*hs(i,s),i,i%4===1,true);
        for(let i=0;i<22;i++){
          const a=i/22*PI*.72,x=s*2.08*cos(a),y=3.46+2.03*sin(a);
          spray(x,y,-5.01,.57,.34+.61*hs(i,s),i+17*s,false);
        }
        // Root runners gripping the raised boards.
        for(let k=0;k<4;k++){
          const z=-3.03+k*1.76;
          bough([[s*6.18,1.1,z],[s*5.37,.48,z+.16],[s*4.68,.22,z+.45],
            [s*4.12,.071,z+.31],[s*(3.46+hs(k,s)*.58),.018,z+.78]],.16,.009,z,false);
        }
      }
      // A runner of woven reeds. Faded rowan diamonds and a worn centre.
      face([-1.85,.022,5.92],[3.7,0,0],[0,0,-7.28],196,382,(u,v)=>{
        const x=abs(u-97.5),weft=.21*cos(v*2.84)+.13*sin(u*1.7)+.21*hs(u,v);
        if(v<hs(u,1)*7||x>96+hs(v,8))return null;
        const a=abs(v%64-32),d=abs(x+a-57),thread=x>72||v<14;
        const knot=abs(x-a)<1.36||d<1.46||abs(d-7)<1&&a<22;
        const sun=fall(x/57,(v-192)/109);
        if(thread){
          const line=abs(x-85),stitch=abs(line-abs(v%18-9))<1.12;
          return colour(timber,(stitch||line>9&&line<11?3.28:1.04)+weft);
        }
        return colour(verdigris,1.24+weft+.19*sin(u*.17)+.54*sun+(knot?.85:0)-.8*fall(x/54,(v-271)/31));
      });
      // Wet stairs outside the door cast a blue-green edge into the room.
      for(const s of sides){
        for(let i=0;i<5;i++){
          const z=-2.36+i*.51;
          face([s*5.81,.59,z],[0,0,.43],[0,3.54,0],18,134,(u,v)=>{
            const k=abs(u-9);
            if(v<k*2||k>7||v%41===0)return 0x0b1115;
            return colour(verdigris,1.84+.75*cos(u*.41)+.43*sin(v*.073+i)+.47*hs(i,u));
          });
        }
        // Moth lights in knotted brass cages beneath the ribs.
        for(const z of [-1.22,2.14]){
          const x=s*(z>0?4.12:4.43),y=z>0?2.54:3.26;
          limb([[x,y+.56,z],[x,4.2,z],[x+s*.2,4.56,z]],.022,.025,iron);
          turned(x,y-.22,z,[[0,.03],[.11,.16],[.27,.155],[.54,.12],[.61,.21],[.74,.06],[.8,.04]],brassware);
          pane(x,y-.06,z+.154,.24,.39,16,24,(u,v)=>{
            if(abs(u-8)>6||u===5||u===11||v===2||v===21)return null;
            return colour(brassware,4.28+1.6*fall((u-8)/4,(v-13)/9));
          });
          haze([x,y+.08,z],.55,.09,'#c27c34');
        }
      }
      // Bind the sill to the workbench with thick roots and a scatter of violets.
      for(const s of sides){
        for(let i=0;i<16;i++){
          const z=-2.9+5.64*hs(i,s),x=s*(4.08+.95*hs(i,13));
          spray(x,.02,z,.75,.32+.43*hs(i,5),i+44,true,true);
        }
        for(let i=0;i<9;i++){
          const x=s*(.11+i*.201);
          spray(x,1.64+.16*abs(x),-4.94,.52,.33+.63*hs(i,s),i+62,false);
        }
      }
      // Clusters of minute pale spores in the cooler pockets, away from the table.
      for(let i=0;i<76;i++){
        const x=(i%2?1:-1)*(1.52+hs(i,8)*3.31),y=.37+hs(i,21)*3.14,z=hs(i,12)*5.4-3;
        const r=.009+.018*hs(i,32);
        pane(x,y,z,r,r,1,1,()=>colour(moss,2.88+2.35*hs(i,7)));
      }
      // The vapour spills over the lip and sinks towards the embers.
      for(let i=0;i<13;i++){
        const s=i%2?1:-1;
        pane(-3.3+s*(.43+.24*hs(i,1)),1.34+.16*hs(i,7),-2.37,.115,.35,13,28,(a,b)=>{
          const d=abs(a-6-3*sin(b*.26+i));
          if(d>1.3||b<2||b>24)return null;
          return colour(verdigris,2.12+1.2*sin(b*.13)+.6*hs(i,4));
        },'steam');
      }
      // The window's red cord can be severed. Damp fingerprints remain on bare glass.
      pane(0,2.48,-5.22,1.76,1.8,100,104,(i,j)=>{
        const x=i-50,y=j-52,r=hypot(x,y);
        const strand=abs(r-39)<1.1||abs(x-29*sin(y*.052))<1.3&&abs(y)<30||
          abs(x+29*sin(y*.052))<1.3&&abs(y)<30;
        if(r<5)return r<2?0xff9653:0x9d2219;
        if(strand)return colour(timber,1.1+hs(i,j)*.91);
        return null;
      },'intact');
      pane(0,2.56,-5.23,1.58,1.61,80,80,(u,v)=>{
        const x=abs(u-40)-22,y=v-37;
        const mark=hypot(x,y)<7||abs(x)<7&&y<0&&y>-18+abs(x)*.68&&(x+8)%3<2;
        return mark&&hs(u,v)>.19?0x945630:null;
      },'broken');
      pane(0,2.67,-5.21,1.26,1.4,64,70,(u,v)=>{
        const x=u-32,y=v-35;
        return abs(hypot(x,y)-24)<.86||abs(abs(x)-abs(12*sin(y*.13)))<1&&abs(y)<24?0x24432b:null;
      },'mended');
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
      const {wood,face,pane,haze,limb,candle,arch,floorboards,box,tube,ball,L,hs}=h;
      floorboards(15,14,wood);
      for(const s of sides){
        box(s*4.45,0,-6,5.96,8,.35,wood,.44);
        box(s*4.35,3.54,-4,6,.37,4.1,wood,.36);
        for(const z of [-5.52,-1.95,2.9]){
          for(const x of z>0?[5.35]:[1.73,5.35]){
            box(s*x,0,z,.29,5.54,.32,bark,.27);
            for(const t of sides)limb([[s*x,3.38,z],[s*x+t*1.36,4.99,z]],.13,.13,bark);
          }
          box(0,4.98,z,15,.3,.34,bark,.34);
          limb([[s*7,4.7,z],[0,7.8,z]],.24,.21,bark);
          const lx=s*3.86;
          limb([[lx,5,z],[lx,3.58,z]],.038,.029,gold);
          box(lx,3,z,.29,.6,.29,flame,.11);
          for(const y of [2.91,3.59])box(lx,y,z,.45,.12,.43,iron,.1);
          L([lx,3.17,z+.2],4,1.15);haze([lx,3.2,z],.65,.12,'#fe8c24');
        }
        for(const x of [1.73,5.35])for(const y of [.41,1.12])box(s*x,y,-3.3,.18,.19,4.1,wood,.18);
        for(let j=0;j<8;j++){
          const x=s*(2+hs(j,4)*4.7),y=j<4?.45:4.34,z=j<4?-4.32:-3.66;
          ball(x,y,z,.78,.62,.75,mat(8,10,11,12,13,14),.21);
          for(let k=0;k<14;k++)limb([[x-.56+hs(k,j),y,z+.6],[x-.72+hs(k,j)*1.5,y+.55,z+.64]],.026,.01,gold);
        }
      }
      pane(0,0,-6.64,4,6.2,115,180,(i,j)=>{
        const k=hs(i,0);
        if(k<.13&&j>k*650)return 0x10232b;
        return [0x152637,0x24505a,0x458378,0x9ac18c][floor(j*.016+hs(i,j))];
      });
      haze([0,1.4,-5.4],2.65,.16,'#3d9b8a');
      // Mare, weighed down on her far foreleg
      const coat=mat(0,1,2,3,4,5);
      ball(-3.59,1.24,-2.69,1.14,.55,.49,coat,.126);
      ball(-4.29,1.33,-2.66,.58,.61,.52,coat,.14);
      for(const s of sides)for(const t of sides){
        const x=-3.56+s*.79,z=-2.68+t*.29;
        limb([[x,1.38,z],[x-s*.15,.74,z],[x+s*.08+t*.12,.16,z]],.21,.074,coat);
        ball(x+s*.08+t*.12,.1,z,.146,.114,.125,black,.093);
      }
      limb([[-2.9,1.29,-2.65],[-2.62,1.99,-2.56],[-2.32,2.37,-2.46]],.43,.235,coat);
      limb([[-2.31,2.34,-2.48],[-2.04,2,-2.26],[-1.85,1.73,-2.12]],.25,.16,coat);
      for(const s of sides){
        limb([[-2.37,2.44,-2.46+s*.14],[-2.45,2.77,-2.44+s*.22]],.094,.013,coat);
        ball(-2.16,2.22,-2.37+s*.23,.054,.04,.027,glow(16),.045);
      }
      for(let j=0;j<13;j++)limb([[-2.46-j*.055,2.47-j*.052,-2.46],[-2.83-j*.055,2.23-j*.056,-2.25]],.084,.019,black);
      limb([[-4.7,1.6,-2.7],[-4.98,1.07,-2.5],[-5.06,.22,-2.62]],.14,.045,black);
      limb([[-2.42,2.41,-2.22],[-2.18,1.98,-2.05],[-1.86,1.87,-1.96]],.04,.034,gold);
      L([-3.8,2.5,-1.47],3.7,1.52);L([3,1.9,-1.37],4,1.07);L([0,2,2],6,.61);
      box(3.43,0,-2.22,2.72,.8,.98,wood,.17);
      box(3.43,.79,-2.22,2.53,.042,.82,mat(2,3,4,5),.14);
      for(const x of [4,4.84])limb([[x,0,-.8],[x,4.23,-2.19]],.076,.076,bark);
      for(let j=0;j<11;j++)box(4.42,.25+j*.36,-.9-j*.12,.89,.074,.1,gold,.12);
      for(let j=0;j<200;j++){
        const x=(hs(j,2)-.5)*12,z=hs(j,4)*8-4;
        limb([[x,.08,z],[x+.43*sin(j),.085,z+.37*cos(j)]],.018,.008,mat(9,11,12,13));
      }
      h.intervention(0,.12,-4.9,3.4,2.84,'gate');
    },
    forest(h){
      const {face,pane,haze,limb,box,tube,ball,L,hs}=h;
      // The bank is playable. The lake extends beyond it to a second treeline.
      box(0,-.44,2.4,23,.46,9,mat(0,1,29,30),.57);
      face([-20,0,-1.9],[40,0,0],[0,0,-19],768,384,(i,j)=>{
        const x=i-410+sin(j)*8,f=hs(floor(i/9),j),v=hs(i,j);
        if(abs(x)<65*f&&f>.74)return v>.5?0x8d7042:0x5f553b;
        return [0x030d17,0x071920,0x092328,0x103034,0x204342][floor(f*2.4+v+sin(i*.1+j)*.5+.54)];
      });
      pane(0,-1,-21,56,22,650,256,(i,j)=>{
        const d=hypot(i-361,j-161),n=hs(i,j);
        if(d<48)return d+n*4<47?0xe6a348:0xa36238;
        return [0x100f20,0x22182c,0x392239,0x543039][floor(j*.0105+n)];
      });
      for(let i=0;i<39;i++){
        const x=-19+i*.98,z=-15-hs(i,3)*4,y=2+hs(i,5)*6;
        limb([[x,0,z],[x+.34,y,z]],.39,.02,black);
        for(let j=0;j<4;j++)tube([x,.32*y+j*y*.14,z],[x+.28,.7*y+j*y*.14,z],.97-j*.152,.02,black,.55);
      }
      for(const s of sides)for(const z of [-8,-3,1,4.7]){
        const x=s*(6+hs(s,z)*1.5);
        limb([[x,0,z],[x-s*.7,2.2,z],[x+s*.19,5,z],[x-s*2,10,z]],.88,.37,black);
        for(let i=0;i<7;i++){
          limb([[x,1.68,z],[x-s*.93,.32,z+sin(i)*1.1],[x-s*(1+hs(i,z)*2),.06,z+sin(i)*2]],.24,.035,bark);
          limb([[x,3+i*.69,z],[x-s*2,5+i*.51,z-.81],[x-s*4,5+i*.63,z-1.6]],.21,.025,black);
        }
      }
      limb([[-7,1,-3],[-5,4.7,-3.3],[-3,5.63,-3.7],[.25,5.8,-4],[2.25,5.38,-4]],.53,.1,bark);
      for(let j=0;j<80;j++){
        const x=-5+hs(j,7)*7;
        limb([[x,5.62,-3.8],[x-.22,5.2,-3.72],[x+.15,5.07-hs(j,8)*2,-3.7]],.052,.008,leaf);
      }
      limb([[-2,5.57,-3.78],[-2,4.53,-3.78]],.076,.071,gold);
      // Bronze bell, verdigris lip, crack and clapper
      const rings=[[2.48,1.39],[2.6,1.41],[2.83,1.09],[3.3,.86],[4.05,.73],[4.3,.54],[4.41,.2]];
      for(let j=1;j<rings.length;j++)for(let k=0;k<24;k++){
        const point=(idx,t)=>[-2+rings[idx][1]*sin(t*PI/12),rings[idx][0],-3.78+rings[idx][1]*cos(t*PI/12)];
        const points=[point(j-1,k),point(j-1,k+1),point(j,k+1),point(j,k)];
        h.atlas?.mesh({points:points.flat(),uvs:[0,1,1,1,1,0,0,0],triangles:[0,1,2,0,2,3]},16,24,(i,v)=>{
          const u=k*16+i;
          if((k===0||k===23)&&abs((k===23?i-16:i)-4-5*sin(v*.27-j*6.48))<1.6&&j<5)return 0x080c10;
          const border=j===1||j===5||j===3&&abs(v-11-8*sin(i*.4))<2;
          const shade=.5+.5*cos((u-42)*PI/192);
          const level=floor(shade*2.7+hs(u,v)*1.5+(border?1.6:0));
          return [0x0b141a,0x152522,0x29332a,0x64502d,0x967039,0xd19340][level];
        },{id:'bronze-'+k+'-'+j});
      }
      // The rope, striker and boatman's arm share endpoints with the swinging skirt.
      function strap(a,b,r,color,id){
        face([a[0]-r/2,a[1],a[2]],[r,0,0],b.map((v,i)=>v-a[i]),2,4,()=>color,id);
      }
      strap([-2,2.29,-3.78],[-2,2.65,-3.78],.23,0xa37032,'striker');
      strap([-2,2.39,-3.76],[1.18,.97,-5.56],.061,0xc38d4c,'rope');
      strap([1.18,.97,-5.56],[1.51,1.1,-5.53],.16,0x523323,'sleeve');
      ball(1.64,.18,-5.72,1.77,.25,.49,bark,.16);
      for(const s of sides)limb([[1.65,.3,-5.72],[1.65+s*1.38,.36,-5.72],[1.65+s*1.94,.62,-5.72]],.13,.035,bark);
      ball(1.5,.81,-5.7,.26,.48,.21,black,.09);
      ball(1.41,1.31,-5.7,.21,.24,.21,iron,.09);
      for(let j=0;j<126;j++){
        const x=(hs(j,6)-.5)*15,z=hs(j,5)*7-1.94;
        if(abs(x)<2)continue;
        limb([[x,0,z],[x+.18*sin(j),.13+hs(j,1)*.52,z]],.042,.011,leaf);
        if(j%4===0)ball(x,.42,z,.042,.06,.041,mint,.07);
      }
      box(-3,0,-.87,.76,1.62,.65,iron,.19);
      for(const s of sides)limb([[-3,.47,-.51],[-3,1.4,-.51],[-3+s*.21,1,-.51]],.033,.018,mint);
      L([0,2,1],6,.6);L([-3,1.4,0],4,.89);L([-2,4,-2],5,.85);L([1,3,2],7,.58);
      haze([1,1,-8],5,.033,'#267869');
      for(let j=0;j<7;j++){
        face([-1,.065,-6.8-j*.41],[8,0,0],[0,0,-.27],128,4,(i,v)=>hs(i,j)>.23&&v<2?0x84b9a2:null,'wake');
      }
      // Layered nave, twin aisles and a steeple. Water occludes submerged vertices.
      for(const [x,z,w,y] of [[3,-12,6,5],[.55,-10.8,1.45,6.6],[5.45,-10.8,1.45,6.6],[3,-10.3,2.9,8.6]]){
        const masonry=(i,j)=>{
          const a=abs(i-38),r=hypot(a,j-102);
          if(j<12+a*1.26)return null;
          if(abs(j-12-a*1.26)<3||j%43<2||a>34)return 0x375050;
          if(r<17&&r>3&&abs(sin(Math.atan2(j-102,i-38)*5))>.27)return 0xffc054;
          if(j>133+abs(a-12)*2&&j<176&&abs(a-12)<7)return a%5===0?0x385944:0xe69738;
          return j%6===0||(i+floor(j/6)*6)%12===0?0x0b161f:hs(i,j)>.6?0x173034:0x112327;
        };
        pane(x,-.25,z,w,y,77,200,masonry,'church');
        for(const s of sides)face([x+s*w/2,-.25,z],[0,0,-1.4],[0,y*.69,0],24,96,(i,j)=>j%7?0x091d24:0x172b32,'church');
      }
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
        const dy=steam ? -.91*((t*.36+n*.618)%1)
          : church ? (sin(PI*.5*Math.max(0,(rise-.12)/.88))-1)*9
          : state===phase ? 0 : -18;
        for(let j=c.first;j<c.end;j++){
          const k=(j-c.first)*5;
          verts[j*5+1]=rest[n][k+1]+dy;
          const x=rest[n][k], y=rest[n][k+1];
          if(/^(bronze|striker)/.test(c.id)){
            verts[j*5]=-2+(x+2)*cos(swing)-(y-4.45)*sin(swing);
            verts[j*5+1]=4.45+(x+2)*sin(swing)+(y-4.45)*cos(swing);
          }else if(c.id.startsWith('rope')){
            verts[j*5]=x+(x<0?2.06*sin(swing):pull);
            verts[j*5+1]=y+(x<0?2.06*(1-cos(swing)):-pull*.44);
          }else if(c.id.startsWith('sleeve')&&y<1){
            verts[j*5]=x+pull;
            verts[j*5+1]=y-pull*.44;
          }else if(c.id.startsWith('wake')){
            const f=(rise*2+n*.143)%1;
            verts[j*5+1]=rise>.07&&rise<.99&&f<.85?.066:-1;
            verts[j*5+2]=rest[n][k+2]+f*3;
          }
          if(steam){
            verts[j*5]=x+.055*sin(t*1.8+n+y*6);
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
      if(shimmer){
        drift?.(t);shimmer(sheet,SS,t);elapsed=0;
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
