#!/bin/sh
# Próby wykrywania ruchu i klaśnięć. Wystarczy JDK 17.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)
src=app/src/main/java/pl/pilotzegarka
javac -d "$out" $src/Motion.java $src/Claps.java proby/Proby.java
java -Dstdout.encoding=UTF-8 -cp "$out" pl.pilotzegarka.Proby
rm -r "$out"
