#!/usr/bin/env bash
# Makes the film of a boss from its rendered pictures (film.py), as the game loads it: WebM and, for
# browsers without VP9, MP4, both silent, and the still that stands in for them.
#   tools/blender/film.sh intro_clapper <number of the picture for the still>
set -euo pipefail
cd "$(dirname "$0")/../.."
id=$1
from="tools/blender/out/$id/${id}_%02d.png"
to="apps/game/public/assets/intro/${id#intro_}"
mkdir -p "$(dirname "$to")"
in=(-loglevel error -y -framerate 12 -i "$from" -pix_fmt yuv420p -an)
color=(-colorspace bt709 -color_primaries bt709 -color_trc bt709)
scale=(-vf "scale=1280:720:out_color_matrix=bt709")
for pass in 1 2; do
  out=$([ "$pass" = 1 ] && echo "-f null /dev/null" || echo "$to.webm")
  # shellcheck disable=SC2086
  ffmpeg "${in[@]}" "${scale[@]}" "${color[@]}" -c:v libvpx-vp9 -b:v 1100k -g 24 -row-mt 1 \
    -pass "$pass" -passlogfile "$(dirname "$to")/.pass" $out
done
rm -f "$(dirname "$to")"/.pass*
ffmpeg "${in[@]}" "${scale[@]}" "${color[@]}" -c:v libx264 -preset veryslow -tune animation -crf 23 -g 24 \
  -movflags +faststart "$to.mp4"
ffmpeg -loglevel error -y -i "$(printf "$from" "$2")" -vf scale=1280:720 -quality 82 "$to.webp"
ls -l "$to".*
