"""Storage for room layouts."""

from __future__ import annotations

import copy
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store

from .const import SIGNAL_ROOMS_UPDATED, STORAGE_KEY, STORAGE_VERSION

# Global app settings: one weather entity for every room, the building's north, 3D quality.
DEFAULT_SETTINGS: dict[str, Any] = {"weather": "", "north": 12.6, "quality": "medium", "mode": "3d"}


class RoomStore:
    """Keeps the room layouts in Home Assistant's own storage."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.rooms: dict[str, dict[str, Any]] = {}
        self.order: list[str] = []
        self.settings: dict[str, Any] = dict(DEFAULT_SETTINGS)

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self.rooms = data.get("rooms", {}) or {}
        order = [r for r in data.get("order", []) if r in self.rooms]
        order += [r for r in self.rooms if r not in order]
        self.order = order
        self.settings = {**DEFAULT_SETTINGS, **(data.get("settings", {}) or {})}

    @callback
    def payload(self) -> dict[str, Any]:
        return {"rooms": copy.deepcopy(self.rooms), "order": list(self.order), "settings": copy.deepcopy(self.settings)}

    async def _async_save(self) -> None:
        await self._store.async_save({"rooms": self.rooms, "order": self.order, "settings": self.settings})
        async_dispatcher_send(self.hass, SIGNAL_ROOMS_UPDATED)

    async def async_save_room(self, room_id: str, room: dict[str, Any]) -> None:
        self.rooms[room_id] = room
        if room_id not in self.order:
            self.order.append(room_id)
        await self._async_save()

    async def async_delete_room(self, room_id: str) -> None:
        self.rooms.pop(room_id, None)
        if room_id in self.order:
            self.order.remove(room_id)
        await self._async_save()

    async def async_set_order(self, order: list[str]) -> None:
        new = [r for r in order if r in self.rooms]
        new += [r for r in self.rooms if r not in new]
        self.order = new
        await self._async_save()

    async def async_set_settings(self, settings: dict[str, Any]) -> None:
        self.settings = {**DEFAULT_SETTINGS, **settings}
        await self._async_save()
