# .cube（3D LUT）を、Photoshop のカラールックアップが内部で使う ICC デバイスリンク（mft2）に変換する
import struct, sys
import numpy as np

def cube2icc(src, dst, title):
    n = None; vals = []
    for line in open(src):
        t = line.split()
        if not t or t[0].startswith('#'): continue
        if t[0] == 'LUT_3D_SIZE': n = int(t[1]); continue
        try: vals.append([float(x) for x in t[:3]])
        except ValueError: pass
    lut = np.array(vals, np.float64).reshape(n, n, n, 3)       # [b][g][r]（r がいちばん速く変わる）
    clut = np.transpose(lut, (2, 1, 0, 3))                      # [r][g][b]（ICC は最後の入力がいちばん速い）
    clut = np.clip(np.round(clut * 65535), 0, 65535).astype('>u2').tobytes()
    s15 = lambda v: struct.pack('>i', int(round(v * 65536)))
    mft2 = b'mft2' + b'\0' * 4 + struct.pack('>BBBB', 3, 3, n, 0)
    mft2 += b''.join(s15(v) for v in (1, 0, 0, 0, 1, 0, 0, 0, 1))
    mft2 += struct.pack('>HH', 2, 2) + struct.pack('>HH', 0, 65535) * 3 + clut + struct.pack('>HH', 0, 65535) * 3
    a = title.encode('ascii') + b'\0'
    desc = b'desc' + b'\0' * 4 + struct.pack('>I', len(a)) + a + struct.pack('>II', 0, 0) + struct.pack('>HB', 0, 0) + b'\0' * 67
    c = b'MARUMIE\0'
    cprt = b'text' + b'\0' * 4 + c
    pseq = b'pseq' + b'\0' * 4 + struct.pack('>I', 0)
    tags = [(b'desc', desc), (b'cprt', cprt), (b'pseq', pseq), (b'A2B0', mft2)]
    off = 128 + 4 + 12 * len(tags); table = struct.pack('>I', len(tags)); body = b''
    for sig, data in tags:
        while (off + len(body)) % 4: body += b'\0'
        table += sig + struct.pack('>II', off + len(body), len(data)); body += data
    while len(body) % 4: body += b'\0'
    size = 128 + len(table) + len(body)
    hdr = struct.pack('>I', size) + b'ADBE' + bytes([2, 0x10, 0, 0]) + b'link' + b'RGB ' + b'RGB '
    hdr += struct.pack('>6H', 2026, 12, 10, 0, 0, 0) + b'acsp' + b'APPL' + b'\0' * 4 + b'\0' * 4 + b'\0' * 4 + b'\0' * 8
    hdr += struct.pack('>I', 0) + s15(0.9642) + s15(1.0) + s15(0.8249) + b'ADBE' + b'\0' * 16 + b'\0' * 28
    assert len(hdr) == 128
    open(dst, 'wb').write(hdr + table + body)

if __name__ == '__main__':
    cube2icc(sys.argv[1], sys.argv[2], sys.argv[3])
