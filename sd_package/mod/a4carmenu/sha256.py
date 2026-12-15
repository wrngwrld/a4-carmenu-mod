# sha256 of a file, for the unit's micropython (M.I.B.) and CPython alike
import sys
try:
    import hashlib
except ImportError:
    import uhashlib as hashlib
try:
    import binascii
except ImportError:
    import ubinascii as binascii
h = hashlib.sha256()
f = open(sys.argv[1], 'rb')
while True:
    b = f.read(65536)
    if not b:
        break
    h.update(b)
f.close()
print(binascii.hexlify(h.digest()).decode())
