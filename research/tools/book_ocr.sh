#!/usr/bin/env bash
# Extract page spreads from the scanned 1977 book PDF, split them into single pages and
# recognise them (Russian). Usage: book_ocr.sh <book.pdf> <out_dir> <vendor_tools_dir>
# A repeated run checks the copy against research/manifest.json and redoes only what is missing.
# A page whose recognised text is empty names its file, and the exit code is non-zero.
set -euo pipefail
# --page <tesseract dir> <image> <base>: one page, run in parallel by the main pass below. The text
# is written apart (ocr-part/, a name of this process) and moved in whole: a second run at the same
# time neither writes into it nor sees half of it
if [[ "${1:-}" == --page && $# -eq 4 ]]; then
  part="${4%/*}/../ocr-part/${4##*/}.$$"
  mkdir -p "${part%/*}"
  if "$2/usr/bin/tesseract" "$3" "${part}" -l rus --psm 3 > /dev/null 2>&1 && [[ -s "${part}.txt" ]]; then
    mv "${part}.txt" "$4.txt"
    exit 0
  fi
  rm -f "${part}.txt"
  echo "RES004 $3: распознанный текст пуст или tesseract упал" >&2
  exit 1
fi
if [[ $# -ne 3 ]]; then
  echo "RES001 book_ocr.sh: usage: book_ocr.sh <book.pdf> <out_dir> <vendor_tools_dir>" >&2
  exit 2
fi
pdf="$1"
out="$2"
tess="$3/tess"
here="$(cd "$(dirname "$0")" && pwd)"
export LD_LIBRARY_PATH="${tess}/usr/lib/x86_64-linux-gnu"
export TESSDATA_PREFIX="${tess}/usr/share/tesseract-ocr/4.00/tessdata"
export OMP_THREAD_LIMIT=1
# the images and texts are those of this PDF: another file in the same directory starts it all again
sum="$(sha256sum "${pdf}")"
if [[ "$(cat "${out}/source.sha256" 2> /dev/null || true)" != "${sum%% *}" ]]; then
  rm -rf "${out}/spreads" "${out}/pages" "${out}/ocr" "${out}/book-ocr.txt"
fi
mkdir -p "${out}/spreads" "${out}/pages" "${out}/ocr"
printf '%s\n' "${sum%% *}" > "${out}/source.sha256"
failed=0

if ! node "${here}/inventory.mjs" spreads "${out}"; then
  pdfimages -j "${pdf}" "${out}/spreads/s"
fi
for spread in "${out}"/spreads/s-*.jpg; do
  n="$(basename "${spread}" .jpg)"
  n="${n#s-}"
  # a spread is done with both halves or as one page; a left half alone is cut again
  if [[ -e "${out}/pages/s${n}-A.jpg" ]]; then continue; fi
  if [[ -e "${out}/pages/s${n}-L.jpg" && -e "${out}/pages/s${n}-R.jpg" ]]; then continue; fi
  size="$(identify -format '%w %h' "${spread}")"
  if [[ "${size% *}" -gt "${size#* }" ]]; then
    # halves are cut in a directory of this run and moved in whole (right first: a left half alone
    # is cut again)
    cut="$(mktemp -d "${out}/cut.XXXXXX")"
    convert "${spread}" -crop 50%x100% +repage "${cut}/%d.jpg"
    mv "${cut}/1.jpg" "${out}/pages/s${n}-R.jpg"
    mv "${cut}/0.jpg" "${out}/pages/s${n}-L.jpg"
    rmdir "${cut}"
  else
    cp "${spread}" "${out}/pages/s${n}-A.jpg"
  fi
done

# image and text base of every page still to recognise, separated by zero bytes
node "${here}/inventory.mjs" ocr "${out}" \
  | xargs -0 -r -n 2 -P 10 "${here}/book_ocr.sh" --page "${tess}" || failed=1

# a file of this run only: a second run at the same time does not write into it
part="$(mktemp "${out}/book-ocr.txt.XXXXXX")"
while IFS= read -r -d '' text; do
  printf '\n===== %s =====\n' "$(basename "${text}" .txt)" >> "${part}"
  cat "${text}" >> "${part}"
done < <(find "${out}/ocr" -name '*.txt' -print0 | sort -z || true)
node "${here}/inventory.mjs" book-check "${out}" || failed=1
# the comparison of *.md and src/data/ trusts book-ocr.txt: a complete text, a mark for every page
pages="$(find "${out}/pages" -name '*.jpg' | wc -l)"
if [[ "$(grep -c '^===== ' "${part}" || true)" -ne "${pages}" ]]; then failed=1; fi
if [[ "${failed}" -eq 0 ]]; then mv "${part}" "${out}/book-ocr.txt"; else rm -f "${part}"; fi
echo "book: failed=${failed}"
exit "${failed}"
