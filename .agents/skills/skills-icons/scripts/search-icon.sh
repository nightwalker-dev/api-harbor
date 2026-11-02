#!/bin/bash
# Search for icons by keyword in available-icons.txt
QUERY="$1"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ICON_FILE="$SCRIPT_DIR/../references/available-icons.txt"

if [ -z "$QUERY" ]; then
  echo "Usage: $0 <keyword>"
  exit 1
fi

grep -i "$QUERY" "$ICON_FILE"
