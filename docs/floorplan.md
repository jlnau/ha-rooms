# Building floor plan notes

Taken from the home's architectural floor plan (drawing W8710, Rev H). The drawing itself is **not** stored in this public repository because its title block carries the street address and the owners' names.

- **North:** the north arrow on the plan tilts about 12.6 degrees anticlockwise of the page's "up". So the top (the `n` side, y = 0) of every room in this app points about **12.6 degrees east of true north**. This is the `north` setting (default 12.6).
- The sun is read from Home Assistant's `sun.sun` entity (azimuth and elevation), then turned by the north setting into the room's own directions.
- Room names on the architect's plan differ from the names used in Home Assistant:

| Home Assistant / this app | Architect's plan |
| --- | --- |
| Living Room (Living and Dining) | Family (and Dining) |
| Family Room | Living |
| Bed 2 | Twin Bedroom |
| Bed 3 | Jaiken Bedroom |
| Bed 4 | Spare Bedroom |
| Guest | Beth's Office |

## Restore point for the 2D app

Before the 3D rewrite the app was at version 0.1.41, commit `c6aa51c`. The tag `v0.1.41-svg-backup` could not be pushed (tag refs are refused), so that commit in `main`'s history is the backup. The 2D drawing is still in the app: Settings, "Rooms are drawn in", 2D.
