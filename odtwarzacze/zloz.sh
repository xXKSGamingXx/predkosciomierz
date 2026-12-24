#!/bin/sh
# Składa apkę ze wspólnego kodu i folderu muza albo audiopolka.
# Użycie: sh zloz.sh muza folder-docelowy
set -e
cd "$(dirname "$0")"
mkdir -p "$2"
cp -r wspolne/. "$2"
cp -r "$1"/. "$2"
