#!/usr/bin/env bash
# Mirror the eltroll2.ru ZiU-682B section (pages and images) for offline study.
# Usage: mirror_eltroll2.sh <out_dir>
# What to hold is listed in research/manifest.json: a repeated run fetches only what is missing
# or broken, never a known missing image. A failed download names its file, and the exit code
# is non-zero. MIRROR_DELAY sets the pause between requests (1 s by default).
set -euo pipefail
if [[ $# -ne 1 ]]; then
  echo "RES001 mirror_eltroll2.sh: usage: mirror_eltroll2.sh <out_dir>" >&2
  exit 2
fi
out="$1"
here="$(cd "$(dirname "$0")" && pwd)"
ua="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
mkdir -p "${out}/pages" "${out}/img"
failed=0

# fetch <url> <file> <type prefix>: into a temporary file, kept only for code 200 and the type
fetch() {
  local url="$1" file="$2" want="$3" tmp meta code type
  tmp="$(mktemp "${file}.part.XXXXXX")"
  meta="$(curl -sS -L --connect-timeout 20 --max-time 120 -A "${ua}" -o "${tmp}" -w '%{http_code} %{content_type}' "${url}")" || meta="000 none"
  code="${meta%% *}"
  type="${meta#* }"
  if [[ "${code}" == 200 && "${type}" == "${want}"* && -s "${tmp}" ]]; then
    mv "${tmp}" "${file}"
    echo "ok ${file}"
  else
    rm -f "${tmp}"
    echo "RES003 ${file}: загрузка ${url} не удалась: код ${code}, тип ${type}" >&2
    failed=1
  fi
}

plan="$(node "${here}/inventory.mjs" mirror "${out}")"
while read -r kind url file; do
  [[ -n "${kind}" ]] || continue
  if [[ "${kind}" == page ]]; then want=text/html; else want=image/; fi
  fetch "${url}" "${file}" "${want}"
  sleep "${MIRROR_DELAY:-1}"
done <<< "${plan}"

for html in "${out}"/pages/*.html; do
  # a name of this process: a second run at the same time neither writes into it nor moves it
  node "${here}/html2text.mjs" "${html}" > "${html%.html}.txt.part.$$"
  mv "${html%.html}.txt.part.$$" "${html%.html}.txt"
done
node "${here}/inventory.mjs" mirror-check "${out}" || failed=1
echo "mirror: failed=${failed}"
exit "${failed}"
