"""Websocket API for the Rooms integration."""

from __future__ import annotations

import json
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from .const import DATA_STORE, MAX_ROOM_JSON, SIGNAL_ROOMS_UPDATED

ROOM_ID = vol.All(str, vol.Match(r"^[a-z0-9_]{1,64}$"))

ROOM_SCHEMA = vol.Schema(
    {
        vol.Required("name"): vol.All(str, vol.Length(min=1, max=100)),
        vol.Required("size"): vol.All(
            [vol.All(vol.Coerce(float), vol.Range(min=0.5, max=50))], vol.Length(min=2, max=2)
        ),
        vol.Optional("height"): vol.All(vol.Coerce(float), vol.Range(min=1.5, max=10)),
        vol.Optional("view"): vol.In(["nw", "ne", "se", "sw"]),
        vol.Optional("items"): list,
        vol.Optional("openings"): list,
        vol.Optional("sides"): dict,
        vol.Optional("extra"): [str],
    },
    extra=vol.ALLOW_EXTRA,
)


def _store(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int):
    store = hass.data.get(DATA_STORE)
    if store is None:
        connection.send_error(msg_id, "not_loaded", "The Rooms integration is not loaded")
    return store


@callback
def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_list)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_save)
    websocket_api.async_register_command(hass, ws_delete)
    websocket_api.async_register_command(hass, ws_order)
    websocket_api.async_register_command(hass, ws_settings)


@websocket_api.websocket_command({vol.Required("type"): "ha_rooms/list"})
@callback
def ws_list(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    store = _store(hass, connection, msg["id"])
    if store is None:
        return
    connection.send_result(msg["id"], store.payload())


@websocket_api.websocket_command({vol.Required("type"): "ha_rooms/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    store = _store(hass, connection, msg["id"])
    if store is None:
        return

    @callback
    def forward() -> None:
        current = hass.data.get(DATA_STORE)
        if current is not None:
            connection.send_message(websocket_api.event_message(msg["id"], current.payload()))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, SIGNAL_ROOMS_UPDATED, forward)
    connection.send_result(msg["id"])
    forward()


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "ha_rooms/save",
        vol.Required("room_id"): ROOM_ID,
        vol.Required("room"): dict,
    }
)
@websocket_api.async_response
async def ws_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    store = _store(hass, connection, msg["id"])
    if store is None:
        return
    try:
        room = ROOM_SCHEMA(msg["room"])
        size = len(json.dumps(room))
    except (vol.Invalid, TypeError, ValueError) as err:
        connection.send_error(msg["id"], "invalid_format", f"Room is not valid: {err}")
        return
    if size > MAX_ROOM_JSON:
        connection.send_error(msg["id"], "too_large", "Room is too large")
        return
    await store.async_save_room(msg["room_id"], room)
    connection.send_result(msg["id"], {"room_id": msg["room_id"]})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "ha_rooms/delete", vol.Required("room_id"): ROOM_ID})
@websocket_api.async_response
async def ws_delete(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    store = _store(hass, connection, msg["id"])
    if store is None:
        return
    await store.async_delete_room(msg["room_id"])
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "ha_rooms/order", vol.Required("order"): [ROOM_ID]})
@websocket_api.async_response
async def ws_order(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    store = _store(hass, connection, msg["id"])
    if store is None:
        return
    await store.async_set_order(msg["order"])
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "ha_rooms/settings",
        vol.Required("settings"): vol.Schema(
            {
                vol.Optional("weather"): vol.All(str, vol.Length(max=100)),
                vol.Optional("north"): vol.All(vol.Coerce(float), vol.Range(min=-360, max=360)),
                vol.Optional("quality"): vol.In(["low", "medium", "high"]),
                vol.Optional("mode"): vol.In(["2d", "3d"]),
            }
        ),
    }
)
@websocket_api.async_response
async def ws_settings(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    store = _store(hass, connection, msg["id"])
    if store is None:
        return
    await store.async_set_settings({**store.settings, **msg["settings"]})
    connection.send_result(msg["id"], store.settings)
