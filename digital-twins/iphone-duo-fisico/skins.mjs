// Mismos identificadores, orden, colores y rótulos que LaptopSkin y CarcasaPortatil de WindowsiOS.
export const skins = [
  {"id":"thinkpad","name":"Lenovo ThinkPad","brand":"ThinkPad","lidTop":"#171718","lidBottom":"#0d0d0e","marco":"#151518","textoMarco":"#ffffff","carbonTop":"#202021","carbonBottom":"#0f0f10","well":"#0a0a0b","keycapTop":"#222224","keycapPressedTop":"#4c4c4f","legend":"#f0f0f0","touchpadTop":"#1b1b1c","acento":"#e2231a"},
  {"id":"beige95","name":"Beige 95","brand":"Admira 95","lidTop":"#DCD6C6","lidBottom":"#C9C2B0","marco":"#8F8A7E","textoMarco":"#4A463D","carbonTop":"#DDD7C7","carbonBottom":"#C2BBA9","well":"#A8A193","keycapTop":"#D2D1CC","keycapPressedTop":"#A5A49F","legend":"#2B2B2B","touchpadTop":"#8D99A7","acento":"#3A5F9E"},
  {"id":"ibm5150","name":"IBM PC 5150","brand":"ADMIRA PERSONAL COMPUTER","lidTop":"#D9D1BD","lidBottom":"#C8BFA9","marco":"#232323","textoMarco":"#3C3830","carbonTop":"#D5CCB6","carbonBottom":"#B8AF98","well":"#8E8676","keycapTop":"#E2DBC8","keycapPressedTop":"#B7AF99","legend":"#2E2B26","touchpadTop":"#B9B09A","acento":"#1F5FA8"},
  {"id":"c64","name":"Commodore 64","brand":"Admira 64","lidTop":"#BBAA8B","lidBottom":"#A8977A","marco":"#3A3026","textoMarco":"#3B2F22","carbonTop":"#A1906F","carbonBottom":"#806F54","well":"#5E5140","keycapTop":"#4C3D2F","keycapPressedTop":"#261E17","legend":"#EFE6D6","touchpadTop":"#6E5E48","acento":"#C8372D"},
  {"id":"mac128k","name":"Macintosh 128K","brand":"Admira 128K","lidTop":"#E4DDCA","lidBottom":"#D5CDB7","marco":"#CFC7B1","textoMarco":"#5A554A","carbonTop":"#DFD7C3","carbonBottom":"#C4BCA6","well":"#AFA792","keycapTop":"#D0C8B3","keycapPressedTop":"#A9A18D","legend":"#3A3833","touchpadTop":"#ABABA6","acento":"#6B6B66"},
  {"id":"amiga500","name":"Amiga 500","brand":"ADMIRA 500","lidTop":"#E7E1D0","lidBottom":"#D9D2BF","marco":"#6E6A60","textoMarco":"#4C4840","carbonTop":"#E0D9C6","carbonBottom":"#C5BEA9","well":"#B0A994","keycapTop":"#F1ECDF","keycapPressedTop":"#C6C0B1","legend":"#333333","touchpadTop":"#BAB4A4","acento":"#D8352A"},
  {"id":"azul98","name":"Translúcido Azul 98","brand":"admira G3","lidTop":"#48B4E2","lidBottom":"#1C78B4","marco":"#F2F5F8","textoMarco":"#ffffff","carbonTop":"#74C7EA","carbonBottom":"#2A8FC2","well":"#DDE6EE","keycapTop":"#F6F8FA","keycapPressedTop":"#C4CBD2","legend":"#24323D","touchpadTop":"#52AEDB","acento":"#0E5D93"},
  {"id":"naranja99","name":"Translúcido Naranja 99","brand":"admira","lidTop":"#F8A63F","lidBottom":"#E37C10","marco":"#F4F1EC","textoMarco":"#B85A00","carbonTop":"#F7B460","carbonBottom":"#DF821C","well":"#EEEAE4","keycapTop":"#F8F6F2","keycapPressedTop":"#C9C4BD","legend":"#3A2A18","touchpadTop":"#F4931F","acento":"#B85A00"},
  {"id":"titanio01","name":"Titanio Plata 2001","brand":"Admira G4","lidTop":"#CDD0D5","lidBottom":"#A9ADB3","marco":"#1B1B1D","textoMarco":"#3A3D42","carbonTop":"#D0D3D8","carbonBottom":"#AEB2B8","well":"#2A2B2E","keycapTop":"#222224","keycapPressedTop":"#3A3A3D","legend":"#E8E8E8","touchpadTop":"#C5C8CD","acento":"#5B6068"},
  {"id":"plataxp","name":"Plata 2003 XP","brand":"Admira XP","lidTop":"#BCC0C7","lidBottom":"#979CA4","marco":"#2C2E33","textoMarco":"#2E3238","carbonTop":"#C4C8CE","carbonBottom":"#A0A5AD","well":"#2B2D31","keycapTop":"#26272A","keycapPressedTop":"#404145","legend":"#F0F0F0","touchpadTop":"#8F949C","acento":"#2F7DDB"}
];
export const findSkin=id=>skins.find(s=>s.id===id);
export function adjacent(id,delta){
  const idx=skins.findIndex(s=>s.id===id);
  return skins[(idx+delta+skins.length)%skins.length].id;
}
// Antes de que el Duo publique su carcasa solo se conoce la de la foto.
// Nunca convertir un clic local o el acuse HTTP en confirmación del teléfono.
export function mirrorSkin(paint,report,send,now=Date.now){
  let shown='azul98',pending=null,confirmed=null,online=false;
  function draw(id){
    const skin=findSkin(id);if(!skin)return;
    shown=id;paint(skin);
  }
  function update(id,connected){
    online=connected;
    confirmed=online && findSkin(id) ? id : null;
    if(pending && confirmed!==pending.id && online && now()<pending.until)return;
    const failed=pending && confirmed!==pending.id;
    pending=null;
    if(confirmed)draw(confirmed);
    report(!online?'Vista local · Duo sin señal':!confirmed?'Actualiza la app del Duo para cambiar la carcasa':
      failed?'Sin confirmar · se muestra la carcasa del Duo':'Sincronizada con el Duo');
  }
  function choose(id){
    if(!findSkin(id))return;
    if(online&&!confirmed){report('Actualiza la app del Duo para cambiar la carcasa');return;}
    draw(id);
    if(!online||!confirmed){report('Vista local · pendiente de conexión con la app actualizada');return;}
    pending={id,until:now()+8500};
    report('Esperando confirmación del Duo…');
    send('skin',id);
  }
  draw(shown);
  return {update,choose,step(delta){choose(adjacent(shown,delta));}};
}
