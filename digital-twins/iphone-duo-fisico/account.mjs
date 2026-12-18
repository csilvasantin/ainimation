// Cuenta del propietario. La pestaña conserva una sesión efímera solo en memoria.
const clientId='861856772040-e1ri6kpu6maagtb6crdfbb923hsaalgb.apps.googleusercontent.com';
// Clave pública del enlace del Duo. La privada se conserva únicamente en el Mac.
const mac='MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA6CM6TWseDhiKYAx9xXa6LE2SlOip6USi3r7KraLFbbznosxOBrlB5+Ng+HT5dc0kwFZEdfIWT2Z+RKOnHetzJ4ERyAd1Cllh7Zjar+Hkd5TdGa/xFyywvARsuBl6sw/jgiiNuNJa7gKKgB/XWsWVeVUCQ3B0RLyrZXYuHCHIiaC/wIlrE0k5StBGCnphs1OVkQP8KsjHgr1ZPwsbRCY8CGkVBZb/J92ZpRDG1h3/PXF9QrYRaO/8KV/LREuj+UgQMLsd5I4OeJI8Tn9jOeeElIo99KsyH200rY1xuBg66xpX58iC+Gjg4R9MNfilA/rFweQk5NL1q+9zzn81lOkoDwIDAQAB';
const bytes=new TextEncoder();
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const encode=raw=>btoa(String.fromCharCode(...new Uint8Array(raw))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random='[A-Za-z0-9_-]{43}';
const challenge=new RegExp('^challenge (duo-v2-'+random+') (ios|utm) ([A-Za-z0-9_-]{342})$');
const approved=new RegExp('^ok (ios|utm) ([0-9]{10}) ('+random+')$');
let sdk;
async function identity(){
  if(!window.google?.accounts?.id){
    sdk??=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='https://accounts.google.com/gsi/client?hl=es';s.async=true;
      s.onload=resolve;s.onerror=()=>{sdk=null;reject(Error());};
      document.head.append(s);
    });
    await sdk;
  }
  return window.google.accounts.id;
}
export async function verifyHost(challenge,sig,spki=mac){
  const key=await crypto.subtle.importKey('spki',decode(spki),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(sig),bytes.encode(challenge));
}
export function ownerSession(host,platform=identity,verify=verifyHost){
  let current=null,account=null,remember=null,auto=true;
  function cancel(){
    current=null;
    account?.cancel?.();
    host.replaceChildren();
  }
  function forget(){
    remember=null;auto=false;cancel();account?.disableAutoSelect?.();
  }
  function begin(send,notice){
    cancel();
    const id=encode(crypto.getRandomValues(new Uint8Array(32)));
    const state=current={phase:'hello'};
    send('hello '+id);
    return async data=>{
      if(current!==state||typeof data!=='string')throw Error();
      const m=challenge.exec(data);
      if(m&&state.phase==='hello'){
        state.phase='checking';
        const [,nonce,mode,signature]=m,statement=id+'|'+nonce+'|'+mode;
        if(!await verify(statement,signature))throw Error('host');
        if(state!==current)return;
        state.mode=mode;
        if(remember?.until>Date.now()){
          const tag=await crypto.subtle.sign('HMAC',remember.key,bytes.encode(statement));
          if(state!==current)return;
          state.phase='sent';send('resume '+encode(tag));return;
        }
        notice('Usa la cuenta de Google vinculada al Duo.');
        const g=await platform();
        if(state!==current)return;
        account=g;
        state.phase='signin';
        g.initialize({client_id:clientId,nonce,auto_select:auto,ux_mode:'popup',callback:res=>{
          if(state!==current||state.phase!=='signin'||!res?.credential)return;
          state.phase='sent';host.replaceChildren();
          notice('Verificando la cuenta en el Mac…');
          send('google '+res.credential);
        }});
        g.renderButton(host,{theme:'filled_black',size:'large',text:'signin_with',locale:'es'});
        if(auto)g.prompt?.();
        return;
      }
      if(data==='denied'){forget();throw Error('denied');}
      const ack=approved.exec(data);
      if(state.phase!=='sent'||!ack||ack[1]!==state.mode)throw Error();
      state.phase='done';
      const until=Number(ack[2])*1000;
      if(until<=Date.now()||until>Date.now()+3660000)throw Error('expired');
      const key=await crypto.subtle.importKey('raw',decode(ack[3]),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      if(current!==state)return;
      remember={key,until};auto=true;
      return {mode:state.mode,until};
    };
  }
  return {begin,cancel,forget,get verified(){return !!remember&&remember.until>Date.now();}};
}
