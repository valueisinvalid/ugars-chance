#!/bin/zsh
cd -- "${0:A:h}" || exit 1
for py in /opt/anaconda3/bin/python3 /opt/homebrew/bin/python3 /usr/bin/python3; do
  if [[ -x "$py" ]]; then
    exec "$py" "Readmark/reader_server.py" --open
  fi
done
echo 'Ugar’s Chance requires Python 3.9 or newer.'
