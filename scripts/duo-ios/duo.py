#!/usr/bin/env python3
"""Enlace local del gemelo iPhone Duo. Python estándar, sin servidor en la LAN."""
import argparse, base64, hmac, secrets, select, socket, string, time, threading
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import struct
import shutil
import subprocess
import tempfile
import sys
import uuid

BUNDLE = b"com.utmapp.UTM-SE"
HOME = Path.home()
MAP = HOME / "Library/Application Support/Admira/XpaceOS/dispositivos.json"
TARGET = "Omarchy-Duo.utm"

def require(ok, why):
    if not ok:
        raise RuntimeError(why)

def duo():
    data=json.loads(MAP.read_text())
    udid=data.get("iphone-duo-fisico","")
    require(re.fullmatch(r"[a-fA-F0-9]{8}-[a-fA-F0-9]{16}",udid) and list(data.values()).count(udid)==1,
            "No se puede identificar de forma inequívoca el Duo en XpaceOS.")
    return udid

class Documents:
    def __init__(self, udid):
        p=C.c_void_p
        self.lib=L=C.CDLL('/opt/homebrew/lib/libimobiledevice-1.0.dylib')
        self.plist=P=C.CDLL('/opt/homebrew/lib/libplist-2.0.dylib')
        self.dev,self.house,self.afc=p(),p(),p()
        self.ok(L.idevice_new(C.byref(self.dev),udid.encode()),"Conecta el Duo por USB, desbloquéalo y comprueba la confianza del Mac")
        self.ok(L.house_arrest_client_start_service(self.dev,C.byref(self.house),b'OmarchyDuo'),
                "iOS no ha abierto el servicio de compartir archivos")
        self.ok(L.house_arrest_send_command(self.house,b'VendDocuments',BUNDLE),"No se ha podido abrir UTM SE")
        result=p()
        self.ok(L.house_arrest_get_result(self.house,C.byref(result)),"UTM SE no ha respondido")
        P.plist_dict_get_item.restype=p
        require(result.value is not None, "Sin respuesta de iOS.")
        denied=P.plist_dict_get_item(result,b'Error')
        P.plist_free.restype=None
        P.plist_free(result)
        require(not denied,"No hay acceso a Documentos de UTM SE. Instálala y ábrela una vez en el Duo.")
        self.ok(L.afc_client_new_from_house_arrest_client(self.house,C.byref(self.afc)),"No se pudo acceder a Documentos")
        # VendDocuments en iOS puede situar la raíz en Documentos o un nivel por encima.
        info=self.stat("/Documents")
        self.root="/Documents/" if info and info.get("st_ifmt")=="S_IFDIR" else "/"
    def ok(self,err,msg):
        if err:raise RuntimeError(f"{msg} ({err}).")
    def stat(self,path):
        v=C.POINTER(C.c_char_p)()
        err=self.lib.afc_get_file_info(self.afc,path.encode(),C.byref(v))
        if err==8:return None
        self.ok(err,"iOS no pudo leer los atributos de la ruta "+path)
        out={}
        try:
            i=0
            while v[i]:
                out[v[i].decode()]=v[i+1].decode(); i+=2
        finally:
            self.lib.afc_dictionary_free(v)
        return out
    def free(self):
        val=C.c_char_p()
        self.ok(self.lib.afc_get_device_info_key(self.afc,b"FSFreeBytes",C.byref(val)),
                "No puedo comprobar el espacio libre del Duo")
        require(val.value and val.value.isdigit(),"Espacio libre desconocido.")
        return int(val.value)
    def mkdir(self,path):self.ok(self.lib.afc_make_directory(self.afc,path.encode()),"No se pudo crear "+path)
    def rename(self,start,end):
        require(self.stat(end) is None,"Ya hay una máquina con ese nombre. Se conserva sin modificar.")
        self.ok(self.lib.afc_rename_path(self.afc,start.encode(),end.encode()),"No se ha podido finalizar la copia")
    def open(self,path,write):
        h=C.c_uint64()
        if write:require(self.stat(path) is None, "Ya existe el archivo de destino.")
        self.ok(self.lib.afc_file_open(self.afc,path.encode(),2 if write else 1,C.byref(h)),"No se pudo abrir "+path)
        return h
    def seek(self,h,offset):
        self.ok(self.lib.afc_file_seek(self.afc,h,C.c_int64(offset),0),"No se pudo posicionar el archivo")
    def write(self,h,b):
        n=C.c_uint32()
        self.ok(self.lib.afc_file_write(self.afc,h,b,len(b),C.byref(n)),"Error de escritura USB")
        require(n.value==len(b),"Escritura incompleta.")
    def read(self,h,count):
        buf=C.create_string_buffer(count)
        n=C.c_uint32()
        self.ok(self.lib.afc_file_read(self.afc,h,buf,count,C.byref(n)),"Error de lectura USB")
        require(n.value==count,"Lectura incompleta de la copia.")
        return buf.raw
    def close(self,h):self.ok(self.lib.afc_file_close(self.afc,h),"No se pudo cerrar el archivo")
    def finish(self):
        self.lib.afc_client_free(self.afc)
        self.lib.house_arrest_client_free(self.house)
        self.lib.idevice_free(self.dev)


ORIGIN="https://www.ainimation.studio"
PORT=49398
VM_PORT=5976
def vnc_args(secret):
    return ["-object","secret,id=duousb,data="+secret,"-vnc",
            f"127.0.0.1:{VM_PORT-5900},password-secret=duousb,connections=1,power-control=off"]

def read_file(device,path):
    st=device.stat(path)
    require(st and st["st_ifmt"]=="S_IFREG" and 0<int(st["st_size"])<=524288,"Revisa "+path+" en Archivos → UTM.")
    handle=device.open(path,False)
    try:return device.read(handle,int(st["st_size"]))
    finally:device.close(handle)

def write_verified(device,path,data):
    handle=device.open(path,True)
    try:device.write(handle,data)
    finally:device.close(handle)
    require(read_file(device,path)==data,"La configuración no se ha podido verificar.")

def prepare(device,undo=False):
    base=device.root+TARGET+"/"
    path=base+"config.plist"
    backup=base+"antes-de-ios.plist"
    tmp=base+"config-"+uuid.uuid4().hex+".tmp"
    if device.stat(path) is None and device.stat(backup):
        device.rename(backup,path)
        print("Restaurada la configuración previa.")
        if undo:return
    original=read_file(device,path)
    cfg=plistlib.loads(original)
    require(cfg.get('Backend')=='QEMU' and cfg['Information']['Name']=='Omarchy Duo'
            and cfg['System']['Architecture']=='aarch64' and len(cfg['Drive'])==1
            and cfg['Drive'][0]['ImageName']=='omarchy.img'
            and (device.stat(base+'Data/omarchy.img') or {}).get('st_ifmt')=='S_IFREG',
            "No se reconoce la máquina Omarchy Duo original.")
    args=cfg['QEMU']['AdditionalArguments']
    if args:
        key=args[1].split('data=')[-1] if len(args)==4 else ''
        require(re.fullmatch('[a-zA-Z0-9]{8}',key) and args==vnc_args(key),"La VM ya tiene opciones personalizadas. Se conservan.")
        if not undo:return key
        prior=read_file(device,backup)
        cfg['QEMU']['AdditionalArguments']=[]
        require(plistlib.loads(prior)==cfg,"La VM ha cambiado desde la copia de seguridad. Se conserva sin modificar.")
        device.rename(path,tmp)
        try:device.rename(backup,path)
        except BaseException:
            device.rename(tmp,path)
            raise
        device.ok(device.lib.afc_remove_path(device.afc,tmp.encode()),"Queda una copia temporal de la configuración")
        return
    if undo:return
    require(not device.stat(backup),"Ya hay una copia de seguridad previa. No se sobrescribirá.")
    key=''.join(secrets.choice(string.ascii_letters+string.digits) for _ in range(8))
    cfg['QEMU']['AdditionalArguments']=vnc_args(key)
    new=plistlib.dumps(cfg,sort_keys=False)
    write_verified(device,tmp,new)
    require(read_file(device,path)==original,"La configuración de UTM cambió durante la operación.")
    device.rename(path,backup)
    try:
        device.rename(tmp,path)
        require(read_file(device,path)==new,"No se pudo validar la configuración nueva.")
    except BaseException:
        if device.stat(path) and not device.stat(tmp):device.rename(path,tmp)
        if not device.stat(path):device.rename(backup,path)
        raise
    print("Configuración USB preparada. Copia anterior en antes-de-ios.plist. Disco intacto.")
    return key

def usb(udid):
    lib=C.CDLL('/opt/homebrew/lib/libusbmuxd-2.0.dylib')
    class Device(C.Structure):
        _fields_=[('handle',C.c_uint32),('product_id',C.c_uint32),('udid',C.c_char*44),('conn_type',C.c_int),('conn_data',C.c_uint8*200)]
    dev=Device()
    require(lib.usbmuxd_get_device_by_udid(udid.encode(),C.byref(dev))==1 and dev.udid==udid.encode()
            and dev.conn_type==1, "Conecta solo el Duo identificado en XpaceOS por USB y desbloquéalo.")
    return lib,dev.handle

def read(s,n):
    b=bytearray()
    while len(b)<n:
        part=s.recv(n-len(b))
        if not part:raise EOFError()
        b.extend(part)
    return bytes(b)

def response(secret,challenge):
    # La autenticación heredada RFB solo se usa dentro del iPhone, por el cable.
    des=C.CDLL('/usr/lib/libSystem.B.dylib').CCCrypt
    key=bytes(int(format(v,'08b')[::-1],2) for v in secret.encode())
    out=C.create_string_buffer(16)
    n=C.c_size_t()
    require(len(key)==8 and len(challenge)==16 and
            des(0,1,2,key,C.c_size_t(8),None,challenge,C.c_size_t(16),out,C.c_size_t(16),C.byref(n))==0
            and n.value==16,"Autenticación RFB no disponible.")
    return out.raw

def init_rfb(s,key):
    s.settimeout(12)
    proto=b'RFB 003.008\n'
    require(read(s,12)==proto,"UTM no ofrece RFB 3.8.")
    s.sendall(proto)
    require(read(s,read(s,1)[0])==b'\x02',"UTM debe exigir contraseña.")
    s.sendall(b'\x02')
    s.sendall(response(key,read(s,16)))
    require(read(s,4)==bytes(4),"UTM no reconoce la configuración. Reinicia la VM después de apagar Linux.")
    s.sendall(b'\x01')
    w,h,ln=struct.unpack('!HH16xI',read(s,24))
    require(ln<=4096 and valid_size(w,h),"Pantalla de UTM no válida.")
    read(s,ln)
    s.sendall(struct.pack('!B3xBBBBHHHBBB3x',0,32,24,0,1,255,255,255,0,8,16))
    s.sendall(struct.pack('!BxHii',2,2,0,-223))
    return w,h

def valid_size(w,h):
    return 0<w<=4096 and 0<h<=4096 and w*h<=8400000

def rfb_event(s,msg,w,h):
    if re.fullmatch(r'p (\d{1,5}) (\d{1,5}) [0-7]',msg):
        x,y,m=map(int,msg.split()[1:])
        if max(x,y)<=32767:s.sendall(struct.pack("!BBHH",5,m,x*(w-1)//32767,y*(h-1)//32767))
    elif re.fullmatch(r'k [01] \d{1,8}',msg):
        _,down,key=msg.split()
        if 0<int(key)<=0x1ffffff:s.sendall(struct.pack("!BBxxI",4,int(down),int(key)))
    elif re.fullmatch(r'w \d{1,5} \d{1,5} -?1',msg):
        x,y,d=map(int,msg.split()[1:])
        if max(x,y)<=32767:
            for m in ((8 if d<0 else 16),0):s.sendall(struct.pack("!BBHH",5,m,x*(w-1)//32767,y*(h-1)//32767))

def frame(b,op=2):
    n=len(b)
    prefix=bytes([128+op])
    return prefix+(bytes([n]) if n<126 else struct.pack("!BH",126,n) if n<65536 else struct.pack("!BQ",127,n))+b

# El Mac demuestra su identidad antes de que el navegador envíe una credencial.
# Las claves privadas y la huella del propietario viven fuera del sitio público.
CLIENT_ID="861856772040-e1ri6kpu6maagtb6crdfbb923hsaalgb.apps.googleusercontent.com"
CERTS="https://www.googleapis.com/oauth2/v1/certs"
OPENSSL="/usr/bin/openssl"
LOCAL=MAP.parent/"Duo-iOS"
SEED=Path(__file__).resolve().parents[3]/"duo-access"
class Denied(Exception):pass

def check(ok):
    if not ok:raise Denied()

def b64(buf):
    return base64.urlsafe_b64encode(buf).decode("ascii").rstrip("=")

def decode(txt):
    check(isinstance(txt,str) and re.fullmatch(r"[a-zA-Z0-9_-]+",txt))
    raw=base64.urlsafe_b64decode(txt+"="*(-len(txt)%4))
    check(b64(raw)==txt)
    return raw

def openssl(*args,data):
    r=subprocess.run([OPENSSL,*args],input=data,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=5)
    check(r.returncode==0)
    return r.stdout

def verify_cert(cert,signed,signature):
    pub=openssl("x509","-noout","-pubkey",data=cert.encode("ascii"))
    with tempfile.TemporaryDirectory(prefix="DuoVerify-") as root:
        path=Path(root)
        (path/"google.pub").write_bytes(pub)
        (path/"sig").write_bytes(signature)
        openssl("dgst","-sha256","-verify",str(path/"google.pub"),"-signature",str(path/"sig"),data=signed)

def google_certs():
    # Ninguna credencial, dato del teléfono o identificador viaja en esta petición.
    import urllib.request
    with urllib.request.urlopen(CERTS,timeout=8) as r:
        check(r.status==200 and r.geturl()==CERTS)
        return json.loads(r.read(65536))

def verified_owner(token,nonce,udid,expected,certs=google_certs):
    h,p,s=token.split('.')
    header=json.loads(decode(h))
    check(isinstance(header,dict) and header.get("alg")=="RS256" and not header.get("crit"))
    kid=header.get("kid")
    check(isinstance(kid,str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,128}",kid))
    pem=certs().get(kid)
    check(isinstance(pem,str))
    verify_cert(pem,(h+"."+p).encode("ascii"),decode(s))
    claims=json.loads(decode(p))
    check(isinstance(claims,dict))
    now=int(time.time())
    iat,exp=claims.get("iat"),claims.get("exp")
    check(claims.get("iss") in ("accounts.google.com","https://accounts.google.com")
          and claims.get("aud")==CLIENT_ID and claims.get("azp",CLIENT_ID)==CLIENT_ID
          and type(iat)==int and type(exp)==int and now-300<=iat<=now+60 and iat<exp and now<exp
          and claims.get("nonce")==nonce and claims.get("email_verified") is True)
    email=claims.get('email')
    sub=claims.get('sub')
    check(isinstance(email,str) and email.lower().endswith("@gmail.com")
          and isinstance(sub,str) and 0<len(sub)<=255)
    digest=hashlib.sha256((udid+"\0"+email.lower()).encode()).hexdigest()
    check(hmac.compare_digest(digest,expected))
    return sub,min(exp,now+3600)

def private_files():
    # Se preconfigura en el Mac. Nunca se registra al primer usuario web que llegue.
    root=LOCAL if (LOCAL/'bridge.pem').exists() else SEED
    for item in [root,root/'bridge.pem',root/'owner.sha256']:
        require(item.exists() and not item.is_symlink() and item.stat().st_uid==os.getuid()
                and item.stat().st_mode & 0o077==0,"Falta la configuración privada del propietario del Duo en este Mac.")
    fingerprint=(root/'owner.sha256').read_text().strip()
    require(re.fullmatch('[a-f0-9]{64}',fingerprint),"Configuración del propietario no válida.")
    return root/'bridge.pem',fingerprint

def keep_mac_copy():
    # Solo al ejecutar el lanzador en el Mac, nunca en respuesta a una página.
    # No instala un agente ni habilita arranque automático.
    src=Path(__file__).resolve().parent
    if src==LOCAL or not SEED.is_dir():return
    key,_=private_files()
    LOCAL.mkdir(exist_ok=True,mode=0o700)
    require(not LOCAL.is_symlink() and LOCAL.stat().st_uid==os.getuid()
            and LOCAL.stat().st_mode & 0o077==0,"Revisa los permisos de la carpeta del enlace.")
    if key.parent==LOCAL:
        require(hmac.compare_digest(key.read_bytes(),(SEED/'bridge.pem').read_bytes()) and
                (LOCAL/'owner.sha256').read_bytes()==(SEED/'owner.sha256').read_bytes(),
                "Se conserva la identidad que ya tiene este Mac.")
    with tempfile.TemporaryDirectory(dir=LOCAL) as tmp:
        for name in ('owner.sha256','bridge.pem','Duo.swift','duo.py','iOS.command'):
            srcfile=(SEED if name in ('owner.sha256','bridge.pem') else src)/name
            dest=Path(tmp)/name
            shutil.copyfile(srcfile,dest)
            dest.chmod(0o700 if name=='iOS.command' else 0o600)
            os.replace(dest,LOCAL/name)
    print("Enlace disponible en",LOCAL/'iOS.command',flush=True)

class Account:
    def __init__(self,udid,mode,identity):
        self.udid,self.mode=udid,mode
        self.key,self.expected=identity
        self.until=0
        self.sub=None
        self.ticket=None

    def authenticate(self,ws):
        ws.settimeout(8)
        client=receive(ws)
        check(re.fullmatch(r'hello [A-Za-z0-9_-]{43}',client))
        nonce="duo-v2-"+secrets.token_urlsafe(32)
        challenge=f"{client[6:]}|{nonce}|{self.mode}"
        sign=openssl('dgst','-sha256','-sign',str(self.key),data=challenge.encode())
        ws.sendall(frame(f"challenge {nonce} {self.mode} {b64(sign)}".encode(),1))
        ws.settimeout(120)
        kind,_,proof=receive(ws,8192).partition(' ')
        if kind=="resume":
            check(self.ticket and self.until>time.time())
            digest=b64(hmac.new(self.ticket,challenge.encode(),'sha256').digest())
            check(hmac.compare_digest(proof,digest))
        elif kind=="google":
            sub,exp=verified_owner(proof,nonce,self.udid,self.expected)
            check(self.sub is None or self.sub==sub)
            self.sub,self.until=sub,exp
        else:raise Denied()
        self.ticket=secrets.token_bytes(32)
        ws.settimeout(12)
        ws.sendall(frame(f"ok {self.mode} {self.until} {b64(self.ticket)}".encode(),1))

def receive(s,limit=90):
    op,ln=read(s,2)
    if op==136:raise EOFError()
    require(op==129 and ln&128 and (ln&127)<127,"Mensaje no válido.")
    n=ln&127
    if n==126:
        n=struct.unpack('!H',read(s,2))[0]
        require(n>=126,"Tamaño no válido.")
    require(n<=limit,"Mensaje demasiado largo.")
    mask=read(s,4)
    return bytes(a^mask[i%4] for i,a in enumerate(read(s,n))).decode("ascii")

def accept_ws(ws,account):
    ws.settimeout(6)
    buf=bytearray()
    while not buf.endswith(b'\r\n\r\n'):
        require(len(buf)<8192,"Petición larga.")
        buf.extend(read(ws,1))
    first,*items=buf.decode("ascii").strip().split('\r\n')
    require(first=='GET /duo/account HTTP/1.1',"Ruta no válida.")
    fields={}
    for line in items:
        k,_,v=line.partition(':')
        require(k.lower() not in fields,"Cabecera duplicada.")
        fields[k.lower()]=v.strip()
    key=fields.get('sec-websocket-key','')
    require(fields.get('origin')==ORIGIN and fields.get('host')==f'127.0.0.1:{PORT}' and
            fields.get('upgrade','').lower()=='websocket' and fields.get('sec-websocket-version')=='13'
            and re.fullmatch('[a-zA-Z0-9+/]{22}==',key),"Sitio no autorizado.")
    digest=base64.b64encode(hashlib.sha1((key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest())
    ws.sendall(b'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+digest+b'\r\n\r\n')
    try:account.authenticate(ws)
    except (Denied,ValueError,TypeError,RecursionError):
        ws.sendall(frame(b'denied',1))
        raise Denied()

def send_rfb(ws,s,size):
    w,h=size
    def request(incremental):
        s.sendall(struct.pack('!BBHHHH',3,incremental,0,0,w,h))
    request(0)
    while True:
        ready,_,_=select.select([ws,s],[],[],10)
        if ws in ready:rfb_event(s,receive(ws),w,h)
        if s not in ready:continue
        kind=read(s,1)[0]
        if kind==2:continue
        if kind==3:
            length=struct.unpack('!3xI',read(s,7))[0]
            require(length<=1048576,"Portapapeles no admitido.")
            read(s,length)
            continue
        require(kind==0,"Respuesta de UTM no reconocida.")
        count=struct.unpack('!xH',read(s,3))[0]
        require(count<=8192,"Demasiados rectángulos.")
        resize=False
        for _ in range(count):
            x,y,a,b,encoding=struct.unpack('!HHHHi',read(s,12))
            if encoding==-223 and valid_size(a,b):
                w,h=a,b
                resize=True
            else:
                require(encoding==0 and a*b>0 and x+a<=w and y+b<=h,'Dimensiones de UTM incorrectas.')
                pixels=read(s,4*a*b)
                ws.sendall(frame(struct.pack('!6H',w,h,x,y,a,b)+pixels))
        request(int(not resize))

def capture(ws,exe,udid):
    with subprocess.Popen([exe],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=0) as child:
        try:
            child.stdin.write(udid.encode()+b'\n')
            child.stdin.close()
            while True:
                ready,_,_=select.select([ws,child.stdout],[],[],24)
                if ws in ready:raise EOFError()
                require(child.stdout in ready,"No hay señal de la pantalla USB.")
                size=child.stdout.read(4)
                require(len(size)==4,"Pantalla USB desconectada.")
                length=struct.unpack('!I',size)[0]
                require(0<length<5000000,"Fotograma inválido.")
                data=bytearray()
                while len(data)<length:
                    chunk=child.stdout.read(length-len(data))
                    require(chunk,"Pantalla desconectada.")
                    data.extend(chunk)
                ws.sendall(frame(data))
        finally:
            if child.poll() is None:child.terminate()

def launch(udid):
    try:
        run=subprocess.run(['/usr/bin/xcrun','devicectl','device','process','launch','--device',udid,'--timeout','12',BUNDLE.decode()],
            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=18)
        if run.returncode==0:
            print("Xcode ha enviado la apertura de UTM SE.")
            return
    except (OSError, subprocess.TimeoutExpired):pass
    print("Abre UTM SE en el Duo. Si no aparece la máquina, toca Archivos → En mi iPhone → UTM → Omarchy-Duo.utm.")

def serve(server,account,session):
    print("Enlace local activo. Pulsa iOS en el gemelo y usa la cuenta propietaria. Ctrl+C para terminar.",flush=True)
    while True:
        ws,_=server.accept()
        with ws:
            try:accept_ws(ws,account)
            except (OSError,ValueError,RuntimeError,EOFError,Denied,subprocess.TimeoutExpired):
                continue
            def expire(sock=ws):
                try:sock.shutdown(socket.SHUT_RDWR)
                except OSError:pass
            timer=threading.Timer(max(0,account.until-time.time()),expire)
            timer.daemon=True
            timer.start()
            try:
                require(duo()==account.udid,"Ha cambiado el Duo en XpaceOS.")
                usb(account.udid)
                print("Propietario verificado. Conectando el Duo.",flush=True)
                session(ws)
            except (OSError,RuntimeError,EOFError,ValueError):
                try:ws.sendall(frame(b'offline',1))
                except OSError:pass
            finally:
                timer.cancel()
                print("Sesión cerrada. Puedes volver a pulsar iOS.",flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("modo",choices=['pantalla','utm','restaurar'],default="pantalla",nargs="?")
    parser.add_argument("--conservar",action="store_true")
    args=parser.parse_args()
    mode=args.modo
    udid=duo()
    if mode=='restaurar':
        usb(udid)
        dev=Documents(udid)
        try:prepare(dev,True)
        finally:dev.finish()
        print("Configuración USB desactivada. No se toca el disco.")
        return
    if args.conservar:keep_mac_copy()
    account=Account(udid,'ios' if mode=='pantalla' else 'utm',private_files())
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as server,tempfile.TemporaryDirectory(prefix="DuoIOS-") as root:
        server.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        server.bind(('127.0.0.1',PORT))
        server.listen(1)
        if mode=='pantalla':
            print("iOS · Pantalla completa del Duo, incluidas las notificaciones. No se captura hasta verificar tu cuenta.")
            exe=os.path.join(root,'Duo')
            subprocess.run(['/usr/bin/xcrun','swiftc','-swift-version','5','-O',str(Path(__file__).with_name('Duo.swift')),'-o',exe],check=True)
            serve(server,account,lambda ws:capture(ws,exe,udid))
        else:
            usb(udid)
            dev=Documents(udid)
            try:secret=prepare(dev)
            finally:dev.finish()
            launch(udid)
            print("Pulsa ▶ en Omarchy Duo y deja UTM SE en primer plano.")
            def vm(ws):
                lib,handle=usb(udid)
                fd=lib.usbmuxd_connect(handle,VM_PORT)
                require(fd>=0,"No llega señal de Omarchy Duo.")
                with socket.socket(fileno=fd) as conn:
                    send_rfb(ws,conn,init_rfb(conn,secret))
            serve(server,account,vm)

if __name__=="__main__":
    try:main()
    except (EOFError,KeyboardInterrupt,BrokenPipeError,ConnectionResetError):
        print("Enlace cerrado.")
    except (OSError,ValueError,RuntimeError,subprocess.CalledProcessError,KeyError,socket.timeout,plistlib.InvalidFileException) as exc:
        sys.exit("Enlace no disponible. "+str(exc))
