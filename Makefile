# Electron Interference: install as a desktop app, stage for the web, or test.
#
#   make install     Linux: ~/.local (no root)   macOS: ~/Applications
#   make uninstall
#   make web DEST=…  copy the files a web server needs into DEST
#   make serve       preview at http://127.0.0.1:8000
#   make test        run the physics tests (Node 20 or later)

VERSION := $(shell sed -n 's/.*EI.VERSION = "\(.*\)".*/\1/p' js/app.js)
APP_FILES := index.html manifest.webmanifest sw.js css js fonts icons
OS := $(shell uname -s)

PREFIX ?= $(HOME)/.local
DATA := $(or $(XDG_DATA_HOME),$(PREFIX)/share)
MAC_APP ?= $(HOME)/Applications/Electron Interference.app

.PHONY: install uninstall install-Linux uninstall-Linux install-Darwin uninstall-Darwin web serve test

install: install-$(OS)
uninstall: uninstall-$(OS)

install-Linux:
	rm -rf "$(DATA)/electron-interference"
	mkdir -p "$(DATA)/electron-interference" "$(PREFIX)/bin" "$(DATA)/applications" "$(DATA)/icons/hicolor/scalable/apps"
	cp -R $(APP_FILES) "$(DATA)/electron-interference/"
	install -m 755 packaging/linux/electron-interference "$(PREFIX)/bin/electron-interference"
	install -m 644 packaging/linux/electron-interference.desktop "$(DATA)/applications/"
	install -m 644 icons/icon.svg "$(DATA)/icons/hicolor/scalable/apps/electron-interference.svg"
	-update-desktop-database "$(DATA)/applications" 2>/dev/null
	touch "$(DATA)/icons/hicolor"
	@echo "Installed $(VERSION). Open it from your application menu, or run: electron-interference"

uninstall-Linux:
	rm -rf "$(DATA)/electron-interference"
	rm -f "$(PREFIX)/bin/electron-interference" "$(DATA)/applications/electron-interference.desktop" \
	      "$(DATA)/icons/hicolor/scalable/apps/electron-interference.svg"
	-update-desktop-database "$(DATA)/applications" 2>/dev/null

install-Darwin:
	rm -rf "$(MAC_APP)"
	mkdir -p "$(MAC_APP)/Contents/MacOS" "$(MAC_APP)/Contents/Resources/app"
	sed 's/@VERSION@/$(VERSION)/' packaging/macos/Info.plist > "$(MAC_APP)/Contents/Info.plist"
	install -m 755 packaging/macos/launcher "$(MAC_APP)/Contents/MacOS/launcher"
	cp packaging/macos/icon.icns "$(MAC_APP)/Contents/Resources/icon.icns"
	cp -R $(APP_FILES) "$(MAC_APP)/Contents/Resources/app/"
	@echo "Installed $(VERSION) to $(MAC_APP)"

uninstall-Darwin:
	rm -rf "$(MAC_APP)"

web:
	@test -n "$(DEST)" || { echo "usage: make web DEST=path/to/site/interference"; exit 1; }
	mkdir -p "$(DEST)"
	cp -R $(APP_FILES) "$(DEST)/"
	@echo "Copied $(VERSION) to $(DEST)"

serve:
	python3 -m http.server 8000 --bind 127.0.0.1

test:
	node --test test/*.test.mjs
