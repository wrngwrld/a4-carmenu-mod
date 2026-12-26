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
# On the MMI a file moved on the SD card gets a short name (8.3) in capitals, seen in a car with v1.5-beta9: an mv that does the same
os.makedirs(T + '/bin')
open(T + '/bin/mv', 'w').write('''#!/usr/bin/env python3
import os, re, sys
a, b = sys.argv[-2:]
if re.match(r'^[a-z0-9_]{1,8}([.][a-z0-9]{1,3})?$', os.path.basename(b)):
    if os.path.exists(b):
        os.remove(b)
    b = os.path.join(os.path.dirname(b), os.path.basename(b).upper())
os.rename(a, b)
''')
os.chmod(T + '/bin/mv', 0o755)
MMI_PATH = T + '/bin:' + os.environ['PATH']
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
for m, p in (('GET', '/web/js/app.js'), ('GET', '/version'), ('GET', '/original/OPS_AU492.kzb'), ('PUT', '/look/boot.canim'), ('POST', '/install'), ('POST', '/restore')):
    check('needs the PIN: %s %s' % (m, p), s.ask(m, p, 'x' if m != 'GET' else None)[0] == 403)
check('made-up cookie', s.ask('GET', '/web/js/app.js', cookie='a4=0123')[0] == 403)
for p in ('/web/index.html', '/web/tools.html'):
    st, _, h = s.ask('GET', p, cookie='a4=0123')
    check('a page of an earlier start: back to the PIN: ' + p, st == 303 and h['Location'] == '/', st)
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
             ('/look/OPS_AU491.mod.kzb', b''), ('/look/boot.canim', b''), ('/look/menu_background.mod.png', b''), ('/look/menu_background.png', b'x')):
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
check('menu background missing', s.ask('POST', '/install', 'car=AU492&boot=0&menu=1')[0] == 409)
check('menu background: Audi\'s not on the card', s.ask('GET', '/original/menu_background.png')[0] == 404)
pic = os.urandom(5000)
check('menu background taken', s.ask('PUT', '/look/menu_background.mod.png', pic)[0] == 200)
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
check('install', s.ask('POST', '/install', 'car=AU492&boot=0&menu=1')[:2] == (200, b'ok'))
check('server ends', s.p.wait(5) == 0)
order = open(LOOK + '/order.txt').read().split('\n')
check('order', order == ['CAR AU492'] + ['MSHA %s_AU492 %s' % (f, hashlib.sha256(new[f]).hexdigest()) for f in FILES] + ['MENUSHA menu ' + hashlib.sha256(pic).hexdigest(), 'DO install end', ''], order)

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
    r = subprocess.run([SHELL, CARD_LOOK + '/update.sh', UP, sys.executable], env=dict(os.environ, A4_SYNC='true', PATH=MMI_PATH), capture_output=True, text=True)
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

# the Tools page: status, logs, screenshots (with a stand-in for the MMI's display tool), restart
shutil.rmtree(T + '/a4screens', ignore_errors=True)
s = Server()
for m, p in (('GET', '/tools'), ('GET', '/tools/log/installer.txt'), ('GET', '/tools/shot/0001.png'), ('DELETE', '/tools/shot/0001.png'), ('POST', '/tools/shoot'), ('POST', '/tools/restart')):
    check('tools need the PIN: %s %s' % (m, p), s.ask(m, p, 'x' if m == 'POST' else None)[0] == 403)
s.login()
open(LOOK + '/status.txt', 'w').write('OPS_AU492 modified\nBOOT none\n')
open(T + '/a4carmenu_log.txt', 'w').write('a line\n')
info = lambda: s.ask('GET', '/tools')[1].decode().split('\n')
got = info()
check('tools: status', 'file OPS_AU492 modified' in got and 'file BOOT none' in got and 'log installer.txt 7' in got and got[0].startswith('version ') and 'shots none 0 0' in got, got)
check('tools: log', s.ask('GET', '/tools/log/installer.txt')[1] == b'a line\n')
check('tools: no helper, no pictures', s.ask('POST', '/tools/shoot', 'count=1')[0] == 409)
for p in ('/tools/log/../secret.txt', '/tools/log/secret.txt', '/tools/shot/../log.txt', '/tools/shot/00a1.png', '/tools/shot/00001.png', '/tools/x'):
    check('tools: not given out: ' + p, s.ask('GET', p)[0] == 404)
open(T + '/dmdt', 'w').write('#!/bin/sh\n[ "$1" = ts ] && echo picture > "$3"\nexit 0\n')
os.chmod(T + '/dmdt', 0o755)
os.makedirs(T + '/tmp')


def helper(dmdt, number):
    open(LOOK + '/shots.on', 'w').write(str(number) + '\n')
    return subprocess.Popen([SHELL, ROOT + '/web/shots.sh', T, LOOK, str(number)], env=dict(os.environ, A4_DMDT=T + dmdt, A4_TMP=T + '/tmp', PATH=MMI_PATH))


def until(what, seconds=20):
    end = time.time() + seconds
    while time.time() < end:
        if what():
            return True
        time.sleep(0.2)
    return False


shots = lambda: [x.split()[1] for x in info() if x.startswith('shot ')]
h = helper('/dmdt', 1)
check('shots: ready', until(lambda: 'shots idle 0 0' in info()))
for q in ('count=0', 'count=91', 'count=x', 'count=1&pause=0', 'count=1;reboot'):
    check('shots: refused ' + q, s.ask('POST', '/tools/shoot', q)[0] == 400)
check('shots: one', s.ask('POST', '/tools/shoot', 'count=1&pause=1')[0] == 200 and until(lambda: shots() == ['0001.png'] and 'shots idle 1 1' in info()), info())
check('shots: not two at a time', s.ask('POST', '/tools/shoot', 'count=30&pause=1')[0] == 200 and s.ask('POST', '/tools/shoot', 'count=1')[0] == 409)
check('shots: running', until(lambda: len(shots()) >= 2) and any(x.startswith('shots running ') for x in info()), info())
s.ask('POST', '/tools/stop', '')
check('shots: stopped', until(lambda: any(x.startswith('shots idle ') for x in info())), info())
n = len(shots())
check('shots: picture', s.ask('GET', '/tools/shot/0001.png')[1] == b'picture\n' and s.ask('GET', '/tools/shot/0001.png')[2]['Content-Type'] == 'image/png')
check('shots: deleted', s.ask('DELETE', '/tools/shot/0001.png')[0] == 200 and s.ask('GET', '/tools/shot/0001.png')[0] == 404 and s.ask('DELETE', '/tools/shot/0001.png')[0] == 404 and len(shots()) == n - 1)
for f in shots():
    s.ask('DELETE', '/tools/shot/' + f)
open(T + '/a4screens/0089.png', 'w').write('x')           # numbers go on after the highest, 0089 is not octal
s.ask('POST', '/tools/shoot', 'count=1')
check('shots: numbers go on', until(lambda: '0090.png' in shots()), shots())
check('shots: names stay in small letters', sorted(os.listdir(T + '/a4screens')) == ['0089.png', '0090.png', 'dmdt.txt'], os.listdir(T + '/a4screens'))
open(T + '/a4screens/0095.PNG', 'w').write('capitals')    # as v1.5-beta9 left it in a real car
until(lambda: 'shots idle 1 1' in info())                  # the last order is done: the next one is taken
check('shots: capitals: listed and shown', '0095.png' in shots() and s.ask('GET', '/tools/shot/0095.png')[1] == b'capitals', shots())
s.ask('POST', '/tools/shoot', 'count=1')
check('shots: capitals: numbers go on', until(lambda: '0096.png' in shots()) and open(T + '/a4screens/0095.PNG').read() == 'capitals', shots())
check('shots: capitals: deleted', s.ask('DELETE', '/tools/shot/0095.png')[0] == 200 and '0095.PNG' not in os.listdir(T + '/a4screens'))
open(LOOK + '/shots.new', 'w').write('0096.png\n')
check('shots: a half written one is left out', '0096.png' not in shots() and '0090.png' in shots(), shots())
os.remove(LOOK + '/shots.new')
os.remove(LOOK + '/shots.on')
check('shots: helper ends with the server', h.wait(10) == 0)
h = helper('/nothing', 2)
check('shots: no display tool', h.wait(10) == 1 and 'shots none 0 0' in info() and s.ask('POST', '/tools/shoot', 'count=1')[0] == 409)
check('restart', s.ask('POST', '/tools/restart', '')[0] == 200 and s.p.wait(5) == 0 and open(LOOK + '/order.txt').read() == 'DO reboot end\n')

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
# the whole script: status for the Tools page, the helper beside the server, and a restart from the phone
AUDI = ROOT + '/files/'
# another car: its files come from the MMI and are put into the backup, if they are the originals
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
u = tempfile.mkdtemp()
for d in ('mod/a4carmenu/web', 'bk', 'look', 'unit', 'boot'):
    os.makedirs(u + '/' + d)
data = {'CARMENU_AU426': os.urandom(70000), 'OPS_AU492': os.urandom(3000), 'MAINWIZARD_AU426': os.urandom(4000)}
anim = os.urandom(900)
open(u + '/mod/custom.sh', 'w').write(''.join('        %s) OSHA=%s\n            MSHA= ;;\n' % (n, hashlib.sha256(b).hexdigest() if n != 'MAINWIZARD_AU426' else '0' * 64) for n, b in data.items())
                                      + 'BOOTS="Q5_quattro_NavigationPlus:%s"\n' % hashlib.sha256(anim).hexdigest())
for n, b in data.items():
    open('%s/unit/%s.kzb' % (u, n), 'wb').write(b)
open(u + '/boot/Q5_quattro_NavigationPlus.canim', 'wb').write(anim)
code = open(ROOT + '/wifi_card/server.py').read()
code = code[:code.index('# One of the MMI')]
was, sys.argv = sys.argv, ['server.py', '127.0.0.1', '1', '1', u + '/mod/a4carmenu/web', u + '/bk', u + '/look', u + '/unit', u + '/boot']
srv = {}
exec(compile(code, 'server.py', 'exec'), srv)
sys.argv = was
check('other car: read from the MMI, saved', srv['original']('CARMENU_AU426.kzb') == u + '/bk/CARMENU_AU426.kzb' and open(u + '/bk/CARMENU_AU426.kzb', 'rb').read() == data['CARMENU_AU426'])
check('other car: not the original, not saved', srv['original']('MAINWIZARD_AU426.kzb') == u + '/unit/MAINWIZARD_AU426.kzb' and sorted(os.listdir(u + '/bk')) == ['CARMENU_AU426.kzb'])
check('other car: boot animation saved', srv['original']('Q5_quattro_NavigationPlus.canim') == u + '/bk/Q5_quattro_NavigationPlus.canim')
check('other car: not on the MMI', srv['size_of'](srv['original']('ARA_AU426.kzb')) <= 0)
check('files of the allroad and the Q2', 'OPS_AU492' in srv['files_of']('AU496') and len(srv['files_of']('AU496')) == 5 and srv['files_of']('AU276') == ['MEKKA_COMPASS_AU276', 'OPS_AU276', 'CARMENU_AU276', 'MAINWIZARD_AU276'])
shutil.rmtree(u)

if os.path.exists(AUDI + 'OPS_AU492.orig.kzb'):
    for f in FILES:
        shutil.copy('%s%s_AU492.orig.kzb' % (AUDI, f), '%s/%s_AU492.kzb' % (unit, f))
    open(T + '/again', 'w').write('#!/bin/sh\necho x >> "%s/restarts"\n' % T)
    os.chmod(T + '/again', 0o755)
    shutil.rmtree(BK)
    env.update(A4_SECS='60', A4_RESTART=T + '/again', A4_DMDT=T + '/dmdt', A4_TMP=T + '/tmp', PYTHONUNBUFFERED='1', A4_BOOTPLAY=T + '/none/splash.canim')
    p = subprocess.Popen([SHELL, T + '/card/mod/custom.sh'], env=env, stdout=open(T + '/said', 'w'), stderr=subprocess.STDOUT)
    until(lambda: 'Stops by itself' in open(T + '/said').read(), 60)
    s = Server.__new__(Server)
    s.port, s.cookie, s.pin = int(env['A4_PORT']), '', re.search(r'PIN: (\d{4})', open(T + '/said').read())[1]
    s.login()
    until(lambda: 'shots idle 0 0' in info())
    got = info()
    check('script: status', sum(x.endswith('_AU492 original') for x in got) == 5 and 'file BOOT none' in got and 'shots idle 0 0' in got, got)
    # started again while the first one still runs (one only leaves the menu): the new one takes over
    old, p = p, subprocess.Popen([SHELL, T + '/card/mod/custom.sh'], env=env, stdout=open(T + '/said2', 'w'), stderr=subprocess.STDOUT)
    until(lambda: 'Stops by itself' in open(T + '/said2').read(), 60)
    said = open(T + '/said').read(), open(T + '/said2').read()
    check('script: a second start ends the first', old.wait(20) == 0 and 'started again' in said[0] and 'cannot be used' not in said[1] and not os.path.exists(T + '/restarts'), said[1][-500:])
    s.cookie, s.pin = '', re.search(r'PIN: (\d{4})', said[1])[1]
    check('script: the second one works', s.login()[0] == 303 and until(lambda: 'shots idle 0 0' in info()) and os.path.exists(T + '/card/a4carmenu_look/shots.on'), info())
    os.replace(T + '/said2', T + '/said')
    s.ask('POST', '/tools/restart', '')
    check('script: restart', p.wait(20) == 0 and open(T + '/restarts').read() == 'x\n' and 'Nothing was sent' not in open(T + '/said').read(), open(T + '/said').read()[-500:])
    check('script: files as before', all(open('%s/%s_AU492.kzb' % (unit, f), 'rb').read() == open('%s%s_AU492.orig.kzb' % (AUDI, f), 'rb').read() for f in FILES))
shutil.rmtree(T)
print('%s: wifi %d passed, %d failed' % (SHELL, passed, failed))
sys.exit(1 if failed else 0)
