"""Tests for the Rooms integration."""

from homeassistant import config_entries
from homeassistant.components import frontend
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.ha_rooms.const import DOMAIN, PANEL_URL_PATH

ROOM = {"name": "Living Room", "size": [5.31, 4.76], "height": 2.7, "view": "sw", "items": [{"type": "floor_lamp", "at": [1, 1], "entity": "light.lamp"}], "extra": ["light.x"]}


async def _setup(hass: HomeAssistant):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="Rooms")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_config_flow(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert PANEL_URL_PATH in hass.data[frontend.DATA_PANELS]


async def test_ws_save_list_subscribe_delete(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await _setup(hass)
    assert PANEL_URL_PATH in hass.data[frontend.DATA_PANELS]
    panel = hass.data[frontend.DATA_PANELS][PANEL_URL_PATH]
    assert panel.require_admin
    client = await hass_ws_client(hass)

    await client.send_json({"id": 1, "type": "ha_rooms/subscribe"})
    msg = await client.receive_json()
    assert msg["success"]
    msg = await client.receive_json()
    assert msg["event"] == {"rooms": {}, "order": []}

    await client.send_json({"id": 2, "type": "ha_rooms/save", "room_id": "living_room", "room": ROOM})
    got = [await client.receive_json(), await client.receive_json()]
    res = next(m for m in got if m["id"] == 2)
    ev = next(m for m in got if m["id"] == 1)
    assert res["success"]
    assert ev["event"]["rooms"]["living_room"]["name"] == "Living Room"

    await client.send_json({"id": 3, "type": "ha_rooms/list"})
    msg = await client.receive_json()
    assert msg["result"]["order"] == ["living_room"]

    await client.send_json({"id": 4, "type": "ha_rooms/save", "room_id": "Bad Id", "room": ROOM})
    msg = await client.receive_json()
    assert not msg["success"]

    await client.send_json({"id": 5, "type": "ha_rooms/save", "room_id": "x", "room": {"name": "X", "size": [1]}})
    msg = await client.receive_json()
    assert not msg["success"] and msg["error"]["code"] == "invalid_format"

    await client.send_json({"id": 6, "type": "ha_rooms/delete", "room_id": "living_room"})
    got = [await client.receive_json(), await client.receive_json()]
    assert next(m for m in got if m["id"] == 6)["success"]

    # Reload keeps working and the panel is re-registered
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH in hass.data[frontend.DATA_PANELS]


async def test_persists(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "ha_rooms/save", "room_id": "kitchen", "room": ROOM})
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    from homeassistant.helpers.storage import Store
    from homeassistant.util import dt as dt_util  # noqa: F401
    # Force the delayed write
    from custom_components.ha_rooms.const import STORAGE_KEY
    await hass.async_block_till_done()
    assert STORAGE_KEY in hass_storage
    assert "kitchen" in hass_storage[STORAGE_KEY]["data"]["rooms"]


async def test_non_admin_cannot_save(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json({"id": 1, "type": "ha_rooms/save", "room_id": "a", "room": ROOM})
    msg = await client.receive_json()
    assert not msg["success"] and msg["error"]["code"] == "unauthorized"
    await client.send_json({"id": 2, "type": "ha_rooms/list"})
    assert (await client.receive_json())["success"]


async def test_static_files(hass: HomeAssistant, hass_client) -> None:
    await _setup(hass)
    client = await hass_client()
    resp = await client.get("/ha_rooms_static/ha-rooms-card.js")
    assert resp.status == 200
    resp = await client.get("/ha_rooms_static/ha-rooms-panel.js")
    assert resp.status == 200
