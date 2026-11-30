// Dimensions are inches. Concept pieces are approximate planning footprints.
const studioCatalog = Object.create(null);
const studioSections = [
 ['Seating', [
 ['kivik','KIVIK loveseat',74.75,37.7,33,'sofa','sage'],['klippan','KLIPPAN loveseat',70.9,35.2,26,'sofa','stone'],['glostad','GLOSTAD loveseat',47.75,30.7,28,'sofa','slate'],
 ['sectional','Left chaise sectional',94,61,33,'chaise','clay'],['rightchaise','Right chaise sectional',86,58,32,'rightchaise','sage'],['three','Three-seat sofa',84,36,33,'sofa','stone'],['settee','Apartment settee',58,29,31,'sofa','rose'],['club','Club chair',31,33,32,'sofa','gold'],['slipper','Armless lounge chair',26,30,31,'chair','sage'],['diningchair','Dining chair',18,21,33,'chair','oak'],['ottoman','Storage ottoman',31,23,17,'pouf','rose'],['pouf','Round pouf',20,20,16,'roundpouf','clay']]],
 ['Beds', [
 ['lift','Queen lift bed & shelf projector',96,84.25,48.81,'hotel','sand'],['pratico','Pratico queen gas-lift storage bed',64,84,49,'pratico','walnut'],['platform','Queen platform bed',63,84,34,'bed','sage'],['double','Full upholstered bed',58,79,40,'bed','rose'],['twin','Twin daybed',79,42,32,'daybed','gold'],['king','King platform bed',80,84,38,'bed','slate'],['bunk','Twin loft with desk',80,43,72,'loft','oak']]],
 ['Tables & desks', [
 ['micke','MICKE desk',41.375,19.625,29.5,'desk','stone'],['work','Writing desk',48,24,30,'desk','oak'],['compact','Laptop desk',32,18,29,'table','slate'],['corner','L-shaped desk',57,51,30,'corner','oak'],['dining','Four-person dining table',54,32,30,'table','oak'],['pedestal','Round café table',28,28,30,'roundtable','gold'],['round4','Round dining table',42,42,30,'roundtable','stone'],['coffee','Low coffee table',42,21,16,'table','clay'],['nest','Round side table',17,17,20,'roundtable','oak'],['console','Narrow console',38,11,30,'table','slate'],['island','Kitchen island',45,25,36,'island','sage'],['stool','Counter stool',17,17,25,'roundtable','oak']]],
 ['Storage & entry', [
 ['trones','TRONES shoe cabinets',20.5,7.25,30.86,'shoes','stone'],['tjusig','TJUSIG shoe bench',42.5,13.375,19.6,'bench','slate'],['hall','Entry hall tree',44,15,71,'hall','oak'],['bench','Upholstered bench',43,16,18,'bench','clay'],['wardrobe','Double wardrobe',40,23,76,'wardrobe','sage'],['dresser','Six-drawer dresser',54,19,32,'drawers','oak'],['tallboy','Tall chest',28,18,47,'drawers','rose'],['bookcase','Tall bookcase',32,12,71,'shelves','oak'],['cubes','Cube room divider',58,15,30,'cubes','sand'],['sideboard','Low sideboard',60,16,28,'wardrobe','clay'],['coatstand','Freestanding coat tree',19,19,66,'tree','oak']]],
 ['Lighting & décor', [
 ['floorlamp','Reading lamp',15,15,60,'lamp','gold'],['tripod','Tripod floor lamp',21,21,63,'tripod','sand'],['plant','Broadleaf plant',22,22,43,'plant','sage'],['palm','Tall indoor palm',31,31,66,'plant','slate'],['smallrug','5 × 7 area rug',60,84,0.4,'rug','clay'],['largerug','6 × 9 woven rug',72,108,0.4,'rug','sand'],['runner','Entry runner',27,72,0.4,'rug','sage'],['roundrug','Round rug',60,60,0.4,'roundrug','rose']]],
 ["Lounge & modular",[
  ["armlessmodule", "Armless sectional module", 32.0, 36.0, 32.0, "armless", "oak"],
  ["cornermodule", "Sectional corner module", 36.0, 36.0, 32.0, "cornerseat", "sage"],
  ["chaiseunit", "Standalone chaise", 30.0, 61.0, 31.0, "armless", "clay"],
  ["pit", "Four-seat pit sofa", 106.0, 74.0, 30.0, "pit", "sand"],
  ["ushape", "U-shaped sectional", 118.0, 66.0, 33.0, "pit", "slate"],
  ["sleepercouch", "Apartment sleeper sofa", 68.0, 38.0, 34.0, "sofa", "gold"],
  ["openfuton", "Futon in sleeping position", 76.0, 52.0, 18.0, "futon", "oak"],
  ["futon", "Wood-frame futon", 76.0, 34.0, 31.0, "daybed", "sage"],
  ["chester", "Rolled-arm chesterfield", 87.0, 38.0, 32.0, "rolled", "clay"],
  ["barrel", "Barrel swivel chair", 32.0, 32.0, 30.0, "barrel", "sand"],
  ["papasan", "Papasan chair", 44.0, 42.0, 35.0, "bowl", "slate"],
  ["bean", "Beanbag lounger", 39.0, 42.0, 25.0, "bean", "gold"],
  ["recliner", "Recliner with footrest extended", 33.0, 61.0, 40.0, "recline", "oak"],
  ["wing", "Wingback reading chair", 32.0, 35.0, 43.0, "rolled", "sage"],
  ["banquette", "Straight dining banquette", 60.0, 23.0, 36.0, "armless", "clay"],
  ["loveseatchaise", "Compact two-seat chaise", 66.0, 50.0, 32.0, "chaise", "sand"],
  ["footstool", "Wood-leg footstool", 19.0, 15.0, 13.0, "bench", "slate"],
  ["benchpad", "Long window seat", 64.0, 20.0, 19.0, "bench", "gold"],
  ["rocker", "Low rocking chair", 27.0, 36.0, 36.0, "rocker", "oak"]
 ]],
 ["Sleep & bedside",[
  ["canopyqueen", "Queen canopy bed", 65.0, 85.0, 80.0, "canopy", "oak"],
  ["canopyfull", "Full four-poster", 57.0, 80.0, 76.0, "canopy", "sage"],
  ["floorqueen", "Low Japanese-style queen", 67.0, 85.0, 12.0, "lowbed", "clay"],
  ["floortwin", "Floor twin platform", 41.0, 78.0, 10.0, "lowbed", "sand"],
  ["sleigh", "Queen sleigh bed", 67.0, 91.0, 45.0, "bed", "slate"],
  ["headless", "Headboard-free double", 56.0, 76.0, 15.0, "lowbed", "gold"],
  ["panelking", "King panel bed", 82.0, 88.0, 54.0, "bed", "oak"],
  ["bunkpair", "Stacked twin bunk beds", 79.0, 43.0, 67.0, "doublebunk", "sage"],
  ["trundle", "Twin daybed with trundle open", 79.0, 79.0, 31.0, "trundle", "clay"],
  ["murphyup", "Vertical queen wall bed · closed", 69.0, 19.0, 88.0, "murphy", "sand"],
  ["murphydown", "Vertical queen wall bed · open", 69.0, 88.0, 88.0, "murphyopen", "slate"],
  ["nightoak", "One-drawer nightstand", 19.0, 16.0, 24.0, "night", "gold"],
  ["nightnarrow", "Narrow bedside cabinet", 12.0, 15.0, 24.0, "night", "oak"],
  ["bedstep", "Two-step bedside stool", 18.0, 15.0, 13.0, "steps", "sage"],
  ["endbench", "Bed-end blanket chest", 46.0, 18.0, 19.0, "chest", "clay"]
 ]],
 ["Work & dining",[
  ["sitstand", "Electric standing desk", 55.0, 28.0, 43.0, "standing", "oak"],
  ["doublework", "Two-person workbench", 78.0, 26.0, 30.0, "desk", "sage"],
  ["secretary", "Secretary desk with hutch", 36.0, 22.0, 58.0, "hutch", "clay"],
  ["cardtable", "Square folding table", 34.0, 34.0, 29.0, "table", "sand"],
  ["leafdown", "Drop-leaf table · folded", 30.0, 10.0, 29.0, "gateleg", "slate"],
  ["leafup", "Drop-leaf table · extended", 48.0, 30.0, 29.0, "gateleg", "gold"],
  ["ovalmeal", "Oval six-person table", 68.0, 38.0, 30.0, "roundtable", "oak"],
  ["trestle", "Trestle dining table", 72.0, 36.0, 30.0, "trestle", "sage"],
  ["barheight", "Pub-height table", 36.0, 36.0, 42.0, "roundtable", "clay"],
  ["breakbar", "Breakfast counter", 54.0, 19.0, 41.0, "table", "sand"],
  ["drinks", "Drinks pedestal", 12.0, 12.0, 24.0, "roundtable", "slate"],
  ["cside", "C-shaped sofa table", 15.0, 19.0, 24.0, "ctable", "gold"],
  ["nestpair", "Nesting coffee tables", 38.0, 24.0, 18.0, "nesting", "oak"],
  ["cart", "Two-tier serving cart", 28.0, 17.0, 34.0, "cart", "sage"],
  ["workcart", "Rolling printer cart", 22.0, 18.0, 26.0, "cart", "clay"],
  ["draftseat", "Drafting stool with back", 21.0, 22.0, 42.0, "draft", "sand"],
  ["taskseat", "Swivel office chair", 25.0, 26.0, 40.0, "task", "slate"],
  ["vanitydesk", "Dressing table with mirror", 40.0, 19.0, 51.0, "vanity", "gold"],
  ["pianodesk", "Keyboard workstation", 54.0, 22.0, 33.0, "desk", "oak"]
 ]],
 ["Cabinets & organization",[
  ["lowmedia", "Low media console", 68.0, 16.0, 20.0, "cubes", "oak"],
  ["record", "Vinyl record console", 42.0, 15.0, 29.0, "cubes", "sage"],
  ["tallpantry", "Slim pantry cabinet", 18.0, 19.0, 75.0, "wardrobe", "clay"],
  ["locker", "Entry locker", 18.0, 18.0, 67.0, "wardrobe", "sand"],
  ["armoire", "Wide armoire", 61.0, 24.0, 78.0, "wardrobe", "slate"],
  ["linen", "Narrow linen tower", 16.0, 14.0, 66.0, "shelves", "gold"],
  ["glasscase", "Open display étagère", 34.0, 14.0, 70.0, "etagere", "oak"],
  ["widecase", "Wide library shelves", 59.0, 13.0, 74.0, "shelves", "sage"],
  ["laddercase", "Leaning ladder bookcase", 25.0, 17.0, 70.0, "ladder", "clay"],
  ["divider", "Slatted room divider", 53.0, 13.0, 67.0, "screen", "sand"],
  ["fishtank", "Aquarium on cabinet", 36.0, 16.0, 44.0, "aquarium", "slate"],
  ["garment", "Open clothes rack", 43.0, 18.0, 61.0, "garment", "gold"],
  ["valet", "Clothes valet", 19.0, 16.0, 45.0, "garment", "oak"],
  ["shoetower", "Vertical shoe organizer", 19.0, 13.0, 48.0, "shelves", "sage"],
  ["shoeopen", "Three-tier shoe rack", 32.0, 12.0, 21.0, "etagere", "clay"],
  ["trunk", "Travel trunk", 33.0, 19.0, 19.0, "chest", "sand"],
  ["hamper", "Woven laundry hamper", 20.0, 15.0, 25.0, "basket", "slate"],
  ["toybox", "Low storage chest", 35.0, 17.0, 17.0, "chest", "gold"],
  ["basketpair", "Round blanket basket", 19.0, 19.0, 18.0, "basket", "oak"],
  ["files", "Two-drawer filing cabinet", 16.0, 22.0, 27.0, "drawers", "sage"]
 ]],
 ["Accent pieces",[
  ["accentmirror", "Leaning floor mirror", 24.0, 9.0, 66.0, "mirrorstand", "oak"],
  ["screenfold", "Folding privacy screen", 60.0, 15.0, 68.0, "screen", "sage"],
  ["piano", "Compact upright piano", 57.0, 24.0, 44.0, "piano", "clay"],
  ["pet", "Raised pet bed", 27.0, 20.0, 8.0, "petbed", "sand"],
  ["cat", "Cat climbing tower", 22.0, 22.0, 58.0, "cat", "slate"],
  ["arc", "Arc reading lamp", 29.0, 17.0, 70.0, "arc", "gold"],
  ["globe", "Globe pedestal light", 15.0, 15.0, 49.0, "globe", "oak"],
  ["tablelight", "Ceramic low accent lamp", 13.0, 13.0, 23.0, "lamp", "sage"],
  ["cactus", "Column cactus", 17.0, 17.0, 47.0, "cactus", "clay"],
  ["planterbox", "Long planter box", 36.0, 12.0, 27.0, "planter", "sand"],
  ["bonsai", "Low bowl planter", 19.0, 16.0, 19.0, "plant", "slate"],
  ["bigrug", "8 × 10 flatweave", 96.0, 120.0, 0.35, "rug", "gold"],
  ["squarekilim", "Square kilim", 72.0, 72.0, 0.3, "rug", "oak"],
  ["sheepskin", "Oval accent rug", 27.0, 45.0, 0.65, "roundrug", "sage"],
  ["lucille", "Drew’s Lucille rug · intact", 120.0, 156.0, 0.5, "lucille", "hunter"],
  ["lucillefold", "Lucille rug · folded in half", 120, 78, 1, "lucillefold", "hunter"]
 ]],
 ["Wall mounted",[
  ["float24", "24″ floating shelf", 24.0, 8.0, 2.0, "wallShelf", "oak"],
  ["float48", "48″ floating shelf", 48.0, 10.0, 2.0, "wallShelf", "sage"],
  ["pictureledge", "Picture ledge", 36.0, 4.0, 3.0, "ledge", "clay"],
  ["keyrail", "Key shelf & hooks", 18.0, 5.0, 6.0, "pegs", "sand"],
  ["coatwall", "Oak coat peg rail", 30.0, 4.0, 5.0, "pegs", "slate"],
  ["entryshelf", "Entry shelf & coat hooks", 36.0, 10.0, 9.0, "pegs", "gold"],
  ["pegboard", "Workshop pegboard", 32.0, 4.0, 24.0, "pegboard", "oak"],
  ["tv", "55″ wall TV", 48.0, 2.0, 27.0, "tv", "sage"],
  ["tvsmall", "43″ wall TV", 38.0, 2.0, 22.0, "tv", "clay"],
  ["soundbar", "Wall soundbar", 33.0, 4.0, 3.0, "soundbar", "sand"],
  ["print", "Framed landscape print", 28.0, 1.5, 20.0, "print", "slate"],
  ["poster", "Vertical art print", 18.0, 1.5, 26.0, "print", "gold"],
  ["galleryart", "Wide triptych", 47.0, 1.5, 20.0, "triptych", "oak"],
  ["wallmirror", "Framed wall mirror", 24.0, 2.0, 36.0, "mirror", "sage"],
  ["sconce", "Reading sconce", 7.0, 7.0, 13.0, "sconce", "clay"],
  ["upper", "Wall cabinet", 30.0, 12.0, 24.0, "upper", "sand"],
  ["wallcube", "Box display shelf", 16.0, 8.0, 16.0, "wallcube", "slate"],
  ["floatingdesk", "Wall-mounted writing shelf", 35.0, 16.0, 6.0, "wallShelf", "gold"],
  ["wallnight", "Floating nightstand", 18.0, 12.0, 9.0, "upper", "oak"],
  ["towelbar", "Towel rail", 24.0, 4.0, 3.0, "rail", "sage"],
  ["wallrack", "Spice rack", 19.0, 5.0, 12.0, "wallcube", "clay"],
  ["magazine", "Wall magazine pocket", 16.0, 4.0, 14.0, "upper", "sand"],
  ["clock", "Square wall clock", 15.0, 2.0, 15.0, "clock", "slate"],
  ["pinboard", "Cork noticeboard", 36.0, 1.5, 24.0, "board", "gold"]
 ]]
];
const studioColors={sage:'#799587',stone:'#cccac0',clay:'#bf795b',rose:'#c69a96',gold:'#c1a065',slate:'#657782',oak:'#b79067',sand:'#d8c4a6',hunter:'#365d3b',navy:'#334660',cream:'#eee6d6',black:'#373837',walnut:'#795641',lilac:'#a293b2'};
for(const [category,rows] of studioSections)for(const [id,name,w,d,h,shape,color] of rows)studioCatalog[id]={id,name,w,d,h,shape,color,category};
// Retain the historical footprint for layouts saved with the old rug study.
studioCatalog.lucillecut={...studioCatalog.lucille,id:'lucillecut',name:'Lucille rug · earlier 10′ × 8′ study',d:96,archived:true};
function isStudioRug(s){return ['rug','roundrug','lucille','lucillefold'].includes(s.shape);}
function validStudioDesign(v){
 return v?.version===1 && Array.isArray(v.items) && v.items.length<=150 && v.items.every(i=>
 i && Object.hasOwn(studioCatalog,i.type) && (Object.hasOwn(studioColors,i.color)||(typeof i.color==='string'&&/^#[0-9a-f]{6}$/i.test(i.color))) && (i.y===undefined || (Number.isFinite(i.y)&&i.y>=0&&i.y+studioCatalog[i.type].h<=110)) && (i.open===undefined||typeof i.open==='boolean') &&
 [i.x,i.z,i.angle].every(Number.isFinite) && i.x>=0 && i.x<=225 && i.z>=-27 && i.z<=249 && Math.abs(i.angle)<=360);
}
if(typeof module!=='undefined' && module.exports)module.exports={validStudioDesign};
