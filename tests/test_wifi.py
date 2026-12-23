#!/usr/bin/env python3
"""The Wi-Fi card's server (wifi_card/server.py) and MODE wifi of the installer, without Audi's files: small stand-ins
with the right names. The installer therefore refuses them, which is checked too. usage: tests/test_wifi.py [SHELL]"""
import hashlib
import http.client
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHELL = sys.argv[1] if len(sys.argv) > 1 else '/bin/sh'
T = tempfile.mkdtemp()
passed = failed = 0
FILES = ['MEKKA_COMPASS', 'OPS', 'ARA', 'CARMENU', 'MAINWIZARD']


def check(what, ok, info=''):
    global passed, failed
    if ok:
        passed += 1
    else:
        failed += 1
        print('FAIL:', what, info)


def free_port():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    p = s.getsockname()[1]
    s.close()
    return p


subprocess.run([ROOT + '/tools/make_wifi_card.sh', T + '/card'], check=True, stdout=subprocess.DEVNULL)
WEB, BK, LOOK = T + '/card/mod/a4carmenu/web', T + '/card/a4carmenu_backup', T + '/look'
os.makedirs(BK)
os.makedirs(LOOK)
for f in FILES:
    open('%s/%s_AU492.kzb' % (BK, f), 'wb').write(os.urandom(50000 if f == 'CARMENU' else 3000))
open(T + '/card/secret.txt', 'w').write('secret')


class Server:
    def __init__(self, seconds=60):
        self.port = free_port()
        for f in os.listdir(LOOK):
            os.remove(LOOK + '/' + f)
        self.p = subprocess.Popen([sys.executable, '-u', ROOT + '/wifi_card/server.py', '127.0.0.1', str(self.port), str(seconds), WEB, BK, LOOK],
                                  stdout=subprocess.PIPE, text=True)
        self.out = ''
        while 'Stops by itself' not in self.out:
            self.out += self.p.stdout.readline()
        self.pin = re.search(r'PIN: (\d{4})', self.out)[1]
        self.cookie = ''

    def ask(self, method, path, body=None, cookie=None):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        c.request(method, path, body, {'Cookie': self.cookie if cookie is None else cookie})
        r = c.getresponse()
        data = r.read()
        c.close()
        return r.status, data, r.headers

    def login(self):
        s, _, h = self.ask('POST', '/', 'pin=' + self.pin)
        self.cookie = (h['Set-Cookie'] or '').split(';')[0]
        return s, h

    def stop(self):
        self.p.kill()
        self.p.wait()


s = Server()
check('login page', s.ask('GET', '/')[0] == 200)
for m, p in (('GET', '/web/index.html'), ('GET', '/original/OPS_AU492.kzb'), ('PUT', '/look/boot.canim'), ('POST', '/install'), ('POST', '/restore')):
    check('needs the PIN: %s %s' % (m, p), s.ask(m, p, 'x' if m != 'GET' else None)[0] == 403)
check('made-up cookie', s.ask('GET', '/web/index.html', cookie='a4=0123')[0] == 403)
check('wrong PIN', b'Wrong PIN' in s.ask('POST', '/', 'pin=1')[1])
st, h = s.login()
check('right PIN', st == 303 and h['Location'] == '/web/index.html?car' and 'HttpOnly' in h['Set-Cookie'] and 'SameSite=Strict' in h['Set-Cookie'], st)
LIST = [x.split() for x in open(ROOT + '/wifi_card/files.txt') if x[0] != '#']
PAGE = [to[14:] for _, to in LIST if to.startswith('a4carmenu/web/')]
have = sorted(os.path.relpath(os.path.join(d, f), ROOT + '/web') for d, _, fs in os.walk(ROOT + '/web') for f in fs if f[0] != '.')
check('files.txt has the whole page', sorted(PAGE) == have, set(PAGE) ^ set(have))
for name in PAGE:
    st, d, h = s.ask('GET', '/web/' + name + '?x')
    check('page file ' + name, st == 200 and d == open(WEB + '/' + name, 'rb').read())
check('type of scripts', s.ask('GET', '/web/js/app.js')[2]['Content-Type'].startswith('text/javascript'))
big = open(BK + '/CARMENU_AU492.kzb', 'rb').read()
check('original', s.ask('GET', '/original/CARMENU_AU492.kzb')[1] == big)
check('original that is not there', s.ask('GET', '/original/OPS_AU491.kzb')[0] == 404)
for p in ('/web/../../../secret.txt', '/web/..%2f..%2f..%2fsecret.txt', '/original/../secret.txt', '/etc/passwd', '/web/', '/look/order.txt'):
    st, d, _ = s.ask('GET', p)
    check('not given out: ' + p, st == 404 and b'secret' not in d, st)
for p, b in (('/look/../evil', b'x'), ('/look/order.txt', b'x'), ('/look/custom.sh', b'x'), ('/look/OPS_AU492.mod.kzb', b'too short'), ('/look/CARMENU_AU493.mod.kzb', b'x'),
             ('/look/OPS_AU491.mod.kzb', b''), ('/look/boot.canim', b'')):
    check('not taken: ' + p, s.ask('PUT', p, b)[0] == 400)
check('nothing written', os.listdir(LOOK) == [] and not os.path.exists(T + '/evil'), os.listdir(LOOK))
check('install without files', s.ask('POST', '/install', 'car=AU492&boot=0')[0] == 409)
check('install, unknown car', s.ask('POST', '/install', 'car=AU999')[0] == 400)
new = {f: os.urandom(50000 if f == 'CARMENU' else 3000) for f in FILES}
for f in FILES:
    st, d, _ = s.ask('PUT', '/look/%s_AU492.mod.kzb' % f, new[f])
    check('taken: ' + f, st == 200 and d.decode() == hashlib.sha256(new[f]).hexdigest())
# a connection that breaks in the middle of a file: that file no longer counts
c = socket.create_connection(('127.0.0.1', s.port))
c.sendall(('PUT /look/CARMENU_AU492.mod.kzb HTTP/1.1\r\nCookie: %s\r\nContent-Length: 50000\r\n\r\n' % s.cookie).encode() + new['CARMENU'][:20000])
c.close()
time.sleep(0.3)
check('broken upload: no install', s.ask('POST', '/install', 'car=AU492&boot=0')[0] == 409 and not os.path.exists(LOOK + '/order.txt'))
check('sent again', s.ask('PUT', '/look/CARMENU_AU492.mod.kzb', new['CARMENU'])[0] == 200)
check('boot animation missing', s.ask('POST', '/install', 'car=AU492&boot=1')[0] == 409)
# spare connections that send nothing do not hold up the others
spare = [socket.create_connection(('127.0.0.1', s.port)) for _ in range(5)]
t = time.time()
check('beside idle connections', s.ask('GET', '/web/style.css')[0] == 200 and time.time() - t < 2, time.time() - t)
for c in spare:
    c.close()
c = socket.create_connection(('127.0.0.1', s.port))
c.sendall(b'\xff\xfe nonsense\r\n\r\n')
c.close()
check('still there after nonsense', s.ask('GET', '/')[0] == 303)
check('install', s.ask('POST', '/install', 'car=AU492&boot=0')[:2] == (200, b'ok'))
check('server ends', s.p.wait(5) == 0)
order = open(LOOK + '/order.txt').read().split('\n')
check('order', order == ['CAR AU492'] + ['MSHA %s_AU492 %s' % (f, hashlib.sha256(new[f]).hexdigest()) for f in FILES] + ['DO install end', ''], order)

# an update: numbered files, then the list of their places
UP = T + '/up'
shutil.copytree(T + '/card/mod', UP + '/mod')
CARD_LOOK = UP + '/a4carmenu_look'


def tree(d):
    return {os.path.relpath(os.path.join(a, f), d): open(os.path.join(a, f), 'rb').read() for a, _, fs in os.walk(d) for f in fs}


def updated(files, version='v9.9', spoil=None):
    """sends files {place: bytes}, runs update.sh on the card UP; returns its exit code (or None) and what it said"""
    s = Server()
    s.login()
    for i, d in enumerate(files.values()):
        assert s.ask('PUT', '/update/%d' % i, d)[0] == 200
    st, _, _ = s.ask('POST', '/update', '\n'.join([version] + ['%d %s' % x for x in enumerate(files)]))
    if st != 200:
        s.stop()
        return None, st
    s.p.wait(5)
    shutil.rmtree(CARD_LOOK, ignore_errors=True)
    shutil.copytree(LOOK, CARD_LOOK)
    if spoil is not None:
        open(CARD_LOOK + '/%d' % spoil, 'ab').write(b'x')
    shutil.copy(ROOT + '/wifi_card/update.sh', CARD_LOOK)
    r = subprocess.run([SHELL, CARD_LOOK + '/update.sh', UP, sys.executable], env=dict(os.environ, A4_SYNC='true'), capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


new_files = {to: open(ROOT + '/' + frm, 'rb').read() for frm, to in LIST}
first = tree(UP + '/mod')
last = len(new_files) - 1
for what, change in (('no way out of mod/', {'a4carmenu/web/../../../evil': b'x'}), ('only known places', {'a4carmenu/MODE': b'x'}), ('no absolute place', {'/etc/x': b'x'}),
                     ('no other scripts', {'command2.sh': b'x'})):
    check('update refused: ' + what, updated(dict(new_files, **change))[0] is None and tree(UP + '/mod') == first)
check('update refused: incomplete', updated({'custom.sh': b'x'})[0] is None)
check('update refused: odd version', updated(new_files, '../x')[0] is None)
rc, said = updated(new_files, spoil=last)
check('update: damaged file', rc == 1 and 'did not arrive whole' in said and tree(UP + '/mod') == first, said)
rc, said = updated(dict(new_files, **{'custom.sh': b'#!/bin/sh\nif then\n'}))
check('update: broken script', rc == 1 and 'has an error' in said and tree(UP + '/mod') == first, said)
newer = dict(new_files, **{'a4carmenu/web/js/new.js': b'// new', 'custom.sh': new_files['custom.sh'] + b'# newer\n'})
rc, said = updated(newer)
now = tree(UP + '/mod')
check('update: in place', rc == 0 and all(now[p] == d for p, d in newer.items()) and now['a4carmenu/VERSION'] == b'v9.9\n' and now['a4carmenu/MODE'] == b'wifi\n', said)
check('update: the old version is kept', {k: v for k, v in first.items() if k != 'a4carmenu/MODE'} == tree(UP + '/a4carmenu_previous'))

s = Server()
check('version', s.login()[0] == 303 and s.ask('GET', '/version')[1] == open(T + '/card/mod/a4carmenu/VERSION', 'rb').read())
s.stop()
s = Server()
for _ in range(5):
    s.ask('POST', '/', 'pin=1')
st, h = s.login()
check('locked after five wrong PINs', st == 403 and not s.cookie, st)
s.stop()
s = Server(2)
check('ends by itself', s.p.wait(8) == 0 and 'Time is up' in s.p.stdout.read())

# the installer: unknown files on the unit are never touched, the server is not even started
unit = T + '/unit'
os.makedirs(unit)
for f in FILES:
    open('%s/%s_AU492.kzb' % (unit, f), 'w').write('not audi')
open(T + '/ifconfig', 'w').write('#!/bin/sh\necho "\tinet 127.0.0.1 netmask"\n')
os.chmod(T + '/ifconfig', 0o755)
env = dict(os.environ, A4_TDIR=unit, A4_MP=sys.executable, A4_IFCONFIG=T + '/ifconfig', A4_PORT=str(free_port()), A4_SECS='1', A4_WAIT='0', A4_SYNC='true')
r = subprocess.run([SHELL, T + '/card/mod/custom.sh'], env=env, capture_output=True, text=True)
check('installer: unknown files', r.returncode == 1 and 'PIN' not in r.stdout and open(unit + '/OPS_AU492.kzb').read() == 'not audi', r.stdout + r.stderr)
shutil.rmtree(T)
print('%s: wifi %d passed, %d failed' % (SHELL, passed, failed))
sys.exit(1 if failed else 0)
