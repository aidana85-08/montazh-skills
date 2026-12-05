# video_abs.html (абсолютные секунды) -> video.html (секунды от начала сцены)
import re,sys
h=open(sys.argv[1]).read()
def fix(m):
    sec=m.group(0); s=float(re.search(r'data-s="([\d.]+)"',sec).group(1))
    sec=re.sub(r'data-in="([\d.]+)"',lambda x:f'data-in="{max(0,float(x.group(1))-s):.2f}"',sec)
    sec=re.sub(r'data-words="([^"]+)"',lambda x:'data-words="'+' '.join(f'{max(0,float(v)-s):.2f}' for v in x.group(1).split())+'"',sec)
    return sec
open(sys.argv[2],'w').write(re.sub(r'<section.*?</section>',fix,h,flags=re.S))
