#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Aaron-System lokale hygiene-scan"
echo ""
echo "Dit doet alleen:"
echo "- mappen en documenten scannen"
echo "- vindbare bestandsnamen voorstellen"
echo "- ICM/Biblioteca/Obsidian structuur controleren"
echo "- rapport en voorstellen opslaan"
echo ""
echo "Dit doet NIET:"
echo "- hernoemen"
echo "- verplaatsen"
echo "- verwijderen"
echo ""
node local-hygiene.js
echo ""
echo "Rapport:"
echo "~/Aaron-System/01-DATA/data/local-hygiene-report.md"
echo ""
read -r -p "Press Enter to close..." _
