#!/usr/bin/env bash
# Run in WSL with the Android checkout next to this project.
set -euo pipefail
cd "$(dirname "$0")/.."
test -d .git && test -d app/skins || exit 1
export SRC="${SRC:-$PWD/../E2Tv/app/src/main/java/ru/e2tv}"
export W="${W:-$PWD/work}"
test -f "$SRC/MainActivity.kt"
mkdir -p "$W" "$W/deps" app/runtime
export PYTHONPATH="$W/pylib:${PYTHONPATH:-}"
python3 -c 'import fontTools' 2>/dev/null || python3 -m pip install --target "$W/pylib" fonttools==4.69.1
download(){
  local path="$1" v="$2" jar="$W/deps/${1##*/}-$2.jar"
  if [[ ! -s "$jar" ]]; then
    curl -fsSL --retry 2 -o "$jar" "https://repo.maven.apache.org/maven2/$path/$v/${jar##*/}"
  fi
  echo "$jar"
}
if [[ -z "${CP:-}" ]]; then
  CP=""
  for module in kotlin-compiler-embeddable kotlin-script-runtime kotlin-stdlib; do
    CP+="$(download org/jetbrains/kotlin/$module 1.9.20):"
  done
  CP+="$(download org/jetbrains/kotlin/kotlin-reflect 1.6.10):"
  CP+="$(download org/jetbrains/intellij/deps/trove4j 1.0.20200330):"
  CP+="$(download org/jetbrains/annotations 13.0)"
fi
stdlib="$W/kotlin-stdlib-js.jar"
if [[ ! -f "$stdlib" ]]; then stdlib="$(download org/jetbrains/kotlin/kotlin-stdlib-js 1.9.20)"; fi
echo "972db752f939ea93375761a923c09881bb9cbd024434c8cf74162807e99b4506  $stdlib" | sha256sum -c -
python3 -B tools/android.py
java -Xmx3g -cp "$CP" org.jetbrains.kotlin.cli.js.K2JSCompiler -nowarn \
  -Xir-produce-js -Xir-dce -ir-output-dir "$W/ir" -ir-output-name enigma \
  -libraries "$stdlib" -main call "$W"/gen/*.kt port/*.kt
python3 tools/assets.py
cp "$W"/bundle/{*.ttf,*.webp,catalog.js} "$W/ir/enigma.js" app/runtime/

if [[ ! -s "$W/fflate.tgz" ]]; then
  curl -fsSL --retry 2 -o "$W/fflate.tgz" https://registry.npmjs.org/fflate/-/fflate-0.8.2.tgz
fi
echo "61fd5061e2fc8e5e3e3129f7f2fec7bd78a313e1bf4becbf1cc1cc9998d141dc  $W/fflate.tgz" | sha256sum -c -
tar xOzf "$W/fflate.tgz" package/umd/index.js > app/runtime/fflate.js
tar xOzf "$W/fflate.tgz" package/LICENSE > app/runtime/LICENSE.fflate
