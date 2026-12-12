// Mask tooling, millimetres. The family owns the silhouette and the expression
// changes the opening of the lens. Opaque nested shells avoid alpha sorting.
const paint=1, trim=2, graphite=3, lamp=4, black=5;
export function buildFace(recipe,{loft,panel,capsule,gem}) {
  const air=recipe.style==='aero',bug=recipe.style==='carapace';
  const detailed=recipe.edition>=4;
  // Cut each corner back along both adjoining edges. Keep the sharp
  // outside brow and bridge on the guardian, round the entire beetle eye.
  function outline(points) {
    if(!detailed)return points;
    return points.flatMap((p,i)=>{
      if(!bug && (i===0||i===3))return [p];
      return [-1,1].map(step=>{
        const q=points[(i+step+points.length)%points.length];
        return p.map((a,k)=>a*.73+q[k]*.27);
      });
    });
  }
  const heat={still:-1,vow:0,blaze:1}[recipe.expression];
  const sweep=recipe.flare/100;
  const arc=recipe.motif==='moon', flash=recipe.motif==='bolt';
  const fin=flash?17:arc?9:0;
  // A continuous helmet from the nape to the crown, over a separate neck.
  loft(air?black:paint,[[1504,39,54,0,29],[1529,78,89,0,16],
    [1585,106,106,0,5],[1645,114,116],[1696,99,103],[1727,69,68],[1740,25,24]],28,.96,true);
  loft(black,[[1511,29,24,0,99],[1542,69,48,0,85],[1602,110,72,0,61],
    [1656,103,78,0,47],[1692,65,75,0,27]],24,air ? .72 : .93);
  // The mouth is a single connected piece, readable from a low angle.
  loft(air?black:graphite,[[1502,29,21,0,92],[1511,42,31,0,102],[1557,65,36,0,103],
    [1572,39,26,0,113]],12,.66);
  loft(trim,[[1501,23,9,0,110],[1507,36,15,0,116],[1518,31,11,0,124]],10,.56);
  if(air) {
    // One wraparound lens. Increase the outer rise and pinch the bridge
    // as intensity increases. A dark cut line separates the brow.
    const rake=27+heat*12;
    const band=(y,w,z,lift)=>[y,w,83,0,z,lift];
    loft(trim,[band(1574,102,54,rake),band(1586,111,57,rake+2),band(1607,110,54,rake+5)],24,.78);
    loft(black,[band(1579,104,56,rake),band(1591,110,58,rake),band(1630,106,53,rake+6)],24,.78);
    loft(lamp,[band(1585+heat*3,110,62,rake),band(1592,114,65,rake),
      band(1611-heat*4,115,65,rake+7),band(1617-heat*4,111,63,rake+9)],24,.78);
  } else if(bug) {
    loft(trim,[[1550,2,3,0,131],[1602,10,9,0,137],[1656,14,15,0,120],[1713,22,16,0,85]],10,.67);
  } else {
    panel(trim,[[-19,1627,135],[0,1599,157],[19,1627,135],[0,1649,139]],20,3);
    panel(trim,[[-30,1518,133],[0,1508,131],[30,1518,133],[18,1532,142],[-18,1532,142]],14,2);
    panel(black,[[-33,1545,141],[0,1542,145],[33,1545,141],[23,1550,142],[-23,1550,142]],12,1);
  }
  for(const s of [-1,1]){
    const side=(m,pts,d,h)=>panel(m,pts.map(([x,y,z])=>[s*x,y,z]),d,h);
    capsule(graphite,s*105,1602,-7,14,36,32,10);
    side(trim,[[26,1507,129],[54,1519,121],[87,1579,96],[61,1558,127]],19,3);
    if(detailed) {
      // A continuous metal jaw sits forward of the chin seal.
      side(trim,[[0,1498,131],[25,1503,130],[47,1527,131],[29,1525,142],[0,1519,147]],15,2);
      side(air?black:graphite,[[0,1517,148],[24,1520,144],[57,1560,137],[0,1569,148]],14,2);
      if(!air&&!bug)side(black,[[0,1539,151],[27,1544,147],[34,1550,144],[0,1545,152]],10,1);
    }
    if(air){
      const tip=128+30*sweep;
      side(paint,[[44,1636,144],[74,1688,126],[tip,1716+fin+42*sweep,-25],[119,1673,55],[91,1652,110]],26,4);
      side(paint,[[82,1600,116],[106,1626,86],[138,1660+fin,0],[120,1602,45],[94,1575,90]],30,4);
      side(trim,[[42,1523,131],[67,1572,131],[121,1609,40],[99,1553,93]],22,2);
      side(paint,[[93,1598,115],[111,1614,90],[127,1654,43],[125,1607,69],[111,1576,83]],19,2);
      side(lamp,[[100,1601,109],[114,1619,94],[122,1626,86],[112,1606,102]],15,1);
      side(paint,[[8,1621,152],[63,1649,135],[102,1689,76],[92,1653,119],[52,1634,147]],14,2);
    } else if(bug){
      const tip=arc?17:flash?64:35;
      // Continuous fork with open space between the two antlers.
      loft(trim,[[1652,7,9,s*10,117],[1705,14,16,s*23,99],
        [1746,16,15,s*43,81],[1770+12*sweep,13,12,s*(flash?46:49),72],
        [1787+41*sweep,8,9,s*(flash?54:arc?39:43),55],
        [1803+69*sweep,2,4,s*tip,42]],10,.77);
      side(trim,[[36,1516,132],[75,1546,126],[109,1594,69],[96,1546,90],[66,1522,107]],18,3);
      const eye=[[12,1592-heat*5,140],[18,1631-heat*10,133],[47,1654-heat*8,120],[78,1665+heat*6,96],
        [97,1647+heat*5,83],[101,1613,93],[88,1582,111],[62,1566,133],[34,1567,141]];
      gem(s,outline(eye),53,1612,146,detailed?21:15,true);
      side(graphite,[[2,1514,131],[6,1558,141],[54,1550,134],[32,1516,134]],17,3);
      side(trim,[[5,1521,139],[7,1542,146],[41,1546,140],[21,1536,144]],9,2);
    } else {
      const tip=128+24*sweep+fin;
      // Two intersecting brows grow out of the face instead of separate horns.
      side(paint,[[-1,1630,144],[-1,1688,125],[58,1729,93],[tip-11,1740+33*sweep,20],
        [108,1681,72],[68,1649,106]],32,7);
      side(trim,[[0,1609-heat*4,155],[3,1641,157],[64,1686,132],
        [tip,1709+fin,34],[110,1653,93],[57,1638+heat*9,136]],26,5);
      if(detailed)side(trim,[[55,1636,139],[88,1655,115],[tip+3,1706+fin,35],
        [113,1649,101],[85,1641,119]],17,2);
      side(trim,[[36,1556,132],[83,1588,120],[119,1650,64],[105,1604,91],[80,1560,116]],19,2);
      const eye=[[10,1596-heat*5,144],[22,1618-heat*8,142],[53,1635-heat*2,130],[91,1644+heat*4,105],
        [86,1611,119],[66,1584+heat*5,140],[38,1574+heat*2,145],[20,1581,146]];
      gem(s,outline(eye),49,1606,153,detailed?13:10,false);
      // Fine grooves on the inner cheek flank the chin, clear of the lens.
      for(let i=0;i<3;i++){
        const y=1523+9*i;
        side(black,[[29+i*5,y,135+i*2],[39+i*5,y+2,132+i*2],
          [44+i*5,y+7,129+i*2],[32+i*5,y+4,135+i*2]],10,1);
      }
    }
  }
}
