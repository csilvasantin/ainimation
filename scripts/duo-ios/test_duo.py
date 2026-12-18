"""Pruebas locales. No abren dispositivos, pantallas reales ni puertos IP."""
import io
import plistlib
import socket
import unittest
from contextlib import redirect_stdout
import duo
import subprocess, secrets, time, tempfile, hashlib, json, hmac
from pathlib import Path
from unittest.mock import patch


class Memory:
    root = "/Documents/"
    base = root + duo.TARGET + "/"
    path = base + "config.plist"

    def __init__(self):
        cfg = {'Backend':'QEMU','Information':{'Name':'Omarchy Duo'},
               'System':{'Architecture':'aarch64'},'Drive':[{'ImageName':'omarchy.img'}],
               'QEMU':{'AdditionalArguments':[]}}
        self.files = {self.path:plistlib.dumps(cfg),self.base+'Data/omarchy.img':b'disk'}
        self.lib = self
        self.afc = None
        self.ok = lambda err,msg:None
        self.fail = False

    def stat(self,path):
        if path in self.files:return dict(st_ifmt="S_IFREG",st_size=str(len(self.files[path])))

    def open(self,path,write):
        assert write == (path not in self.files)
        return path

    def close(self,h): pass
    def read(self,h,n):return self.files[h][:n]
    def write(self,h,b):self.files[h]=b
    def afc_remove_path(self,afc,path):del self.files[path.decode()]

    def rename(self,start,end):
        assert end not in self.files
        if self.fail and start.endswith('.tmp'):
            self.fail=False
            raise OSError()
        self.files[end]=self.files.pop(start)


class DuoTests(unittest.TestCase):
    def test_roundtrip(self):
        d=Memory()
        initial=dict(d.files)
        with redirect_stdout(io.StringIO()):
            secret=duo.prepare(d)
            self.assertEqual(duo.prepare(d),secret)
            self.assertIn("127.0.0.1:",duo.vnc_args(secret)[-1])
            self.assertIn("password-secret=",duo.vnc_args(secret)[-1])
            duo.prepare(d,True)
        self.assertEqual(initial,d.files)

    def test_abort(self):
        d=Memory()
        original=d.files[d.path]
        d.fail=True
        with self.assertRaises(OSError):duo.prepare(d)
        self.assertEqual(d.files[d.path],original)
        d.files[d.path]=original.replace(b'Omarchy Duo',b'Other')
        with self.assertRaises(RuntimeError):duo.prepare(d)

    def test_web(self):
        for origin,route,allowed in [(duo.ORIGIN,'/duo/account',True),
                                  (duo.ORIGIN,'/duo',False),
                                  (duo.ORIGIN+'.example.com','/duo/account',False)]:
            s,c=socket.socketpair()
            with s,c:
                c.sendall((f'GET {route} HTTP/1.1\r\nHost: 127.0.0.1:{duo.PORT}\r\n'
                           f'Origin: {origin}\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\n'
                           'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n').encode())
                class Bound:
                    def authenticate(self,ws):ws.sendall(duo.frame(b'auth',1))
                if allowed:
                    duo.accept_ws(s,Bound())
                    self.assertTrue(c.recv(1024).endswith(b'auth'))
                else:
                    with self.assertRaises(RuntimeError):duo.accept_ws(s,Bound())

    def test_extended_length_and_limits(self):
        for n in (1700,8193):
            s,c=socket.socketpair()
            with s,c:
                c.sendall(bytes([129,254])+n.to_bytes(2,'big')+bytes(4)+(b'a'*n if n<=8192 else b''))
                if n<=8192:self.assertEqual(duo.receive(s,8192),'a'*n)
                else:
                    with self.assertRaises(RuntimeError):duo.receive(s,8192)

    def test_events(self):
        s,c=socket.socketpair()
        with s,c:
            duo.rfb_event(s,'k 1 32',640,480)
            duo.rfb_event(s,'p 32767 32767 4',640,480)
            self.assertEqual(duo.read(c,14),bytes([4,1,0,0,0,0,0,32,5,4,2,127,1,223]))
            for command in ['p 70000 0 1','k 1 40000000','quit','exec hello']:
                duo.rfb_event(s,command,640,480)
            c.setblocking(False)
            with self.assertRaises(BlockingIOError):c.recv(1024)


class SignedIdentity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory()
        cls.key=Path(cls.temp.name)/'test.pem'
        cls.pem=subprocess.run([duo.OPENSSL,'req','-x509','-newkey','rsa:2048','-nodes',
            '-subj','/CN=Local unit test','-days','1','-keyout',str(cls.key)],stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,check=True).stdout.decode()
        cls.owner=hashlib.sha256(b'device\0example@gmail.com').hexdigest()
    @classmethod
    def tearDownClass(cls):cls.temp.cleanup()

    def token(self,nonce,**updates):
        claims={'sub':'test-id','iss':'https://accounts.google.com','aud':duo.CLIENT_ID,
                'email':'example@gmail.com','email_verified':True,'nonce':nonce,
                'iat':int(time.time()),'exp':int(time.time())+600}
        claims.update(updates)
        head=duo.b64(b'{"alg":"RS256","kid":"test"}')
        unsigned=head+'.'+duo.b64(json.dumps(claims).encode())
        sig=duo.openssl('dgst','-sha256','-sign',str(self.key),data=unsigned.encode())
        return unsigned+'.'+duo.b64(sig)

    def verify(self,token,device='device'):
        return duo.verified_owner(token,'challenge',device,self.owner,lambda:{'test':self.pem})

    def test_owner(self):
        token=self.token('challenge')
        self.assertEqual(self.verify(token)[0],'test-id')
        with self.assertRaises(duo.Denied):self.verify(token,'another-device')
        a,b,sig=token.split('.')
        with self.assertRaises(duo.Denied):self.verify(a+'.'+b+'.'+duo.b64(bytes(256)))

    def test_reject(self):
        for changes in [{'email':'other@gmail.com'},{'email_verified':False},{'exp':5},
                        {'aud':'other'},{'azp':'other'},{'iat':1},{'iss':'other'},{'sub':''}]:
            with self.subTest(field=str(list(changes))):
                with self.assertRaises(duo.Denied):self.verify(self.token('challenge',**changes))
        with self.assertRaises(duo.Denied):self.verify(self.token('old'))

    def test_resume_once(self):
        account=duo.Account('device','ios',(self.key,self.owner))
        class Peer:
            def settimeout(self,_):pass
            def sendall(self,b):self.data=b
        peer=Peer()
        challenge='hello '+duo.b64(secrets.token_bytes(32))
        def receive(ws,*args):
            if not args:return challenge
            nonce=ws.data[4:].decode().split()[1]
            return 'google '+self.token(nonce)
        verify=duo.verified_owner
        with patch.object(duo,'receive',receive),patch.object(duo,'verified_owner',
                lambda *args:verify(*args,certs=lambda:{'test':self.pem})):
            account.authenticate(peer)
        self.assertIn(b'ok ios ',peer.data)
        first=account.ticket
        def resume(ws,*args):
            if not args:return challenge
            nonce=ws.data[4:].decode().split()[1]
            text=challenge[6:]+'|'+nonce+'|ios'
            return 'resume '+duo.b64(hmac.new(first,text.encode(),'sha256').digest())
        with patch.object(duo,'receive',resume):
            account.authenticate(peer)
            self.assertNotEqual(first,account.ticket)
            with self.assertRaises(duo.Denied):account.authenticate(peer)
            account.until=0
            with self.assertRaises(duo.Denied):account.authenticate(peer)

    def test_no_access_by_old_code(self):
        account=duo.Account('device','ios',(self.key,self.owner))
        a,b=socket.socketpair()
        with a,b:
            b.sendall(bytes([129,138])+bytes(4)+b'1234567890')
            with self.assertRaises(duo.Denied):account.authenticate(a)
            self.assertIsNone(account.ticket)

if __name__=='__main__':unittest.main()
