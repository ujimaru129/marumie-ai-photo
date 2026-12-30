# MARUMIE Hidamari の LUT を、Lightroom / Camera Raw の「プロファイル」（.xmp）にする。
# Camera Raw の「プロファイルを作成」で .cube を読み込んだときと同じ形（crs:RGBTable）で書き出す。
#   表の中身：形式 1・版 1・3 次元・分割数 N（各 uint32 LE）
#             → 格子点ごとに (R,G,B) の uint16 から「何もしないときの値」を引いた int16（R がいちばん外側、B がいちばん内側）
#             → 原色 0（sRGB）・ガンマ 1（sRGB）・色域 0（切り詰め）・量の下限 0.0・上限 2.0（double）
#   文字列化：先頭に元の長さ（uint32 LE）を付けて zlib 圧縮 → 85 文字の表で 4 バイトずつ 5 文字に（下の桁から）
#   名前（Table_xxx）は、表の中身の MD5
# 使い方: python3 make_hidamari_profile.py <出力 .xmp>
import hashlib, struct, sys, uuid, zlib
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from make_hidamari_lut import grade

N = 32
ENC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?`'|()[]{}@%$#"

def table_bytes(grade=grade):
    x = np.linspace(0, 1, N)
    r, g, b = np.meshgrid(x, x, x, indexing='ij')           # R が外側、B が内側
    out = np.round(grade(np.stack([r, g, b], -1)) * 65535).astype(np.int64)
    nop = np.round(np.stack([r, g, b], -1) * 65535).astype(np.int64)
    d = (out - nop).astype('<i2')
    head = struct.pack('<4I', 1, 1, 3, N)
    tail = struct.pack('<3I', 0, 1, 0) + struct.pack('<2d', 0.0, 2.0)
    return head + d.tobytes() + tail

def encode(raw):
    data = struct.pack('<I', len(raw)) + zlib.compress(raw, 9)
    s = []
    for i in range(0, len(data), 4):
        chunk = data[i:i + 4]
        v = int.from_bytes(chunk.ljust(4, b'\0'), 'little')
        for _ in range(len(chunk) + 1):
            s.append(ENC[v % 85]); v //= 85
    return ''.join(s)

# Lightroom では「MARUMIE Cinema」という名前で出す（中身は Photoshop の Hidamari と同じ LUT）。
# ID は最初の名前（MARUMIE Hidamari）から作ったものを変えない（これをかけた写真が迷子にならないように）。
def profile_xmp(name='MARUMIE Cinema', group='MARUMIE', grade=grade, uid_name='MARUMIE Hidamari'):
    raw = table_bytes(grade)
    h = hashlib.md5(raw).hexdigest().upper()
    uid = uuid.uuid5(uuid.NAMESPACE_URL, 'marumie/' + uid_name).hex.upper()
    alt = lambda tag, v: f'   <crs:{tag}>\n    <rdf:Alt>\n     <rdf:li xml:lang="x-default">{v}</rdf:li>\n    </rdf:Alt>\n   </crs:{tag}>\n'
    return (
        '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core 7.0">\n'
        ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n'
        '  <rdf:Description rdf:about=""\n'
        '    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"\n'
        '   crs:PresetType="Look"\n'
        f'   crs:Cluster="{group}"\n'
        f'   crs:UUID="{uid}"\n'
        '   crs:SupportsAmount="True"\n'
        '   crs:SupportsColor="True"\n'
        '   crs:SupportsMonochrome="False"\n'
        '   crs:SupportsHighDynamicRange="True"\n'
        '   crs:SupportsNormalDynamicRange="True"\n'
        '   crs:SupportsSceneReferred="True"\n'
        '   crs:SupportsOutputReferred="True"\n'
        '   crs:CameraModelRestriction=""\n'
        '   crs:Copyright="MARUMIE"\n'
        '   crs:ContactInfo=""\n'
        '   crs:Version="19.0"\n'
        '   crs:ProcessVersion="15.4"\n'
        '   crs:ConvertToGrayscale="False"\n'
        f'   crs:RGBTable="{h}"\n'
        f'   crs:Table_{h}="{encode(raw)}"\n'
        '   crs:HasSettings="True">\n'
        + alt('Name', name) + alt('Group', group) +
        '  </rdf:Description>\n'
        ' </rdf:RDF>\n'
        '</x:xmpmeta>\n'), uid, h

if __name__ == '__main__':
    xmp, uid, h = profile_xmp()
    open(sys.argv[1] if len(sys.argv) > 1 else 'MARUMIE Hidamari.xmp', 'w', encoding='utf-8').write(xmp)
    print(uid, h, len(xmp))
