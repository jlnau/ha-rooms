"""Rooms: floor-plan room cutaways with tappable lights."""

from __future__ import annotations

import hashlib
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from . import websocket
from .const import (
    CARD_FILE,
    DATA_CARD_URL,
    DATA_STATIC,
    DATA_STORE,
    DATA_WS,
    PANEL_ELEMENT,
    PANEL_FILE,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    URL_BASE,
)
from .store import RoomStore

FRONTEND_DIR = Path(__file__).parent / "frontend"


def _files_hash() -> str:
    h = hashlib.sha256()
    for name in (CARD_FILE, PANEL_FILE, "ha-rooms-3d.js"):
        p = FRONTEND_DIR / name
        if p.exists():
            h.update(p.read_bytes())
    return h.hexdigest()[:10]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Rooms from its config entry."""
    store = RoomStore(hass)
    await store.async_load()
    hass.data[DATA_STORE] = store

    if not hass.data.get(DATA_STATIC):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(URL_BASE, str(FRONTEND_DIR), cache_headers=False)]
        )
        hass.data[DATA_STATIC] = True

    if not hass.data.get(DATA_WS):
        websocket.async_register(hass)
        hass.data[DATA_WS] = True

    version = await hass.async_add_executor_job(_files_hash)
    card_url = f"{URL_BASE}/{CARD_FILE}?v={version}"
    frontend.add_extra_js_url(hass, card_url)
    hass.data[DATA_CARD_URL] = card_url

    if PANEL_URL_PATH in hass.data.get(frontend.DATA_PANELS, {}):
        frontend.async_remove_panel(hass, PANEL_URL_PATH)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        module_url=f"{URL_BASE}/{PANEL_FILE}?v={version}",
        require_admin=True,
        config={"card_url": card_url},
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload Rooms."""
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    card_url = hass.data.pop(DATA_CARD_URL, None)
    if card_url:
        frontend.remove_extra_js_url(hass, card_url)
    hass.data.pop(DATA_STORE, None)
    return True
