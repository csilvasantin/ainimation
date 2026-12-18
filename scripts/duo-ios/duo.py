#!/usr/bin/env python3
"""Enlace local del gemelo iPhone Duo. Python estándar, sin servidor en la LAN."""
import argparse, base64, hmac, secrets, select, socket, string, time
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import struct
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

def receive(s):
    op,ln=read(s,2)
    if op==136:raise EOFError()
    require(op==129 and ln&128 and (ln&127)<=90,'Mensaje de control inválido.')
    mask=read(s,4)
    return bytes(a^mask[i%4] for i,a in enumerate(read(s,ln&127))).decode("ascii")

def accept_ws(ws,pin,mode):
    ws.settimeout(6)
    buf=bytearray()
    while not buf.endswith(b'\r\n\r\n'):
        require(len(buf)<4096,"Petición larga.")
        buf.extend(read(ws,1))
    first,*items=buf.decode("ascii").strip().split('\r\n')
    require(first=='GET /duo HTTP/1.1',"Ruta no válida.")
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
    require(hmac.compare_digest(receive(ws),pin),"Código incorrecto.")
    ws.sendall(frame(mode.encode(),1))
    ws.settimeout(15)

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

def wait_vm(udid,secret):
    print("Pulsa ▶ en Omarchy Duo y deja UTM SE en primer plano. Esperando la pantalla por USB…",flush=True)
    lib,handle=usb(udid)
    for _ in range(150):
        fd=lib.usbmuxd_connect(handle,VM_PORT)
        if fd>=0:
            conn=socket.socket(fileno=fd)
            try:return conn,init_rfb(conn,secret)
            except BaseException:
                conn.close()
                raise
        time.sleep(2)
    raise RuntimeError("Sin señal de UTM SE. Comprueba que Omarchy Duo está arrancado con la configuración USB.")

def connect(server,mode):
    pin=f"{secrets.randbelow(10**10):010d}"
    print(f"\nEn el gemelo del Duo pulsa iOS e introduce {pin[:5]} {pin[5:]} . No compartas el código.",flush=True)
    print("Conexión de un solo uso. Ctrl+C o Desconectar detiene el enlace.")
    deadline=time.monotonic()+300
    for _ in range(5):
        server.settimeout(max(0.1,deadline-time.monotonic()))
        ws,_=server.accept()
        try:
            accept_ws(ws,pin,mode)
            return ws
        except (RuntimeError,EOFError,OSError,UnicodeError):
            ws.close()
    raise RuntimeError("Vuelve a iniciar el enlace para renovar el código.")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("modo",choices=['pantalla','utm','restaurar'],default="pantalla",nargs="?")
    mode=parser.parse_args().modo
    udid=duo()
    usb(udid)
    if mode=='restaurar':
        dev=Documents(udid)
        try:prepare(dev,True)
        finally:dev.finish()
        print("Configuración USB desactivada. No se toca el disco.")
        return
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as server,tempfile.TemporaryDirectory(prefix="DuoIOS-") as root:
        server.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        server.bind(('127.0.0.1',PORT))
        server.listen(1)
        if mode=='pantalla':
            print("iOS · Pantalla completa del Duo, incluidas las notificaciones. Conecta solo si quieres mostrarla en este Mac.")
            exe=os.path.join(root,'Duo')
            subprocess.run(['/usr/bin/xcrun','swiftc','-swift-version','5','-O',str(Path(__file__).with_name('Duo.swift')),'-o',exe],check=True)
            with connect(server,'ios') as ws:
                server.close()
                capture(ws,exe,udid)
        else:
            dev=Documents(udid)
            try:secret=prepare(dev)
            finally:dev.finish()
            launch(udid)
            conn,size=wait_vm(udid,secret)
            with conn,connect(server,'utm') as ws:
                server.close()
                print("Conectada la consola de Omarchy Duo.")
                send_rfb(ws,conn,size)

if __name__=="__main__":
    try:main()
    except (EOFError,KeyboardInterrupt,BrokenPipeError,ConnectionResetError):
        print("Enlace cerrado.")
    except (OSError,ValueError,RuntimeError,subprocess.CalledProcessError,KeyError,socket.timeout,plistlib.InvalidFileException) as exc:
        sys.exit("Enlace no disponible. "+str(exc))
