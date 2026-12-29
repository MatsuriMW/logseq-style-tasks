#!/bin/bash

# Script to copy built plugin files to Obsidian plugin directory

# Get the absolute path of the workspace
WORKSPACE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_ID="$(node -p "require('$WORKSPACE_DIR/manifest.json').id")"
PLUGIN_NAME="$(node -p "require('$WORKSPACE_DIR/manifest.json').name")"
PLUGIN_DIR="$WORKSPACE_DIR/.obsidian/plugins/$PLUGIN_ID"

# Create plugin directory if it doesn't exist
mkdir -p "$PLUGIN_DIR"

# Copy necessary files
echo "Copying plugin files to Obsidian plugin directory..."
cp "$WORKSPACE_DIR/main.js" "$PLUGIN_DIR/"
# cp "$WORKSPACE_DIR/main.js.map" "$PLUGIN_DIR/"
cp "$WORKSPACE_DIR/styles.css" "$PLUGIN_DIR/"
cp "$WORKSPACE_DIR/manifest.json" "$PLUGIN_DIR/"

echo "✅ Plugin files copied to: $PLUGIN_DIR"
echo "🔄 Reload the $PLUGIN_NAME plugin in Obsidian to apply changes"
