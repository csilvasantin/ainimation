"""Pruebas locales. No abren dispositivos, pantallas reales ni puertos IP."""
import io
import plistlib
import socket
import unittest
from contextlib import redirect_stdout
import duo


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
        for origin,code,allowed in [(duo.ORIGIN,'1234567890',True),
                                  (duo.ORIGIN,'2234567890',False),
                                  (duo.ORIGIN+'.example.com','1234567890',False)]:
            s,c=socket.socketpair()
            with s,c:
                c.sendall((f'GET /duo HTTP/1.1\r\nHost: 127.0.0.1:{duo.PORT}\r\n'
                           f'Origin: {origin}\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\n'
                           'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n').encode()
                          +bytes([129,138])+bytes(4)+code.encode())
                if allowed:
                    duo.accept_ws(s,'1234567890','ios')
                    self.assertTrue(c.recv(1024).endswith(b'ios'))
                else:
                    with self.assertRaises(RuntimeError):duo.accept_ws(s,'1234567890','ios')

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


if __name__=="__main__":unittest.main()
