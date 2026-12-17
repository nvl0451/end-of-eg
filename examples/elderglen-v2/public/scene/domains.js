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
      cam:{target:[0,height,-1],yaw:0,pitch:.135,dist,fov:.89},sun:[-.6,.78,.28],sunK:.24,amb:.15,sky:.06,aoK:.45,
      hotspots:points.map(([id,label,x,y,z])=>({id,label,x,y,z}))};
  }
  const META={
    hut_in:place('hut_in','hut_in','herbalist_shack',"Elyra’s Stillroom",41,9.3,1.98,
      [[-1.42,.4,15],[2,.5,-28],[-2.8,2,40],[1,2,-30],[3.6,1,-45]],
      [['hearth','The green still',-3,1.4,-3],['shelves','Nightshade press',3,2,-4],['table','Herbarium',0,1,-1.7],['ward','Rowan lattice',0,3,-5],['go_square','Door to the mere',5,1,2]]),
    castle_in:place('castle_in','castle_in','lord_castle','Hall of the Shed Skin',53,12,2.95,
      [[0,-3.3,0],[2.5,-2,-30],[-2.5,-2,25],[4,1,-35],[-4,1,35],[-2,2,35],[0,2,0],[2,2,-30]],
      [['throne','The coiled throne',0,2,-6],['banner_w','Harmon standard',-3,4,-6],['table','Treaty table',-4,1,-.8],['solar','Lady’s solar',6,3,-4],['go_square','Keep gate',0,1,5]]),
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
      const {wood,stone,face,pane,haze,limb,candle,arch,floorboards,carpet,table,box,tube,ball,L,hs}=h;
      floorboards(12,12,wood);
      box(0,0,-5.7,12,9,.35,wood,.45);
      carpet(0,1.2,3.8,6,true);
      // The window grows out of the sill. The trunk and ribs sit in front of the glass.
      pane(0,1.53,-5.37,4,4,164,164,(i,j)=>{
        const x=i-82,y=j-82,d=hypot(x,y),a=Math.atan2(y,x);
        if(d>81)return null;
        if(d>76||abs(d-62)<1.2||d>62&&abs(sin(a*16))<.13)return 0x37171a;
        if(d>64&&d<74)return sin(a*32)>.25?0xffbe55:0xb04e21;
        const k=floor(4.4-d*.054+hs(i,j,1)+.26*sin(i*.4+j*.08));
        return [0x803022,0xba4b20,0xe37728,0xffaa39,0xffd568,0xffed9b][Math.max(0,k)];
      });
      limb([[0,1.43,-5.1],[-.27,2,-5],[.13,3,-5.08],[-.17,3.6,-5.1],[.24,4.22,-5.1],[.4,5.48,-5.12]],.23,.035,black);
      for(const s of sides){
        for(let i=0;i<4;i++){
          const y=2.2+i*.55;
          limb([[0,y,-5],[s*.65,y+.17,-5.07],[s*(1.12-.12*i),y+.63,-5.05],[s*(2-.16*i),y+.92,-5.07]],.115,.018,black);
        }
        for(const z of [-4.7,-.6,2.9]){
          limb([[s*5.2,0,z],[s*4.85,2.5,z+.2],[s*5,4,z],[s*3.4,5.46,z],[0,6.35,z]],.44,.2);
          limb([[s*5.1,2,z],[s*4,4,z-.15],[s*2,5.25,z-.24],[s*.3,6.3,z]],.21,.04);
          for(let i=0;i<26;i++){
            const x=s*(2+3*hs(i,z)),y=5.52-(abs(x)-2)*.33,l=.18+hs(i,z,4)*1.13;
            limb([[x,y,z],[x+.07,y-l*.6,z],[x-.03,y-l,z]],.06,.01,leaf);
          }
        }
      }
      L([0,3.3,-4.32],5,.97); haze([0,3.5,-4.6],2.55,.058,'#db6b22');
      // Copper still, masonry firebox and suspended kettle
      box(-3.3,0,-4.65,3.1,6.4,1,stone,.27);
      arch(-3.26,3.52,-3.97,1.32,.19,bark);
      box(-3.3,.04,-3.4,2.75,.39,2,stone,.21);
      for(let i=0;i<16;i++){
        const x=-3.3+(hs(i,1)-.5)*1.46;
        tube([x,.42,-3.3],[x+.1,.51+hs(i,2)*.55,-3.25],.14,.02,flame,.09);
      }
      ball(-3.3,1.1,-3.18,.88,.61,.8,iron,.12);
      ball(-3.3,1.52,-3.18,.83,.135,.78,gold,.085);
      ball(-3.3,1.62,-3.18,.76,.09,.69,mint,.084);
      for(const s of sides)limb([[-3.3+s*.8,1.4,-3.18],[-3.3+s*.94,1.74,-3.18],[-3.3+s*.35,3.44,-3.18]],.044,.025,gold);
      L([-3.3,2,-2.8],3.7,1.26);haze([-3.3,1.92,-3.18],1.18,.21,'#48ed91');
      for(let i=0;i<23;i++)pane(-3.9+1.2*hs(i,1),1.69+hs(i,7)*1.2,-3,.075,.09,3,4,(a,b)=>a===1||b===2?0xa9ffad:null,'steam');
      // Herb press
      for(const x of [1.91,3.55,5.16])box(x,0,-4.22,.16,4.5,.58,bark,.18);
      function flask(x,y,z,r,i){
        const m=[mat(29,30,31,32),mat(18,19,23,24),mat(2,3,4,6),mat(10,12,16,17)][i%4];
        ball(x,y+r,z,r,r*1.18,r,m,.079);
        tube([x,y+r,z],[x,y+r*2.85,z],r*.54,r*.38,m,.074);
        ball(x,y+r*2.9,z,r*.44,.05,r*.44,gold,.07);
        ball(x-r*.41,y+r*1.46,z+r*.84,.022,.045,.02,glow(33),.044);
      }
      for(let j=0;j<5;j++){
        const y=.44+j*.78;
        box(3.55,y,-4.31,3.5,.11,.73,wood,.13);
        for(let i=0;i<8;i++)flask(2.16+i*.39,y+.107,-4.16,.098+.098*hs(i,j),i+j*3);
      }
      for(let i=0;i<11;i++){
        const x=1.38+i*.36,y=4.8-hs(i,5)*.8;
        limb([[x,5.55,-3.2],[x,y,-3.2]],.025,.024,gold);
        for(let k=-2;k<=2;k++){
          limb([[x,y,-3.2],[x+k*.105,y-.53,-3.2]],.025,.066,leaf);
          ball(x+k*.104,y-.54+hs(i,k)*.19,-3.18,.056,.13,.06,i%3?leaf:mat(22,23,24),.079);
        }
      }
      table(0,-1.7,2.54,1.2);
      for(const s of sides){
        face([0,1.12,-1.1],[s*.53,.09,0],[0,.17,-.76],38,52,(i,j)=>{
          if(i<2||j<2||i>35||j>49)return 0x7d391d;
          if(i>5&&i<32&&j%4===0&&hs(i,j)>.2)return 0x633122;
          return hs(i,j)>.5?0xe1ad60:0xd39b50;
        });
        candle(s*.83,1.04,-1.6,s>0?.46:.26);flask(s*1,1.04,-1.26,.14,s+1);
      }
      L([0,1.64,-1.21],3,1.14);L([3,3,-2.8],4,1.07);
      for(const s of sides){
        table(s*4.8,1.9,1.63,3.4);
        for(let j=0;j<6;j++){flask(s*(4.4+hs(j,s)*.6),1.04,.5+j*.5,.15+hs(j,9)*.13,j);candle(s*4.18,1.04,.65+j*.45,.45*hs(j,8)+.12);}
        L([s*4,1.83,1.58],3.8,1.24);
        haze([s*4,1.65,1.47],.86,.18,'#ff912a');
      }
      h.intervention(0,2,-4.89,2.7,2.85,'lattice');
    },
    castle_in(h){
      const {wood,stone,face,pane,haze,limb,candle,arch,floorboards,carpet,table,box,tube,ball,L,hs}=h;
      floorboards(20,18,stone);
      box(0,0,-8,20,10,.5,stone,.55);
      carpet(0,1.4,3.8,11,false);
      for(let j=0;j<4;j++)box(0,j*.22,-5.95,6-j*.68,.22,4-j*.62,stone,.28);
      // Choir of narrow lancets behind the throne
      for(let i=-3;i<=3;i++){
        const x=i*.65,y=8.6-abs(i)*.56;
        pane(x,1.3,-7.59,.55,y-1.3,25,180,(u,v)=>{
          if(v<abs(12-u)*1.8)return null;
          if(u%12===0||(v+u)%24===0||(v-u)%24===0)return 0x233141;
          return [0x193243,0x36647a,0x75b1b8,0xb2e9d2][Math.max(0,floor(2.86-v*.015+hs(u,v)))];
        });
      }
      arch(0,8.9,-7.36,2.52,.27,black);
      haze([0,5,-6.8],3.7,.095,'#3f8796');
      for(const s of sides){
        // Galleries and stairs leading up to the solar
        for(let i=0;i<11;i++)box(s*7,0,1-i*.59,3.2,.23*(i+1),.6,stone,.35);
        for(const z of [-6.9,-2.5,2.4,5.4]){
          const x=s*5.2;
          box(x,0,z,1.15,.52,1.2,stone,.29);
          tube([x,.5,z],[x,7.88,z],.46,.32,stone,.31);
          for(const y of [.65,1,4.7,5,6.7])box(x,y,z,1,.13,1,gold,.19);
          limb([[x,4.9,z],[x*.86,6.6,z],[x*.54,7.86,z],[0,9,z]],.26,.14,iron);
          limb([[x,4.9,z],[s*6,6.42,z],[s*8.7,7.55,z]],.24,.15,iron);
        }
        arch(s*7,7.2,-6.32,1.52,.26,iron);
        for(let i=-1;i<=1;i++)box(s*7+i*.55,2.5,-6.68,.37,3.2-abs(i)*.75,.15,glow(4,5),.19);
        for(const x of [s*3.48,s*8.72]){
          pane(x,2.15,-6.72,1.8,5.76,66,201,(u,v)=>{
            const a=u-33;
            if(v>200-abs(a)*.95)return null;
            if(abs(a)>29||v>194-abs(a)*.95)return 0xbc823e;
            if(v>45&&v<141&&abs(a-14*sin(v*.094))<4.6-(v-45)*.032||hypot(a+8,v-44)<9||abs(abs(a)+abs(v-85)*.45-27)<1)return 0xf1ad4a;
            return [0x430d20,0x721226,0x9b192a,0xb12b30][floor(1.48+1.15*sin(u*.4)+hs(u,v))];
          });
          tube([x-1,7.91,-6.71],[x+1,7.91,-6.71],.072,.072,gold,.15);
        }
        for(const z of [-4,1.9]){
          const x=s*4.3;
          box(x,0,z,.62,1.35,.61,iron,.21);
          ball(x,1.41,z,.53,.27,.54,gold,.14);
          for(let i=0;i<12;i++){
            const dx=hs(i,z)-.5;
            tube([x+dx*.7,1.55,z+.27*sin(i)],[x+dx*.6+.09,1.7+hs(i,5)*.8,z],.12,.01,flame,.09);
          }
          L([x,2.4,z],4,1.15);haze([x,2,z],1.04,.16,'#f77a26');
        }
        table(s*3.62,-.91,1.7,3.24);
        for(let i=0;i<5;i++){
          candle(s*3.96,1.04,-2.26+i*.59,.25+hs(i,8)*.48);
          ball(s*3.25,1.07,-2+i*.61,.25,.045,.24,gold,.09);
        }
        // Paired snakes rise out of the seat rails
        limb([[s*.82,.9,-5.21],[s*.86,1.66,-5.2],[s*1.14,2,-5.94],[s*1.24,2.96,-6.2],[s*.91,3.66,-6.1],[s*.53,3.79,-5.98]],.18,.104,gold);
        ball(s*.49,3.77,-5.94,.26,.13,.2,gold,.085);
        ball(s*.44,3.8,-5.75,.042,.038,.03,glow(26),.05);
        L([s*1.52,2.65,-4.73],3.5,1.03);
      }
      box(0,.88,-5.86,1.73,.65,1.47,iron,.16);
      box(0,1.52,-5.86,1.52,.16,1.32,wine,.13);
      box(0,1.52,-6.37,1.55,1.87,.21,wine,.15);
      for(let i=-4;i<=4;i++)tube([i*.18,3,-6.43],[i*.26,4.9-abs(i)*.37,-6.42],.105,.01,gold,.09);
      h.intervention(0,1.65,-5.97,1.37,1.62,'seal');
      L([0,5,-4.8],7,.69);L([0,3.4,2],7,.63);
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
      if(kind==='seal')return r<23?(abs(a-10*sin(j*.17))<3||r>20?0xf9bd57:0x891f29):null;
      return j%44<5||abs(i-j*.79)<5||abs(80-i-j*.79)<5?0x905330:i%9<2?0x180f15:0x3c2220;
    },'intact');
    h.pane(x,y,z+.03,w,d,81,104,(i,j)=>kind==='gate'&&j>57?(j%19<3?0x885738:0x321f24):abs(i-40)<2&&j>32&&j<72||abs(j-48)<2&&abs(i-40)<12?0xafe68a:null,'mended');
  }

  function effects(W, SS){
    const sheet=W.spriteSurfaces;
    if(!sheet)return;
    const verts=sheet.vertices, charts=sheet.surfaceCharts.filter(c=>/^(church|bronze|rope|striker|sleeve|wake|steam|intact|mended)-/.test(c.id));
    if(!charts.length)return;
    const rest=charts.map(c=>verts.slice(c.first*5,c.end*5));
    let state=0, rise=0, last=-1, elapsed=0;
    function move(t){
      const swing=.32*sin(25*rise)*Math.exp(-4*rise)*(1-rise);
      const pull=.37*sin(PI*Math.min(1,rise*5));
      charts.forEach((c,n)=>{
        const steam=c.id.startsWith('steam'),church=c.id.startsWith('church');
        const dy=steam ? .16*sin(n+t*2) : church ? (sin(PI*.5*Math.max(0,(rise-.12)/.88))-1)*9:(c.id.startsWith('mended')?state!==2:state!==0)?-18:0;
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
          if(steam)verts[j*5]=rest[n][k]+.08*sin(t*1.8+n);
        }
      });
      SS.markGeometryDirty(sheet,{first:charts[0].first,count:charts[charts.length-1].end-charts[0].first});
    }
    W.setDomainState=(value,instant=false)=>{
      state=value||0; elapsed=0;
      if(!state||instant)rise=state?1:0;
      move(0);
    };
    move(0);
    const anim=W.anim||{}, update=anim.update;
    W.anim=anim;
    anim.update=function(dt,t){
      update?.call(anim,dt,t);
      elapsed+=Math.max(0,dt||0);
      if(!Number.isFinite(t)||floor(t*24)===last)return;
      last=floor(t*24);
      if(state&&rise<1)rise=Math.min(1,rise+elapsed/5.6);
      else if(W.spaceId!=='hut_in')return;
      elapsed=0;
      move(t);
    };
  }



  function buildSpace(def, seed, opts) {
    opts = opts || {};
    const kit = opts.kit, G = opts.G || root.EGCast;
    const PAL = G && G.padPalette ? G.padPalette(ENV) : ENV.slice();
    const KIT = kit.KIT, V = KIT.V;
    const B = kit.makeBuilder(seed || def.seed || 7, PAL), S = KIT.sculpt(kit.makeSculpt(B));
    const HK = 32;
    S.pixel = true; S.pixelSize(HK);
    S.sun = V.norm(def.sun || [0.25, 0.85, 0.4]); S.sunK = def.sunK == null ? 0.1 : def.sunK; S.amb = def.amb == null ? 0.16 : def.amb; S.sky = def.sky == null ? 0.06 : def.sky; S.aoK = def.aoK == null ? 0.24 : def.aoK;
    const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
    const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
    // RS = authored splat density factor; opts.spacing coarsens everything for phone / low detail (1.55 → ~2.4x fewer splats).
    // RF is mutable: cast sculpting temporarily restores the authored density (DS) so people stay crisp.
    const RS = 0.64, SP = opts.spacing != null ? +opts.spacing : 1; let RF = RS * SP;
    const box = (x, yBase, z, w, hgt, d, mat, res, tag) => S.box([x, yBase + hgt / 2, z], [w / 2, hgt / 2, d / 2], mat, { res: (res || 0.14) * RF, ...(tag ? { tag } : {}) });
    const ball = (x, y, z, rx, ry, rz, mat, res, tag) => S.ball([x, y, z], [rx, ry, rz], mat, { res: (res || 0.12) * RF, ...(tag ? { tag } : {}) });
    const tube = (a, b, r1, r2, mat, res, tag) => S.tube([a, b], r1, r2, mat, { res: (res || 0.12) * RF, ...(tag ? { tag } : {}) });
    const atlas = kit.SpriteSurface?.make(2048), fog = [];
    const h = { S, B, V, L, box, ball, tube, hs, atlas, fog, KIT };
    tools(h);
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
    const W = B.finish({ cam: Object.assign({ sway: 0 }, def.cam), detail: HK, radius: def.radius || 9, dither: 0.17, volumeQuality: { scale: 4, steps: 10 }, atmosphere: fog, ...(atlas ? { spriteSurfaces: atlas.finish() } : {}), look: { pixel: true } });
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
    effects(W, kit.SpriteSurface);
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
