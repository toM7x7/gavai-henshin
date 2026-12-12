import {sculpt} from './personal.js';
import {prepareFinish} from './finish.js';
import {buildFace} from './face.js';
// Parametric form study. Millimetres, +Y up and +Z forward. Each closed
// shell has its own index range. Merge by finish to keep draw calls bounded.
import { design } from './recipe.js';

export function buildSuit(input, wearing=false) {
  const recipe = design('',input);
  const air = recipe.style === 'aero', shell = recipe.style === 'carapace';
  const fitted=recipe.edition>=4;
  const track=wearing||recipe.edition>=5;
  const screen=recipe.expression!=='legacy';
  const modern=recipe.motif!=='classic';
  const bolt=recipe.motif==='bolt', moon=recipe.motif==='moon';
  const b = recipe.bulk/100, f = recipe.flare/100;
  const groups = [
    ['undersuit','191d28',.14,.64], ['plate',recipe.color,.62,.29],
    ['edge',shell?'d9b777':'acbfd6',.85,.25], ['inset','354355',.65,.34],
    ['signal',recipe.light,.32,.2], ['glass','091323',.46,.13],
  ].map(([name,color,metal,rough]) => ({name,color,metal,rough,positions:[],indices:[]}));
  // Bake a small value ramp into paint. Independent of lighting, no UV atlas.
  if(modern)groups[1].tint=[];
  if(screen)groups[4].tint=[];
  function paint(group,value) {
    group.tint.push(value,value,value,255);
  }
  const modules = new Set();
  let moduleName = 'body', shells = 0;
  // Row = elevation, radius X, radius Z, center X, center Z, upsweep to
  // the sides, transverse rake. An exponent below one squares the section.
  function loft(mat, rows, n=16, exponent=.88, fixed=false) {
    // Reallocate triangles from rounded seals to the silhouette.
    if(modern){
      if(moduleName==='neck'||moduleName==='belt'||moduleName==='back')n=Math.min(n,10);
      else if(moduleName==='core')n=Math.min(n,16);
      else if(moduleName.startsWith('knee_'))n=Math.min(n,10);
      else if(moduleName.startsWith('arm_'))n=Math.min(n,10);
      else if(moduleName.startsWith('boot_'))n=Math.min(n,12);
      else if(moduleName.startsWith('forearm_'))n=Math.min(n,12);
      else if(n>=16)n-=4;
    }
    // Mixed families can combine the largest chest, pauldrons and boots.
    // Spend fewer segments on the boots, knee seals and neck bellows.
    if(recipe.edition===6){
      if(moduleName.startsWith('boot_'))n=Math.min(n,10);
      if(moduleName==='neck'||moduleName.startsWith('knee_'))n=Math.min(n,8);
    }
    const group = groups[mat];
    const {positions:p,indices:idx} = group;
    const first = idx.length;
    const start = p.length/3;
    const pow = v => Math.abs(v)<1e-10 ? 0 : Math.sign(v)*Math.round(Math.abs(v)**exponent*1e9)/1e9;
    for (const [y,w,d,x=0,z=0,lift=0,rake=0] of rows) {
      for (let i=0; i<n; i++) {
        const a = i * Math.PI*2/n, s = pow(Math.sin(a)), c = pow(Math.cos(a));
        if(group.tint){
          const level=(p.length/3-start-i)/n;
          const shade=level===0 ? .58 : level===rows.length-1 ? .8 : .96;
          paint(group,Math.round(255*shade*(1-.18*Math.abs(s))));
        }
        p.push((x+w*s)/1000,(y+lift*Math.abs(s)+rake*s)/1000,(z+d*c)/1000);
      }
    }
    const end = start+(rows.length-1)*n;
    for (let r=start; r<end; r+=n) {
      for (let i=0; i<n; i++) {
        const a=r+i, k=r+(i+1)%n;
        idx.push(a,k,a+n,k,k+n,a+n);
      }
    }
    for (const [offset,sign] of [[start,-1],[end,1]]) {
      const center=p.length/3;
      if(group.tint)paint(group,sign>0?218:120);
      const [y,,,x=0,z=0,lift=0] = offset===start ? rows[0] : rows.at(-1);
      p.push(x/1000,(y+lift*.5)/1000,z/1000);
      for (let i=0;i<n;i++) idx.push(center,offset+i,offset+(i+n+sign)%n);
    }
    if(track) (group.ranges ??= []).push({part:moduleName,start,end:p.length/3,first,last:idx.length,
      ...(fixed && recipe.edition>=5 ? {fixed:true} : {})});
    shells++;
    modules.add(moduleName);
  }
  // Closed chamfered panels. Points follow the surface in millimetres.
  // The center ridge catches a moving highlight without a normal map.
  function panel(mat,points,depth=12,bevel=3,front=1) {
    const group=groups[mat];
    const {positions:p,indices:idx}=group;
    const first=idx.length,start=p.length/3,n=points.length;
    let x=0,y=0,z=0,area=0;
    for(let i=0;i<n;i++) {
      const [a,b,c]=points[i],next=points[(i+1)%n];
      x+=a/n;y+=b/n;z+=c/n;
      area+=a*next[1]-b*next[0];
    }
    if(area*front<0)points.reverse();
    for(const [scale,dz] of [[.96,-depth],[1,-bevel],[.88,0]]) {
      for(const [a,b,c] of points){
        if(group.tint)paint(group,dz===0?(b>y?255:193):dz===-depth?75:138);
        p.push((x+(a-x)*scale)/1000,(y+(b-y)*scale)/1000,(z+(c-z)*scale+front*dz)/1000);
      }
    }
    const back=p.length/3;
    if(group.tint){paint(group,66);paint(group,242);}
    p.push(x/1000,y/1000,(z-front*depth)/1000,x/1000,y/1000,(z+front*bevel)/1000);
    for(let i=0;i<n;i++){
      const a=start+i,b=start+(i+1)%n;
      for(const k of [0,n])idx.push(a+k,b+k,b+k+n,a+k,b+k+n,a+k+n);
      idx.push(back,b,a,back+1,a+2*n,b+2*n);
    }
    if(track)(group.ranges??=[]).push({part:moduleName,start,end:p.length/3,first,last:idx.length});
    shells++;modules.add(moduleName);
  }
  function gem(s,points,cx,cy,cz,rise,faceted) {
    // Panels behind the lens form the bezel and an opaque gasket.
    const ring=(scale,offset)=>points.map(([x,y,z])=>
      [s*(cx+(x-cx)*scale),cy+(y-cy)*scale,z+offset]);
    panel(2,ring(1.19,-7),26,2);
    panel(5,ring(1.08,-1),15,1);
    const group=groups[4],{positions:p,indices:idx}=group;
    const first=idx.length,start=p.length/3,n=points.length;
    // Wind the domed surface outward on either side of the face.
    const order=ring(1,0);
    if(s===1)order.reverse();
    const optic=recipe.edition>=4;
    const levels=optic?6:4;
    for(let level=0;level<levels;level++) {
      const t=level/(levels-1);
      const scale=optic?[.95,1,.93,.78,.56,.29][level]:[.94,1,.71,.39][level];
      for(let i=0;i<n;i++) {
        const [x,y,z]=order[i];
        const inset=level===0?9:0;
        p.push((s*cx+(x-s*cx)*scale)/1000,(cy+(y-cy)*scale)/1000,
          (z+(cz-z)*(1-scale)+(optic?rise*Math.sqrt(1-scale*scale):rise*t)-inset)/1000);
        // Radial cuts show up even without an environment texture.
        const prism=faceted?((i+level)%2?249:25):([61,246,128,238][i%4]);
        paint(group,optic?[22,39,102,195,245,255][level]:level===0?30:level===1?64:prism);
      }
    }
    const back=p.length/3;
    p.push(s*cx/1000,cy/1000,(cz-29)/1000,s*cx/1000,cy/1000,(cz+rise+(optic ? .6 : 3))/1000);
    paint(group,43);paint(group,optic?255:170);
    for(let i=0;i<n;i++){
      const a=start+i,b=start+(i+1)%n,k=(levels-1)*n;
      for(let j=0;j<k;j+=n)idx.push(a+j,b+j,b+j+n,a+j,b+j+n,a+j+n);
      idx.push(back,b,a,back+1,a+k,b+k);
    }
    if(track)(group.ranges??=[]).push({part:moduleName,start,end:p.length/3,first,last:idx.length});
    shells++;modules.add(moduleName);
  }
  function capsule(m,x,y,z,w,h,d,n=12) {
    loft(m,[[y-h,w*.46,d*.46,x,z],[y-h*.62,w*.88,d*.88,x,z],
      [y,w,d,x,z],[y+h*.68,w*.86,d*.86,x,z],[y+h,w*.4,d*.4,x,z]],n,1);
  }
  function band(m,x,y,z,w,h,d,lift=0,n=16) {
    loft(m,[[y,w*.95,d*.95,x,z,lift],[y+h*.26,w,d,x,z,lift],
      [y+h*.78,w,d,x,z,lift],[y+h,w*.96,d*.96,x,z,lift]],n,.74);
  }
  const chest = 192+40*b, hip = 150+16*b, waist = 122+22*b;
  if(screen){ groups[4].metal=.48;groups[4].rough=.21;groups[4].lens=true; }
  const shoulder = 240+39*b;
  // Flexible core and stacked, chevron-shaped abdominal laminations.
  moduleName='core';
  loft(0,[[816,78,70],[883,hip,101],[980,hip,102],[1060,waist,85],
    [1170,waist+14,98],[1300,chest,132],[1390,chest+8,110],[1442,116,74]],24);
  if (wearing) {
    moduleName='innerHead';
    capsule(0,0,1610,6,91,109,96,20);
    moduleName='neck';
  }
  capsule(0,0,1490,0,72,110,71);
  // A continuous folded sleeve keeps the ridges seated on the joint, with
  // no separate discs floating around the neck or elbows on a narrow fit.
  function pleats(rows) {
    loft(3,rows,10,.91);
  }
  if(fitted){
    const folds=[];
    for(let i=0;i<4;i++){
      const y=1458+i*15;
      folds.push([y,72,71,0,0,4],[y+5,77,74,0,0,5]);
    }
    pleats([...folds,[1518,68,69]]);
  }else for(let i=0;i<5;i++) band(3,0,1450+i*13,0,74,5,71,0,16);
  moduleName='core';
  const layers = air ? 2 : 3;
  if(fitted) {
    // A narrow black waist opens into the rib cage. Expose the stretch
    // material along the sides and leave the large plates to the sternum.
    loft(3,[[1000,hip-8,96],[1048,waist+5,100],[1110,waist+8,109],
      [1187,chest*.83,126,0,0,22],[1224,chest*.85,119]],16);
    for(let i=0;i<layers;i++) {
      const y=1013+i*172/layers,h=172/layers,w=waist*(.78+.12*i);
      const z=130+i*22/layers;
      // Mirrored ends, but a single uninterrupted folded plate at the midline.
      function rib(k,t) {
        const half=[[.79*w*k,y+29,z-17+t],[w*k,y+h+11,z-28+t],[.65*w*k,y+h+19,z-10+t]];
        return [[0,y,z+3+t],...half,[0,y+h-6,z+6+t],
          ...half.reverse().map(([x,a,b])=>[-x,a,b])];
      }
      panel(5,rib(1.05,-6),34,2);
      panel(1,rib(1,0),26,5);
    }
  } else for (let i=0;i<layers;i++) {
    const y=1020+i*174/layers, h=174/layers, w=waist+8+14*i;
    const d=102+i*10;
    const rim = (dy,scale) => [y+dy,w*scale,d*scale,0,6,32];
    loft(2,[rim(0,.94),rim(7,.99),rim(13,.99)],20,.77);
    loft(i%2===0?1:3,[rim(8,.975),rim(16,1.02),rim(h,1.06),rim(h+9,1)],20,.77);
  }
  moduleName='belt';
  if(fitted) {
    // Cant the belt up over the hip, with an inset luminous clasp shaped
    // like a small echo of the mask. Only the glass and the crest stand proud.
    band(3,0,952,0,hip+6,58,116,17,14);
    band(2,0,973,0,hip+8,13,118,16,14);
    const badge=air ? [[-62,13],[26,39],[62,21],[43,-11],[-33,-34]] :
      shell ? [[-56,17],[-32,38],[32,38],[56,17],[47,-13],[0,-42],[-47,-13]] :
      [[-65,22],[-28,39],[28,39],[65,22],[47,-12],[0,-43],[-47,-12]];
    for(const [m,k,z] of [[5,1.12,128],[2,1,138],[1,.82,144],[5,.66,151],[4,.43,155]]){
      panel(m,badge.map(([x,y])=>[k*x,983+k*y,z-Math.abs(x)*.11*k]),m===5?24:16,2);
    }
  }else{
    band(3,0,975,0,hip+6,52,112,2,24);
    band(2,0,987,0,hip+8,26,114,2,24);
    band(0,0,966,113,63,66,18,0,8);
    band(2,0,973,125,53,52,17,0,8);
    band(5,0,984,141,36,30,8,0,8);
    band(4,0,995,150,23,6,3,0,8);
  }
  moduleName='chest';
  const slope = air?42:shell?61:78;
  const chestRow = (y,w,d,lift) => [y,chest*w,d,0,6,lift];
  if(fitted){
    // Raise the lower edge at the armpits, crown the pectorals and let
    // the clavicle fall away under the shoulder caps.
    loft(3,[chestRow(1144,.69,133,77),chestRow(1160,.76,145,81),chestRow(1194,.89,145,70)],20);
    loft(1,[chestRow(1158,.7,143,79),chestRow(1191,.86,158,72),chestRow(1288,.96,171,37),
      chestRow(1364,1.01,151,4),chestRow(1435,.91,123,-28),chestRow(1464,.47,88,-20)],28,.84);
    loft(3,[[1425,121,97],[1450,104,94,0,0,20],[1464,92,86,0,0,22]],20);
  }else{
    loft(2,[chestRow(1148,.83,141,slope),chestRow(1162,.89,150,slope),chestRow(1190,.94,151,slope)],24,.79);
    loft(1,[chestRow(1160,.88,149,slope),chestRow(1182,.95,159,slope),
      chestRow(1296,1.02,173,30),chestRow(1365,1.03,154,22),
      chestRow(1408,.95,124,16),chestRow(1457,.5,92,0)],28,shell?1:.77);
    band(3,0,1440,0,114,32,101,0,24);
    band(2,0,1464,0,108,8,96,0,24);
  }
  // Central keystone with a contrasting recessed seat.
  if(screen && !shell && !air){
    // The inset has three concentric bezels and a faceted, recessed light.
    const outline=[[0,1231,190],[-56,1327,197],[-27,1366,193],[27,1366,193],[56,1327,197]];
    const bezel=(k,z)=>outline.map(([x,y,p])=>[x*k,1308+(y-1308)*k,p+z]);
    panel(3,bezel(1.27,-4),45,6);
    panel(2,bezel(1.09,8),25,4);
    panel(5,bezel(.88,11),16,3);
    gem(1,bezel(.675,17),0,1311,223,8,true);
  }else if (!air && !shell) {
    for (const [m,z,k] of [[3,163,1.2],[2,181,1],[5,192,.81],[4,202,.66]]) {
      loft(m,[[1310-81*k,4,5,0,z-13],[1310+12*k,58*k,17*k,0,z],
        [1310+58*k,34*k,11*k,0,z-9]],8,.78);
    }
  } else if (air&&screen) {
    if(fitted){
      // A broad sash follows the chest in depth and turns over the shoulder.
      for(const [m,pad,z] of [[3,17,-7],[2,12,2],[4,0,10]]){
        const row=(y,x,w,p)=>[y,w+pad,15,x*chest/216,p+z,0,-8];
        loft(m,[row(1182,-90,5,140),row(1240,-49,28,169),row(1315,25,38,182),
          row(1384,109,34,144),row(1423,160,22,101),row(1442,180,11,65)],10,.65);
      }
    }else for(const [m,pad,z] of [[3,10,-4],[2,6,1],[4,0,8]]){
      loft(m,[[1184,5+pad,9,-86,153+z],[1246,19+pad,11,-34,178+z],[1315,25+pad,13,35,177+z],
        [1383,22+pad,12,118,149+z],[1421,11+pad,13,181,98+z]],10,.61);
    }
  } else if (air) {
    // Follow the chest curvature; seat the stripe in the plate at both ends.
    loft(4,[[1195,3,5,-64,159],[1225,9,7,-35,174],[1260,15,8,-2,179],
      [1302,17,8,36,180],[1345,14,8,79,165],[1380,12,8,108,144],
      [1410,8,7,137,114],[1422,3,4,149,94]],10);
  } else if(!screen) {
    loft(2,[[1162,3,4,0,155],[1288,6,6,0,181],[1374,5,5,0,160],[1440,3,4,0,111]],8);
  }
  moduleName='back';
  loft(3,[[1166,76,23,0,-121],[1296,101,44,0,-139],[1390,85,38,0,-126],[1438,53,24,0,-90]],12);
  for(let i=0;i<4;i++) band(i===3?4:0,0,1245+i*31,[-174,-181,-180,-171][i],55,12,9,9,12);
  moduleName='helmet';
  if(screen)buildFace(recipe.parts?{...recipe,style:recipe.parts.head}:recipe,{loft,panel,capsule,gem});
  else {
    loft(1,[[1505,48,58,0,27],[1520,76,84,0,20],[1586,105,105,0,8],
      [1644,111,115],[1690,99,104],[1721,70,76],[1734,33,39]],28,.94);
    // Wraparound dark visor, silver lower rim and narrow luminous brow.
    const visor = (y,w,d,z,lift)=>[y,w,d,0,z,lift];
    loft(2,[visor(1513,26,31,91,16),visor(1530,59,44,82,27),
      visor(1576,99,54,60,36)],24,.81);
    loft(5,[visor(1525,30,32,96,18),visor(1550,72,53,84,25),
      visor(1604,108,82,56,26),visor(1633,106,76,53,25),
      visor(1648,89,62,48,24)],28,.83);
    loft(4,[visor(1622,106,75,59,27),visor(1629,107,76,58,27)],24,.84);
    loft(1,[visor(1630,106,76,57,27),visor(1643,104,76,53,25),
      visor(1688,88,75,31,10),visor(1728,48,52,16,0)],24,.88);
    loft(shell?2:4,[[1631,3,3,0,135],[1675,air?7:12,6,0,118],
      [1723,7,7,0,71],[1737,4,8,0,0]],8);
  }
  for (const s of [-1,1]) {
    const plate=(mat,points,...args)=>panel(mat,points.map(([x,y,z])=>[s*x,y,z]),...args);
    const side = s<0?'R':'L';
    moduleName='helmet';
    if(!screen){
      capsule(3,s*103,1593,-4,16,42,39);
      const hornX=shell?14:air?75:51;
      if(!modern||shell)loft(2,[[1600,8,7,s*(shell?22:65),114],[1658,17,14,s*hornX,103],
        [1707,12,16,s*(hornX+22),55],[1730+f*(shell?115:72),2,3,s*(hornX+13+48*f),16]],10);
      if(modern){
        // Double brow, split cheek plates and a lit slit behind the eye socket.
        const tip=bolt?1621:moon?1633:1617;
        plate(2,[[5,1607,144],[46,1628,137],[96,1653,97],[83,1630,116],[30,1601,143]],13,2);
        plate(4,[[11,1597,146],[34,1607,145],[87,tip,116],[70,1599,132],[35,1586,145]],11,2);
        plate(1,[[17,1551,139],[30,1573,143],[93,1602,109],[86,1564,115],[39,1532,138]],18,4);

        plate(2,[[1,1512,131],[2,1570,151],[16,1555,153],[17,1523,142]],9,2);
        if(!shell) {
          const peak=moon?111:bolt?142:95;
          plate(3,[[57,1632,125],[64,1677,103],[peak,1710+f*76,38],[101,1667,79],[83,1640,113]],22,4);
          plate(2,[[63,1641,128],[70,1679,108],[peak,1727+f*78,41],[94,1672,96],[76,1646,120]],19,3);
        }
        plate(3,[[57,1536,130],[84,1562,121],[104,1592,82],[93,1547,98],[66,1525,109]],16,2);
        plate(2,[[59,1537,132],[81,1557,126],[96,1579,106],[81,1548,123]],10,1);
        plate(3,[[7,1515,129],[15,1574,144],[34,1560,145],[47,1537,139],[28,1515,131]],12,2);
        if(bolt)plate(4,[[25,1651,133],[37,1684,112],[67,1712,80],[51,1670,123]],12,2);
        else if(moon)plate(4,[[11,1658,131],[14,1692,107],[39,1712,87],[23,1684,114]],10,2);
        else plate(4,[[12,1656,132],[30,1673,124],[52,1703,95],[28,1662,134]],10,2);
      }
    }
    moduleName='chest';
    if(screen){
      const panelAt=(m,points,d,h)=>plate(m,points.map(([x,y,z])=>[x*chest/216,y,z]),d,h);
      if(air){
        // The diagonal chest band crosses a broad field of paint. Leave room
        // for the band; the two halves are deliberately not mirror copies.
        panelAt(3,[[3,1391,156],[61,1447,111],[129,1471,63],[100,1411,136]],34,3);
        panelAt(1,[[9,1392,165],[111,1476,87],[141,1485,50],[124,1437,108],[51,1387,164]],32,4);
        if(s<0){
          panelAt(2,[[40,1254,188],[120,1320,183],[210,1351,130],[166,1302,162],[64,1240,186]],20,3);
          panelAt(3,[[61,1276,187],[119,1356,177],[196,1380,120],[123,1322,186]],22,3);
        }else{
          panelAt(3,[[5,1199,177],[83,1265,189],[191,1326,140],[158,1272,167],[49,1213,182]],26,3);
          panelAt(2,[[32,1204,173],[91,1254,184],[157,1283,164],[106,1240,179]],16,2);
        }
      } else if(shell){
        // Plain jewel-like wing cases, gold seat and high collar.
        panelAt(2,[[4,1368,171],[12,1422,141],[116,1485,85],[150,1466,69],[117,1402,135]],25,4);
        panelAt(1,[[11,1384,175],[29,1422,152],[111,1475,98],[133,1462,88],[101,1406,150]],21,4);
        if(fitted) {
          // Contoured wing cases converge at the sternum rather than
          // continuing straight down into the belly.
          for(const [m,k,z] of [[2,1,0],[1,.90,16]]){
            const row=(y,w,d,p)=>[1300+(y-1300)*k,w*k,d*k,s*(w+4)*chest/216,p+z];
            loft(m,[row(1171,10,14,146),row(1247,75,57,141),row(1331,99,78,130),
              row(1389,94,56,126),row(1414,62,24,116)],22,.78);
          }
        } else for(const [m,k,z] of [[2,1,0],[1,.91,17]]){
          const row=(y,x,w,d,p)=>[1310+(y-1310)*k,w*k,d*k,s*x*chest/216,p+z];
          loft(m,[row(1177,31,18,24,147),row(1253,90,82,53,143),row(1328,105,103,74,133),
            row(1392,99,94,63,122),row(1416,87,54,26,115)],22,.73);
        }
      }else if(fitted){
        // The collar, vanes and lower cuirass meet at the gem. Each
        // tier opens toward the deltoid with a shallow dark reveal.
        panelAt(3,[[34,1306,172],[45,1403,141],[122,1466,76],[217,1394,72],[178,1280,103],[62,1240,164]],41,5);
        panelAt(1,[[24,1367,191],[57,1435,147],[109,1490,69],[166,1460,79],[199,1416,107],[91,1380,175]],35,6);
        panelAt(2,[[35,1356,197],[77,1402,176],[147,1428,128],[103,1394,177],[52,1346,199]],17,3);
        panelAt(1,[[53,1321,198],[103,1378,180],[194,1426,106],[213,1376,97],[147,1358,164],[76,1310,201]],29,6);
        panelAt(5,[[44,1292,186],[134,1345,177],[210,1365,97],[190,1323,109],[67,1280,172]],23,2);
        panelAt(1,[[37,1281,199],[124,1332,182],[212,1354,114],[191,1288,135],[117,1274,181],[45,1230,191]],32,6);
        panelAt(1,[[2,1164,163],[26,1239,194],[112,1264,184],[183,1279,136],[139,1238,162],[52,1198,181]],26,5);
        panelAt(2,[[27,1181,176],[75,1217,184],[170,1258,141],[117,1221,171]],20,3);
      }else{
        // Three overlapping vanes with exposed black joins radiate from the core.
        panelAt(3,[[25,1352,168],[90,1447,95],[166,1446,64],[198,1375,93],[100,1294,164]],36,4);
        panelAt(1,[[26,1358,190],[90,1460,134],[153,1476,85],[190,1415,120],[91,1372,176]],31,5);
        panelAt(2,[[41,1353,206],[91,1391,183],[189,1424,111],[134,1384,175],[79,1350,199]],24,3);
        panelAt(1,[[54,1324,199],[132,1381,165],[194,1403,119],[208,1358,127],[125,1323,185],[68,1301,194]],27,6);
        panelAt(5,[[47,1306,190],[127,1324,176],[202,1351,118],[187,1312,128],[73,1276,177]],22,3);
        panelAt(1,[[38,1284,196],[119,1310,189],[202,1333,150],[189,1274,153],[116,1268,179],[56,1255,191]],24,5);
        panelAt(1,[[22,1221,181],[39,1264,190],[110,1254,181],[160,1222,153],[57,1188,167]],25,4);
        panelAt(2,[[21,1180,173],[51,1223,194],[135,1245,177],[92,1211,185]],20,3);
      }
    } else {
      if(modern){
        const width=chest/216;
        const wing=(material,points,d,h)=>plate(material,points.map(([a,y,z])=>[a*width,y,z+(shell?24:0)]),d,h);
        // Swept collar segments flank a different core for each silhouette.
        wing(3,[[10,1370,169],[57,1420,140],[120,1441,103],[83,1391,160],[53,1360,178]],19,3);
        wing(1,[[3,1385,171],[5,1429,131],[75,1443,114],[42,1402,164]],23,4);
        for(let i=0;i<3;i++){
          const a=16+i*14;
          wing(5,[[a,1384+i*9,190-i*6],[a+7,1402+i*9,181-i*8],[a+15,1405+i*9,179-i*8],[a+6,1386+i*9,191-i*6]],22,1);
        }
        wing(3,[[37,1345,178],[91,1417,141],[174,1438,105],[201,1387,110],[118,1342,175],[60,1311,188]],32,5);
        wing(2,[[48,1346,192],[113,1407,159],[181,1420,125],[148,1390,148],[87,1346,187]],18,3);
        wing(1,[[60,1310,195],[129,1363,177],[204,1390,121],[186,1327,150],[96,1293,189]],27,5);
        wing(4,[[67,1310,197],[103,1326,199],[171,1360,164],[138,1331,184],[99,1311,201]],10,2);
        wing(3,[[17,1202,169],[78,1260,179],[195,1324,131],[173,1261,146],[94,1219,168]],25,3);
        wing(1,[[33,1219,177],[91,1268,184],[173,1304,158],[136,1260,179],[82,1234,185]],20,5);
        wing(2,[[43,1185,170],[121,1223,164],[181,1269,141],[149,1231,159],[71,1189,173]],13,2);
        if(shell)wing(4,[[9,1299,171],[24,1328,187],[46,1324,185],[18,1274,182]],18,2);
        if(air)wing(2,[[104,1272,186],[176,1314,154],[222,1348,95],[195,1299,144]],20,3);
      }
      if (shell) {
        loft(1,[[1197,7,8,s*29,152],[1255,69,38,s*85,148],[1321,103,64,s*107,126],
          [1378,91,57,s*104,112],[1431,41,22,s*77,88]],24,1);
      } else if(!air) {
        loft(2,[[1294,6,5,s*54,179],[1332,34,8,s*92,172,0,s*16],
          [1406,22,9,s*171,96,0,s*8]],8);
      }
    }
    if(modern) {
      moduleName='core';
      if(fitted){
        const w=waist;
        // Metal stays follow the external obliques into the side of the belt.
        plate(3,[[.45*w,1034,116],[.76*w,1113,110],[w+21,1207,88],[w+12,1114,62],[w,1064,61]],23,3);
        plate(2,[[.51*w,1040,120],[.7*w,1094,117],[w+20,1197,90],[w-3,1115,102]],18,3);
        plate(1,[[.83*w,1051,92],[w+5,1113,91],[w+25,1169,66],[w+9,1077,61]],20,4);
      }else for(let i=0;i<layers;i++){
        const y=1025+i*174/layers,z=119+i*10;
        plate(3,[[8,y,z],[43,y+10,z],[117,y+41,z-29],[92,y+20,z-13],[25,y-2,z]],13,2);
        plate(1,[[21,y+17,z+1],[54,y+49,z],[109,y+58,z-22],[77,y+30,z-6]],21,3);
      }
      moduleName='back';
      plate(2,[[41,1202,-131],[77,1356,-164],[162,1436,-92],[148,1297,-135]],29,4,-1);
      plate(1,[[69,1212,-138],[99,1366,-163],[186,1422,-92],[167,1334,-135]],25,5,-1);
      plate(4,[[108,1305,-162],[123,1365,-154],[149,1395,-134],[132,1346,-156]],12,2,-1);
    }
    moduleName='arm_'+side;
    const x = shoulder;
    const arm = (y,w,d,dx,z=0,lift=0,rake=0)=>[y,w,d,s*(x+dx),z,lift,rake*s];
    loft(0,[arm(784,38,42,157,46),arm(896,49,49,145,23),arm(1030,55,56,101),
      arm(1095,57,59,81),arm(1195,77,82,47),arm(1334,81,82,3),arm(1380,57,62,0)],16);
    if(fitted) {
      const folds=[];
      for(let i=0;i<3;i++){
        const y=1040+i*23,dx=98-i*7;
        folds.push(arm(y,57+i,60+i,dx),arm(y+8,63+i,66+i,dx-2));
      }
      pleats([...folds,arm(1110,61,66,76)]);
      // Curved upper-arm guard tucks under the moving shoulder. The
      // narrow end leaves the elbow free even with a bulky shoulder.
      loft(3,[arm(1102,45,58,79),arm(1135,68,76,69),arm(1201,82,86,48),
        arm(1261,84,86,32)],12,.84);
      const guard=(m,points,d,h)=>plate(m,points.map(([a,y,z])=>[x+a,y,z]),d,h);
      guard(1,[[83,1118,79],[20,1199,103],[18,1256,111],[94,1250,103],[122,1190,85]],38,4);
      guard(2,[[78,1129,86],[58,1175,106],[9,1216,114],[23,1191,109]],23,2);
    } else {
      for(let i=0;i<4;i++) band(3,s*(x+93-i*6),1054+i*16,0,59+i*3,8,64+i*3,0,16);
      loft(3,[arm(1117,32,19,76,47),arm(1176,58,21,55,68),arm(1245,48,20,36,71)],12);
      if(!modern)loft(2,[arm(1148,3,5,77,74),arm(1204,8,6,59,88),arm(1237,4,4,48,91)],8);
      if(modern){
        plate(1,[[x+81,1131,77],[x+9,1194,89],[x+67,1263,97],[x+105,1203,86]],29,4);
        plate(2,[[x+78,1148,88],[x+22,1200,98],[x+30,1213,100],[x+79,1164,95]],13,2);
      }
    }
    moduleName='shoulder_'+side;
    const shouldersShell=recipe.parts?recipe.parts.shoulders==='carapace':shell;
    const shouldersAir=recipe.parts?recipe.parts.shoulders==='aero':air;
    const cap=86+24*b;
    loft(3,[arm(1210,74,83,39,0,6,5),arm(1230,87,97,38),arm(1330,81,91,19)],16);
    const edge=shouldersAir?60*f:shouldersShell?-43:15;
    const capTop=shouldersAir?f*66:shouldersShell?-17:14;
    if(fitted&&!shouldersShell) {
      // Roll the cap over the arm, with its underside cut on the bias.
      const rake=shouldersAir?edge*.52:-21;
      loft(2,[arm(1248,cap-8,104,30,0,0,rake),arm(1260,cap,109,28,0,0,rake),
        arm(1294,cap+1,111,23,0,0,rake)],16,.85);
      loft(1,[arm(1265,cap+2,110,30,0,0,rake),arm(1314,cap+10,106,21,0,0,rake*.5),
        arm(1371,cap+5,91,12,0,0,-12),arm(1434,cap-7,64,6,0,0,-11),arm(1457,cap*.48,42,-7)],20,.82);
    } else if(!fitted) {
      loft(2,[arm(1268,cap,108,25,0,0,edge),arm(1280,cap+6,114,25,0,0,edge),
        arm(1311,cap+4,112,23,0,0,edge)],20,shouldersShell?1:.58);
      loft(1,[arm(1281,cap+4,115,25,0,0,edge),arm(1306,cap+10,119,22,0,0,edge),
        arm(1385,cap+6,modern?95:113,13,0,0,capTop*.7),arm(1430,cap-5,modern?64:86,9,0,0,capTop),
        arm(shouldersAir?1452:1456,shouldersAir?30:cap*.62,56,shouldersAir?50+55*f:3,0,0,capTop*.52)],20,shouldersShell?1:.62);
      if (!shouldersShell) loft(4,[arm(1300,cap*.62,5,20,117,0,edge*.65),
        arm(1312,cap*.68,6,20,118,0,edge*.65)],8);
    }
    if(screen && shouldersShell){
      // Curved wing cases carry the crest's arc around the shoulders.
      const reach=moon?39:bolt?54:20;
      loft(2,[arm(1270,cap+7,119,26,0,0,-36),arm(1293,cap+11,124,27,0,0,-34),
        arm(1363,cap+14,113,25,0,0,-30),arm(1420,cap-14,60,18,0,0,-21),arm(1453,35,39,7)],16);
      loft(1,[arm(1288,cap+10,124,31,0,0,-37),arm(1348,cap+18,127,29,0,0,-30),
        arm(1420,cap+7,91,19,0,0,-17),arm(1451+reach*.5,cap*.71,78,17),arm(1488+reach*.5,31,35,15)],16);
      plate(2,[[x+6,1298,133],[x+19,1370,132],[x+37,1441,95],[x+49,1362,130],[x+22,1288,129]],19,3);
    } else if(fitted) {
      const tip=(bolt?54:moon?31:15)+(shouldersAir?40:0);
      const peak=1434+(shouldersAir?61:0)+44*f;
      const vane=(m,points,d,h)=>plate(m,points.map(([a,y,z])=>[x+a,y,z]),d,h);
      vane(5,[[-76,1358,107],[-52,1411,87],[24,1456,72],[74+tip,peak,20],[109,1365,66],[53,1321,96]],31,4);
      vane(1,[[-69,1370,119],[-36,1437,97],[28,1466,85],[82+tip,peak+13,28],[111,1382,90],[38,1340,134]],40,6);
      vane(2,[[-64,1362,129],[-31,1367,141],[55,1364,144],[104,1392,109],[72,1357,138],[33,1342,145]],19,3);
      vane(1,[[-36,1289,114],[-65,1343,120],[36,1325,133],[111,1366,83],[111,1298,100],[51,1253,122]],38,4);
      if(moon)vane(2,[[8,1410,109],[53,1448,85],[71+tip,peak+20,28],[82+tip,peak+36,12],[85,1429,73]],23,3);
      if(bolt)vane(4,[[6,1383,128],[47,1426,106],[67+tip,peak-9,39],[62,1405,112]],15,2);
      if(!bolt)vane(4,[[-31,1326,133],[12,1311,142],[91,1335,111],[44,1308,143],[8,1302,144]],15,2);
    } else if(modern){
      // Shoulder armor follows the clavicle; the lower cuff follows the arm.
      const flare=bolt?65:moon?34:13;
      const crest=shouldersAir?39:0;
      const vane=(m,points,d,h)=>plate(m,points.map(([a,y,z])=>[x+a,y,z+13]),d,h);
      vane(3,[[-51,1361,118],[-40,1417,104],[55,1454,67],[84+flare,1451+crest+f*42,12],[115,1373,89],[58,1343,121]],34,4);
      vane(1,[[-46,1382,131],[20,1452,107],[89+flare,1463+crest+f*42,30],[111,1391,100],[74,1372,116],[5,1362,131]],26,5);
      vane(2,[[-24,1370,137],[64,1393,133],[112,1411,92],[79,1378,125],[36,1363,142]],15,2);
      if(!screen)vane(3,[[58,1320,121],[113,1358,89],[135,1311+edge,65],[109,1255+edge,79]],21,4);
      if(!screen)vane(4,[[81,1326,114],[120,1350,85],[109,1327,100],[87,1315,114]],11,2);
      vane(1,[[13,1263,112],[92,1285+edge,103],[122,1251+edge,65],[70,1223,96]],29,4);
      if(moon)vane(2,[[25,1434,94],[104,1482+crest+f*42,29],[140,1492+crest+f*48,9],[100,1451+crest+f*42,41]],21,3);
      if(bolt)vane(4,[[25,1402,118],[83,1439,84],[133,1465+crest+f*28,32],[72,1422,104]],14,2);
    }
    moduleName='forearm_'+side;
    const armsBolt=recipe.parts?recipe.parts.arms==='aero':bolt;
    const armsMoon=recipe.parts?recipe.parts.arms==='carapace':moon;
    loft(1,[arm(817,43,48,157,43),arm(844,52,56,151,41),
      arm(954,72,75,124,15),arm(1013,73,72,110,7,0,22),arm(1030,62,65,107,4,0,23)],16,.8);
    if(!modern)loft(2,[arm(835,6,6,158,98),arm(965,38,15,129,86),arm(1010,21,10,113,73)],10);
    band(3,s*(x+157),796,45,50,30,53);
    band(4,s*(x+157),817,45,51,6,54);
    if(screen){
      // Repeat the mask's design on the hands visible to the wearer.
      const wrist=(m,points)=>plate(m,points.map(([dx,y,z])=>[x+dx,y,z]),15,2);
      if(armsMoon) {
        wrist(2,[[91,944,93],[85,988,70],[100,973,85],[123,951,103],[156,953,99],[142,930,105]]);
        wrist(4,[[126,915,115],[136,934,115],[147,920,114],[139,899,112]]);
      } else if(armsBolt) {
        wrist(4,[[90,946,91],[112,984,94],[110,958,100],[140,972,100],[118,941,106]]);
      } else {
        wrist(2,[[96,975,94],[127,997,94],[162,965,94],[129,978,109]]);
      }
    }
    if(modern) {
      plate(2,[[x+155,835,105],[x+90,953,86],[x+105,1012,86],[x+161,997,82],[x+181,935,92]],22,3);
      plate(3,[[x+145,858,99],[x+94,955,92],[x+111,1006,90],[x+163,982,85],[x+175,930,92]],28,4);
      plate(1,[[x+153,877,107],[x+118,952,104],[x+158,977,96],[x+171,935,99]],17,3);
      plate(4,[[x+143,886,106],[x+114,955,105],[x+121,975,102],[x+149,925,112]],11,2);
    }
    moduleName='hand_'+side;
    capsule(0,s*(x+159),754,53,39,65,50);
    capsule(1,s*(x+183),753,52,21,48,52);
    for(let i=0;i<4;i++) {
      const z=17+i*23, length=[55,67,73,64][i];
      loft(0,[arm(702-length,7,8,126,z+5),arm(711-length,12,10,136,z+5),
        arm(727-length,12,11,147,z+2),arm(696,15,11,159,z),arm(726,14,11,159,z)],8);
    }
    capsule(3,s*(x+134),738,95,17,39,19,10);
    moduleName='belt';
    // Hip flanges link the belt to the thigh, with a gap for the hip crease.
    if(fitted) {
      plate(3,[[8,955,118],[89,970,109],[153,920,64],[53,904,111]],22,3);
      plate(1,[[40,955,128],[143,975,80],[171,928,51],[158,854,89],[101,915,117]],32,5);
      plate(2,[[58,951,132],[104,941,123],[157,871,95],[105,925,127]],17,2);
    }else{
      loft(1,[[846,6,8,s*156,78],[899,28,32,s*140,75,0,s*34],
        [959,41,47,s*123,62,0,s*14],[985,29,36,s*126,61]],12);
      loft(2,[[869,3,3,s*154,94],[924,9,9,s*125,110],[973,7,5,s*98,102]],8);
    }
    moduleName='thigh_'+side;
    const legsShell=recipe.parts?recipe.parts.legs==='carapace':shell;
    const legsAir=recipe.parts?recipe.parts.legs==='aero':air;
    const leg = (y,w,d,dx,z=0,lift=0,rake=0)=>[y,w,d,s*dx,z,lift,rake*s];
    const t=79+b*16;
    loft(0,[leg(137,49,54,165,-19),leg(383,53,69,147,-19),leg(487,59,70,136,0),
      leg(584,53,67,128,2),leg(749,t-17,84,104,0),leg(819,t-23,77,100,0),leg(900,t-9,86,89),leg(947,78,75,80)],18,1);
    loft(1,[leg(543,58,83,131,3,14,12),leg(588,74,99,127,4,8,9),
      leg(745,t+1,119,108,0),leg(790,t+1,113,105,0,0,30),leg(831,t-5,105,102,0,0,42)],20,.9);
    if(!modern)loft(2,[leg(586,5,5,155,95),leg(739,13,9,143,116),leg(835,9,8,126,101,0,13)],8);
    loft(3,[leg(567,11,10,143,-70),leg(705,43,18,121,-102),leg(806,30,12,102,-104)],10);
    if (legsShell) loft(1,[leg(640,6,9,191,21),leg(771,46,91,169,4),leg(901,34,71,142,2,0,28)],16);
    loft(legsShell?2:3,[leg(807,8,12,108,99),leg(837,46,12,133,92,0,21),
      leg(852,27,13,150,82,0,19)],10);
    if(modern){
      plate(3,[[140,581,112],[105,660,122],[96,746,128],[159,804,113],[181,732,97]],28,4);
      plate(1,[[137,608,122],[78,682,125],[75,767,123],[141,788,127],[140,706,128]],23,4);
      plate(2,[[147,613,117],[152,729,124],[162,785,111],[170,732,119]],17,2);
      plate(4,[[126,656,135],[131,716,139],[136,727,136],[133,673,138]],18,1);
    }
    moduleName='knee_'+side;
    capsule(3,s*136,502,10,72,71,82);
    if(fitted){
      pleats([leg(467,65,73,140,-9),leg(477,71,81,139,-9),leg(488,66,76,138,-9),
        leg(501,74,83,136,-9),leg(513,66,76,135,-9),leg(525,71,80,134,-9),leg(537,63,73,133,-9)]);
    }else for (let i=0;i<3;i++) band(3,s*(140-i*2),475+i*21,-9,65,9,75,0,16);
    loft(1,[leg(433,14,14,143,84),leg(480,60,35,138,81),
      leg(537,54,35,133,82),leg(578,12,13,128,87)],14,.8);
    loft(2,[leg(451,3,5,141,106),leg(496,6,6,137,117),leg(551,4,5,131,108)],8);
    if(modern) {
      plate(3,[[133,461,124],[86,530,114],[130,568,114],[176,533,113]],20,3);
      plate(1,[[132,470,131],[101,532,122],[131,559,121],[163,533,123]],15,3);
      plate(4,[[132,518,139],[115,542,133],[146,542,134]],13,1);
    }
    moduleName='shin_'+side;
    const calf=65+18*b;
    loft(1,[leg(121,54,57,166,-13),leg(177,53,65,162,-12),
      leg(326,calf,99,152,-19),leg(389,calf+2,94,149,-10),
      leg(445,67,78,142,0,0,12),leg(460,64,74,141,0,0,11)],20,.93);
    loft(2,[leg(140,6,6,166,44),leg(335,42,13,151,78),leg(417,54,11,145,80,0,6),
      leg(445,40,9,141,77)],12,.65);
    loft(legsAir?4:1,[leg(195,3,7,161,61),leg(347,legsAir?11:36,12,151,88),
      leg(429,legsAir?14:44,10,142,86)],10);
    if (!legsAir) loft(4,[leg(285,2,5,155,86),leg(349,6,5,151,100),leg(417,6,5,143,97)],8);
    loft(3,[leg(167,7,7,164,-69),leg(328,23,15,152,-115),leg(390,13,8,149,-102)],10);
    if (wearing) {
      moduleName='foot_'+side;
      loft(0,[leg(3,46,96,166,32),leg(26,51,111,166,34),leg(49,48,99,166,31),
        leg(77,45,72,166,11),leg(108,45,52,166,-10),leg(151,42,46,166,-13)],16);
    }
    if(modern){
      moduleName='shin_'+side;
      plate(3,[[159,202,69],[174,340,97],[207,409,58],[210,327,53]],22,3);
      plate(1,[[164,215,76],[183,349,96],[208,381,67],[199,310,74]],16,3);
    }
    moduleName='boot_'+side;
    band(3,s*166,103,-12,61,54,71);
    band(2,s*166,147,-12,62,17,71,5);
    band(0,s*171,0,45,68,34,136,0,18);
    loft(1,[leg(26,68,135,171,45),leg(52,68,133,171,45),
      leg(76,65,121,170,37),leg(108,60,86,166,5),leg(139,57,70,166,-9)],20,.64);
    band(3,s*170,66,100,58,12,58,5,14);
    band(2,s*171,37,154,53,19,31,3,12);
  }
  if(recipe.edition>=5){
    groups[2].color=recipe.trim;
    sculpt(groups,recipe);
  }
  if(recipe.edition>=4)prepareFinish(groups,recipe);
  return { recipe, groups, modules: modules.size, shells };
}
