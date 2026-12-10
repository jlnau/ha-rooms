"""Constants for the Rooms integration."""

DOMAIN = "ha_rooms"
STORAGE_KEY = f"{DOMAIN}.rooms"
STORAGE_VERSION = 1

URL_BASE = "/ha_rooms_static"
PANEL_URL_PATH = "rooms"
PANEL_TITLE = "Rooms"
PANEL_ICON = "mdi:floor-plan"
PANEL_ELEMENT = "ha-rooms-panel"

CARD_FILE = "ha-rooms-card.js"
PANEL_FILE = "ha-rooms-panel.js"

SIGNAL_ROOMS_UPDATED = f"{DOMAIN}_rooms_updated"

DATA_STORE = f"{DOMAIN}_store"
DATA_STATIC = f"{DOMAIN}_static_registered"
DATA_WS = f"{DOMAIN}_ws_registered"
DATA_CARD_URL = f"{DOMAIN}_card_url"

MAX_ROOM_JSON = 200_000
