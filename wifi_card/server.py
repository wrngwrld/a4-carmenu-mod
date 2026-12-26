# The customizer over the car's Wi-Fi: gives the phone the page and the car's original files, and takes the finished look.
# It writes only into LOOK on the card; the installer (custom.sh) checks everything again and changes the MMI.
# usage: micropython server.py ADDRESS PORT SECONDS WEB BACKUP LOOK [UNIT BOOTS]     (M.I.B.'s MicroPython 1.17, and CPython for the tests)
import sys
try:
    import usocket as socket
except ImportError:
    import socket
try:
    import uselect as select
except ImportError:
    import select
try:
    import utime as time
except ImportError:
    import time
try:
    import hashlib
except ImportError:
    import uhashlib as hashlib
try:
    import binascii
except ImportError:
    import ubinascii as binascii
try:
    import uos as os
except ImportError:
    import os

ADDRESS, PORT, SECONDS, WEB, BACKUP, LOOK = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5], sys.argv[6]
UNIT, BOOTS = (sys.argv + ['', ''])[7:9]         # the MMI's own files: only read, for cars that are not in the backup yet
CARS = ('AU492', 'AU491', 'AU496', 'AU493', 'AU494', 'AU495', 'AU276', 'AU426', 'AU736')
FILES = ('MEKKA_COMPASS', 'OPS', 'ARA', 'CARMENU', 'MAINWIZARD')


def files_of(car):
    """the names of a car's files: the allroad shares the Avant's parking aid, the Q2 has no trailer assist"""
    return [f + '_' + ('AU492' if car == 'AU496' and f == 'OPS' else car) for f in FILES if car != 'AU276' or f != 'ARA']


KZB = [n + '.kzb' for c in CARS for n in files_of(c)]
ORIGINALS = KZB + [
    n + '.canim' for n in ('A4_avant_NavigationPlus', 'A4_avant_quattro_NavigationPlus', 'A4_NavigationPlus',
                           'A4_quattro_NavigationPlus', 'A4_allroad_quattro_NavigationPlus', 'A5_NavigationPlus',
                           'A5_quattro_NavigationPlus', 'Q2_NavigationPlus', 'Q2_quattro_NavigationPlus',
                           'Q5_NavigationPlus', 'Q5_quattro_NavigationPlus', 'Q7_quattro_NavigationPlus')] + ['menu_background.png']      # this one: saved by custom.sh
TYPES = {'html': 'text/html; charset=utf-8', 'js': 'text/javascript; charset=utf-8', 'css': 'text/css; charset=utf-8',
         'json': 'application/json', 'woff2': 'font/woff2'}
CARD = LOOK + '/..'
SHOTS = CARD + '/a4screens'
LOGS = {'installer.txt': CARD + '/a4carmenu_log.txt', 'wifi-test.txt': CARD + '/a4wifi_log.txt', 'screenshots.txt': SHOTS + '/dmdt.txt'}
CHUNK = 8192
BOOT_MAX = 2000000


def say(s):
    print(s)


def random(n):
    f = open('/dev/urandom', 'rb')
    r = f.read(n)
    f.close()
    return r


r = random(3)
PIN = str(1000 + (r[0] * 65536 + r[1] * 256 + r[2]) % 9000)
TOKEN = binascii.hexlify(random(16)).decode()
wrong = 0               # wrong PINs so far: after five nobody gets in until the script is started again
got = {}                # files of the look that have arrived whole: name -> SHA-256

LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-'
MOD = ('command.sh', 'custom.sh', 'a4carmenu/server.py', 'a4carmenu/sha256.py', 'a4carmenu/update.sh')


def plain(s, extra=''):
    """only harmless characters, and no way out of a folder"""
    return 0 < len(s) < 100 and s[0] not in './' and '..' not in s and '//' not in s and all([c in LETTERS + extra for c in s])

LOGIN = ('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
         '<title>MMI car customizer</title><style>body{font:18px/1.5 system-ui;background:#17191d;color:#d9dce1;margin:0;padding:32px;'
         'max-width:28em}h1{line-height:1.15}input,button{font:inherit;padding:13px;margin:8px 0;border-radius:10px;border:1px solid #555;'
         'background:#202328;color:#fff;width:100%%;box-sizing:border-box}</style><h1>Connected to your MMI</h1><p>%s</p>%s</html>')
FORM = ('<form method="post" action="/"><input name="pin" inputmode="numeric" autocomplete="off" aria-label="PIN" autofocus>'
        '<button>Open the customizer</button></form>')


class Gone(Exception):
    """the phone has closed the connection, or does not answer any more"""


def wait(sock, what, ms):
    p = select.poll()
    p.register(sock, what)
    return bool(p.poll(ms))


def again(e):
    return bool(e.args) and e.args[0] in (11, 35)           # EAGAIN


def recv(c, n, ms=20000):
    while True:
        if not wait(c, select.POLLIN, ms):
            raise Gone()
        try:
            d = c.recv(n)
        except OSError as e:
            if again(e):
                continue
            raise Gone()
        if not d:
            raise Gone()
        return d


def send(c, data):
    while data:
        if not wait(c, select.POLLOUT, 20000):
            raise Gone()
        try:
            n = c.send(data)
        except OSError as e:
            if again(e):
                continue
            raise Gone()
        data = data[n:]


def head(c, status, kind, size, more=''):
    send(c, ('HTTP/1.1 %s\r\nContent-Type: %s\r\nContent-Length: %d\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n'
             'Connection: close\r\n%s\r\n' % (status, kind, size, more)).encode())


def reply(c, status, text, kind='text/plain; charset=utf-8', more=''):
    b = text.encode()
    head(c, status, kind, len(b), more)
    send(c, b)


def size_of(path):
    """size of a file, or -1"""
    try:
        f = open(path, 'rb')
    except OSError:
        return -1
    f.seek(0, 2)
    n = f.tell()
    f.close()
    return n


def give(c, path, kind):
    n = size_of(path)
    if n < 0:
        reply(c, '404 Not Found', 'not there')
        return
    head(c, '200 OK', kind, n)
    f = open(path, 'rb')
    try:
        while n > 0:                                      # a log may grow meanwhile: not more than announced
            b = f.read(min(CHUNK, n))
            if not b:
                break
            send(c, b)
            n -= len(b)
    finally:
        f.close()


def body(c, rest, size, limit=2000):
    """a small request body as text"""
    if size > limit:
        raise Gone()
    while len(rest) < size:
        rest += recv(c, size - len(rest))
    return rest[:size].decode()


def refuse(c, rest, size, status, text):
    """an answer to a request whose body is not wanted: it is read first, or the phone may not get the answer"""
    left = min(size, 8000000) - len(rest)
    while left > 0:
        left -= len(recv(c, min(CHUNK, left)))
    reply(c, status, text)


def fields(text):
    out = {}
    for q in text.split('&'):
        k, _, v = q.partition('=')
        out[k] = v
    return out


def checksum_of(name):
    """the checksum that Audi's file has, from the installer's list: "NAME) OSHA=..." or, for a boot animation, "NAME:..." """
    text = '' if not UNIT else installer()
    n = name[:name.rfind('.')]
    key = n + (':' if name[-6:] == '.canim' else ') OSHA=')
    i = text.find(key)
    return text[i + len(key):i + len(key) + 64] if i >= 0 else ''


def installer():
    try:
        f = open(WEB + '/../../custom.sh')
    except OSError:
        return ''
    t = f.read()
    f.close()
    return t


def original(name):
    """where one of Audi's files is: the backup on the card. A car that is asked for the first time is read from the MMI and put
    into the backup, if it is Audi's original (for the rescue card, which is made before anything is installed)"""
    kept = BACKUP + '/' + name
    if size_of(kept) > 0:
        return kept
    there = (BOOTS if name[-6:] == '.canim' else UNIT) + '/' + name
    if not UNIT or size_of(there) <= 0:
        return kept
    try:
        h = hashlib.sha256()
        a = open(there, 'rb')
        try:
            b = open(kept + '.new', 'wb')
            try:
                while True:
                    d = a.read(CHUNK)
                    if not d:
                        break
                    h.update(d)
                    b.write(d)
            finally:
                b.close()
        finally:
            a.close()
        if binascii.hexlify(h.digest()).decode() == checksum_of(name):
            os.rename(kept + '.new', kept)
            say('original saved: ' + name)
            return kept
    except OSError:                                       # the card is full, for example
        pass
    try:
        os.remove(kept + '.new')
    except OSError:
        pass
    return there                                          # the phone sees for itself that it is not the original


def take(c, name, rest, size):
    """one file of the look: only known names, .kzb files only in the original's size"""
    if name[:1] == '/':                                   # part of an update: a number
        name = name[1:]
        good = 0 < len(name) < 4 and all([x in '0123456789' for x in name]) and 0 < size <= BOOT_MAX
    elif name in ('boot.canim', 'menu_background.mod.png'):
        good = 0 < size <= BOOT_MAX
    elif name[-8:] == '.mod.kzb' and name[:-8] + '.kzb' in KZB:
        good = size > 0 and size == size_of(BACKUP + '/' + name[:-8] + '.kzb')
    else:
        good = False
    if not good:
        refuse(c, rest, size, '400 Bad Request', 'unexpected file or size')
        return
    got.pop(name, None)
    h = hashlib.sha256()
    f = open(LOOK + '/' + name, 'wb')
    try:
        n = 0
        d = rest[:size]
        while True:
            if d:
                h.update(d)
                f.write(d)
                n += len(d)
            if n >= size:
                break
            d = recv(c, min(CHUNK, size - n))
    finally:
        f.close()
    got[name] = binascii.hexlify(h.digest()).decode()
    if '.' in name:
        say('received: %s (%d KB)' % (name, size // 1024))
    reply(c, '200 OK', got[name])


def order(c, what, q):
    """install or restore: writes what the installer needs to know; True: done, the server can stop"""
    car = q.get('car')
    if car not in CARS:
        reply(c, '400 Bad Request', 'unknown car')
        return False
    lines = ['CAR ' + car]
    if what == 'install':
        for n in files_of(car):
            if n + '.mod.kzb' not in got:
                reply(c, '409 Conflict', n + ' has not arrived')
                return False
            lines.append('MSHA %s %s' % (n, got[n + '.mod.kzb']))
        if q.get('boot') == '1':
            if 'boot.canim' not in got:
                reply(c, '409 Conflict', 'the boot animation has not arrived')
                return False
            lines.append('BSHA boot ' + got['boot.canim'])
        if q.get('menu') == '1':
            if 'menu_background.mod.png' not in got:
                reply(c, '409 Conflict', 'the menu background has not arrived')
                return False
            lines.append('MENUSHA menu ' + got['menu_background.mod.png'])
    lines.append('DO ' + what + ' end')                   # last: the installer takes the order only with this line
    f = open(LOOK + '/order.txt', 'w')
    f.write('\n'.join(lines) + '\n')
    f.close()
    say('order from the phone: ' + what)
    try:
        reply(c, '200 OK', 'ok')
    except Gone:
        pass
    return True


def update(c, text):
    """a new version of the script and the page. text: the version, then "NUMBER PLACE" for every file; True: done"""
    lines = text.split('\n')
    version = lines[0]
    out = []
    places = []
    for line in lines[1:]:
        n, _, place = line.partition(' ')
        if n not in got or place in places or not (place in MOD or place[:14] == 'a4carmenu/web/' and plain(place[14:], '/')):
            reply(c, '400 Bad Request', 'unexpected or missing: ' + line[:60])
            return False
        places.append(place)
        out.append('%s %s %s' % (n, got[n], place))
    if not plain(version) or 'custom.sh' not in places or 'a4carmenu/server.py' not in places or 'a4carmenu/web/index.html' not in places:
        reply(c, '400 Bad Request', 'not a whole version')
        return False
    for name, text in (('update.txt', '\n'.join(out) + '\n'), ('version.txt', version + '\n'), ('order.txt', 'DO update end\n')):
        f = open(LOOK + '/' + name, 'w')
        f.write(text)
        f.close()
    say('order from the phone: update to ' + version)
    try:
        reply(c, '200 OK', 'ok')
    except Gone:
        pass
    return True


def text_of(path):
    try:
        f = open(path)
    except OSError:
        return ''
    t = f.read(4000)
    f.close()
    return t


def note(name, text):
    f = open(LOOK + '/' + name, 'w')
    f.write(text)
    f.close()


def is_shot(name):
    return len(name) == 8 and name[4:] == '.png' and all([x in '0123456789' for x in name[:4]])


def shots():
    """the screenshots that are whole: name -> name on the card, which can be in capitals there (0001.PNG)"""
    new = text_of(LOOK + '/shots.new').strip()
    try:
        return {x.lower(): x for x in os.listdir(SHOTS) if is_shot(x.lower()) and x.lower() != new}
    except OSError:
        return {}


def tools(c, method, path, rest, size):
    """the Tools page: what is installed, logs, screenshots (web/shots.sh takes them), restart; True: there is an order"""
    if method == 'GET' and path == '':
        out = ['version ' + text_of(WEB + '/../VERSION').strip(), 'left %d' % max(0, left)]
        out += ['file ' + x for x in text_of(LOOK + '/status.txt').split('\n') if x]
        state = text_of(LOOK + '/shots.txt').split()
        out.append('shots ' + (' '.join(state[:3]) if len(state) == 4 else 'none 0 0'))
        there = shots()
        out += ['shot %s %d' % (x, size_of(SHOTS + '/' + there[x])) for x in sorted(there)]
        out += ['log %s %d' % (x, size_of(LOGS[x])) for x in sorted(LOGS) if size_of(LOGS[x]) > 0]
        reply(c, '200 OK', '\n'.join(out) + '\n')
    elif method == 'GET' and path[:5] == '/log/' and path[5:] in LOGS:
        give(c, LOGS[path[5:]], 'text/plain; charset=utf-8')
    elif method == 'GET' and path[:6] == '/shot/' and is_shot(path[6:]):
        give(c, SHOTS + '/' + shots().get(path[6:], path[6:]), 'image/png')
    elif method == 'DELETE' and path[:6] == '/shot/' and is_shot(path[6:]):
        try:
            os.remove(SHOTS + '/' + shots().get(path[6:], path[6:]))
            reply(c, '200 OK', 'ok')
        except OSError:
            reply(c, '404 Not Found', 'not there')
    elif method == 'POST' and path == '/shoot':
        q = fields(body(c, rest, size))
        try:
            count, pause = int(q.get('count', '1')), int(q.get('pause', '3'))
        except ValueError:
            count = pause = 0
        if not (1 <= count <= 90 and 1 <= pause <= 30):
            reply(c, '400 Bad Request', 'unexpected number')
        elif text_of(LOOK + '/shots.txt')[:4] in ('', 'none'):
            reply(c, '409 Conflict', 'this MMI cannot take screenshots')
        elif text_of(LOOK + '/shots.txt')[:7] == 'running' or size_of(LOOK + '/shoot.txt') > 0:
            reply(c, '409 Conflict', 'already running')
        else:
            note('shoot.txt', '%d %d end\n' % (count, pause))
            reply(c, '200 OK', 'ok')
    elif method == 'POST' and path == '/stop':
        note('stop.txt', 'stop\n')
        reply(c, '200 OK', 'ok')
    elif method == 'POST' and path == '/restart':
        note('order.txt', 'DO reboot end\n')
        say('order from the phone: restart the MMI')
        try:
            reply(c, '200 OK', 'ok')
        except Gone:
            pass
        return True
    else:
        refuse(c, rest, size, '404 Not Found', 'not there')
    return False


def handle(c):
    """answers one request; True: there is an order for the installer"""
    global wrong
    buf = b''
    while b'\r\n\r\n' not in buf:
        if len(buf) > 8192:
            raise Gone()
        buf += recv(c, 2048, 3000)
    i = buf.find(b'\r\n\r\n')
    lines = buf[:i].decode().split('\r\n')
    rest = buf[i + 4:]
    first = lines[0].split(' ')
    if len(first) < 3:
        raise Gone()
    method = first[0]
    path = first[1].split('?')[0]
    size = 0
    known = False
    for h in lines[1:]:
        k, _, v = h.partition(':')
        k = k.lower()
        if k == 'content-length':
            size = int(v.strip())
        elif k == 'cookie':
            known = ('a4=' + TOKEN) in [x.strip() for x in v.split(';')]
    if size < 0:
        raise Gone()

    if path == '/':
        text = 'Enter the PIN that the MMI shows.'
        if method == 'POST' and not known:
            pin = fields(body(c, rest, size)).get('pin', '')
            if wrong < 5 and pin == PIN:
                say('phone connected')
                known = True
            else:
                wrong += 1
                say('wrong PIN')
                text = 'Wrong PIN, please try again.'
        if known:
            reply(c, '303 See Other', '', more='Location: /web/index.html?car\r\nSet-Cookie: a4=%s; Path=/; HttpOnly; SameSite=Strict\r\n' % TOKEN)
        elif wrong >= 5:
            reply(c, '403 Forbidden', LOGIN % ('Too many wrong PINs. Start the script on the MMI again.', ''), TYPES['html'])
        else:
            reply(c, '200 OK', LOGIN % (text, FORM), TYPES['html'])
        return False
    if not known and method == 'GET' and path[:5] == '/web/' and path[-5:] == '.html':       # a page still open from an earlier start
        reply(c, '303 See Other', '', more='Location: /\r\n')
        return False
    if not known:
        refuse(c, rest, size, '403 Forbidden', 'PIN needed')
        return False
    if method == 'GET' and path[:5] == '/web/' and plain(path[5:], '/'):
        give(c, WEB + path[4:], TYPES.get(path.split('.')[-1], 'text/plain; charset=utf-8'))
    elif method == 'GET' and path[:10] == '/original/' and path[10:] in ORIGINALS:
        give(c, original(path[10:]), 'application/octet-stream')
    elif method == 'PUT' and path[:6] == '/look/':
        take(c, path[6:], rest, size)
    elif method == 'GET' and path == '/version':
        give(c, WEB + '/../VERSION', 'text/plain; charset=utf-8')
    elif method == 'PUT' and path[:8] == '/update/':
        take(c, path[7:], rest, size)
    elif method == 'POST' and path == '/update':
        return update(c, body(c, rest, size, 20000))
    elif path == '/tools' or path[:7] == '/tools/':
        return tools(c, method, path[6:], rest, size)
    elif method == 'POST' and path in ('/install', '/restore'):
        return order(c, path[1:], fields(body(c, rest, size)))
    else:
        refuse(c, rest, size, '404 Not Found', 'not there')
    return False


def address():
    # the MMI's getaddrinfo refuses a port number without the socket type ("addrinfo error 9")
    try:
        return socket.getaddrinfo(ADDRESS, PORT, socket.AF_INET, socket.SOCK_STREAM)[0][-1]
    except OSError:
        return bytes([16, 2, PORT >> 8, PORT & 255] + [int(x) for x in ADDRESS.split('.')] + [0] * 8)      # QNX: length, AF_INET, port, address


# One of the MMI's own programs listens on this port on all addresses. A server on exactly the hotspot's address gets the
# phone's connections there; the other program keeps running and has them back at the end.
# If the script still runs from an earlier start, that one sees the new number in server.on (custom.sh) and ends: wait for it.
OWN = text_of(LOOK + '/server.on')
tries = 0
while True:
    s = socket.socket()
    try:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(address())
        s.listen(8)
        break
    except OSError as e:
        s.close()
        tries += 1
        if tries == 1:
            say('waiting for the port (is the script still running from before?)')
        if tries > 20:
            say('port %d cannot be used: %r' % (PORT, e))
            say('Restart the MMI and run the script again.')
            sys.exit(3)
        time.sleep(1)

say('')
say('  On your phone (in the car\'s Wi-Fi) open:')
say('     http://%s:%d' % (ADDRESS, PORT))
say('     PIN: ' + PIN)
say('')
say('Leave the ignition on. Stops by itself in %d minutes.' % (SECONDS // 60))
left, last = SECONDS, time.time()
idle = []               # open connections that have not sent anything yet (browsers open spare ones)
done = replaced = False
while not done and left > 0:
    if text_of(LOOK + '/server.on') != OWN:
        replaced = True
        break
    now = time.time()
    left -= now - last if 0 <= now - last < 200 else 1       # the MMI's clock starts in 1970 and may jump to the real time
    last = now
    p = select.poll()
    p.register(s, select.POLLIN)
    for c in idle:
        p.register(c, select.POLLIN)
    ready = [x[0] if isinstance(x[0], int) else x[0].fileno() for x in p.poll(1000)]       # CPython: numbers, MicroPython: sockets
    if s.fileno() in ready:
        try:
            c = s.accept()[0]
            c.setblocking(False)
            idle.append(c)
        except OSError:
            pass
    for c in [c for c in idle if c.fileno() in ready]:
        idle.remove(c)
        try:
            done = handle(c) or done
        except Gone:
            pass
        except Exception as e:                          # one broken request must not end the session
            say('note: %r' % e)
        try:
            c.close()
        except OSError:
            pass
        if done:
            break
    while len(idle) > 12:
        idle.pop(0).close()
for c in idle:
    c.close()
s.close()
if not done and not replaced:
    say('Time is up.')
