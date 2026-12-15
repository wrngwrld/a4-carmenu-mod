#!/usr/bin/env python3
"""Minimal read-only QNX6 filesystem reader.

usage: qnx6_extract.py IMAGE list [REGEX]
       qnx6_extract.py IMAGE extract REGEX OUTDIR

Layout follows the Linux qnx6 driver (fs/qnx6): 0x2000 boot area, 0x1000 superblock
area, then data blocks.  Little endian only.
"""
import os
import re
import struct
import sys

SB_MAGIC = 0x68191122
BOOT = 0x2000
SB_AREA = 0x1000


class Qnx6:
    def __init__(self, path):
        self.f = open(path, 'rb')
        sb = self._read_sb(BOOT)
        if sb is None:
            raise SystemExit('no QNX6 superblock at 0x2000')
        self.bs = sb['blocksize']
        self.data0 = BOOT + SB_AREA
        # second superblock sits after the data area; use the newer one
        sb2 = self._read_sb(self.data0 + sb['num_blocks'] * self.bs)
        if sb2 and sb2['serial'] > sb['serial']:
            sb = sb2
        self.sb = sb
        self.ptrs_per_block = self.bs // 4

    def _read_sb(self, off):
        self.f.seek(off)
        b = self.f.read(512)
        if len(b) < 392 or struct.unpack_from('<I', b, 0)[0] != SB_MAGIC:
            return None

        def root(o):
            size = struct.unpack_from('<Q', b, o)[0]
            ptr = list(struct.unpack_from('<16I', b, o + 8))
            levels = b[o + 72]
            return {'size': size, 'ptr': ptr, 'levels': levels}
        return {
            'serial': struct.unpack_from('<Q', b, 8)[0],
            'blocksize': struct.unpack_from('<I', b, 48)[0],
            'num_inodes': struct.unpack_from('<I', b, 52)[0],
            'num_blocks': struct.unpack_from('<I', b, 60)[0],
            'inode': root(72), 'bitmap': root(152), 'longfile': root(232),
        }

    def block(self, n):
        self.f.seek(self.data0 + n * self.bs)
        return self.f.read(self.bs)

    def _walk(self, ptr, level, out):
        if ptr == 0xFFFFFFFF:
            return
        if level == 0:
            out.append(ptr)
            return
        b = self.block(ptr)
        for p in struct.unpack('<%dI' % self.ptrs_per_block, b):
            if p != 0xFFFFFFFF:
                self._walk(p, level - 1, out)

    def blocks_of(self, ptrs, levels, size):
        out = []
        for p in ptrs:
            self._walk(p, levels, out)
        need = (size + self.bs - 1) // self.bs
        return out[:need]

    def read_data(self, ptrs, levels, size):
        chunks = [self.block(n) for n in self.blocks_of(ptrs, levels, size)]
        return b''.join(chunks)[:size]

    def read_root(self, name):
        r = self.sb[name]
        return self.read_data(r['ptr'], r['levels'], r['size'])

    def load_tables(self):
        self.inodes = self.read_root('inode')
        self.longfile = self.read_root('longfile')

    def inode(self, n):
        e = self.inodes[(n - 1) * 128:n * 128]
        size = struct.unpack_from('<Q', e, 0)[0]
        mode = struct.unpack_from('<H', e, 32)[0]
        ptr = list(struct.unpack_from('<16I', e, 36))
        levels = e[100]
        return {'size': size, 'mode': mode, 'ptr': ptr, 'levels': levels}

    def file_data(self, ino):
        return self.read_data(ino['ptr'], ino['levels'], ino['size'])

    def longname(self, idx):
        off = idx * self.bs
        ln = struct.unpack_from('<H', self.longfile, off)[0]
        return self.longfile[off + 2:off + 2 + ln].decode('utf-8', 'replace')

    def listdir(self, ino_num):
        d = self.file_data(self.inode(ino_num))
        for i in range(0, len(d) - 31, 32):
            num, sz = struct.unpack_from('<IB', d, i)
            if num == 0:
                continue
            if sz <= 27:
                name = d[i + 5:i + 5 + sz].decode('utf-8', 'replace')
            else:
                name = self.longname(struct.unpack_from('<I', d, i + 8)[0])
            if name in ('.', '..'):
                continue
            yield name, num

    def walk(self, ino_num=1, prefix='', seen=None):
        seen = seen if seen is not None else set()
        if ino_num in seen:
            return
        seen.add(ino_num)
        for name, num in self.listdir(ino_num):
            ino = self.inode(num)
            path = prefix + '/' + name
            kind = ino['mode'] & 0o170000
            yield path, num, ino
            if kind == 0o040000:
                yield from self.walk(num, path, seen)


def main():
    img, cmd = sys.argv[1], sys.argv[2]
    fs = Qnx6(img)
    fs.load_tables()
    rx = re.compile(sys.argv[3]) if len(sys.argv) > 3 else None
    for path, num, ino in fs.walk():
        if (ino['mode'] & 0o170000) != 0o100000:
            continue
        if rx and not rx.search(path):
            continue
        if cmd == 'list':
            print('%12d  %s' % (ino['size'], path))
        elif cmd == 'extract':
            out = os.path.join(sys.argv[4], path.lstrip('/'))
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with open(out, 'wb') as w:
                w.write(fs.file_data(ino))
            print('%12d  %s' % (ino['size'], path))


if __name__ == '__main__':
    main()
