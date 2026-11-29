#!/bin/bash
# The game trailer, captured from the real game on a virtual clock (lib.js). The trailer is ONE take (oner.js): one
# town from its first villagers to the dragon, the camera circling it — time-lapse, a walk in a villager's eyes, fire.
#   tools/trailer/build.sh            # render the one-take → out/trailer.mp4
#   tools/trailer/build.sh montage    # the older cut-scene montage (s*.js scenes, windows in CUT)
#   tools/trailer/build.sh cut        # re-cut the montage only;  build.sh s4-city — re-render one scene, re-cut
# Needs ffmpeg. Scenes run one at a time, niced: the machine crawls under parallel captures.
set -euo pipefail
cd "$(dirname "$0")"
SCENES=(s1 s2-walls s3-army s4-city s5-views s6-dragon)   # (s4-siege: the old cut's Castle; the city now opens walled)
export NODE_PATH="$(cd ../..; pwd)/node_modules:$(cd ..; pwd)/node_modules"
if [ -z "${1:-}" ]; then nice -n 19 node oner.js && cp out/oner.mp4 out/trailer.mp4 && ffprobe -v error -show_entries format=duration,size -of csv=p=0 out/trailer.mp4; exit; fi
[ "$1" = "montage" ] && set -- ""   # (the montage: every scene, then the cut)
if [ "${1:-}" != "cut" ]; then
  for s in "${SCENES[@]}"; do if [ -z "${1:-}" ] || [ "$1" = "$s" ]; then echo "scene $s" >&2; nice -n 19 node "$s.js"; fi; done
fi
# the cut (≈1 min): each clip a window "file:start:length" (seconds; length 0 = to its end), faded out 0.35 s, a
# window that starts mid-clip faded in 0.4 s
CUT=(s1.mp4:0:0 s2-walls.mp4:0:8 s3-army.mp4:1:9 s4-city.mp4:17:11 s5-views.mp4:1.5:8 s6-dragon.mp4:0:0)
cd out && mkdir -p cut && rm -f cut/*.mp4
i=0
for spec in "${CUT[@]}"; do
  IFS=: read -r f ss d <<< "$spec"; full=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  d=$(python3 -c "print(min($full-$ss, $d) if $d>0 else $full-$ss)"); fin=""
  if python3 -c "exit(0 if $ss>0 else 1)"; then fin="fade=t=in:st=0:d=0.4,"; fi
  fo=$(python3 -c "print(max(0,$d-0.35))"); i=$((i+1))
  ffmpeg -y -loglevel error -ss "$ss" -i "$f" -t "$d" -vf "${fin}fade=t=out:st=$fo:d=0.35,fps=30,scale=1920:1080,setsar=1" -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "cut/$(printf %02d $i).mp4"
  echo "$i $f $ss+$d" >&2
done
ls cut/*.mp4 | sed "s|^cut/|file '|; s|$|'|" > cut/list.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i cut/list.txt -c copy -movflags +faststart trailer.mp4
ffprobe -v error -show_entries format=duration,size -of csv=p=0 trailer.mp4
