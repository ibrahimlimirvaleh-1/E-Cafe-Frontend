# Interactive floor plan (#25, B)

The reservation table page is still usable without a floor plan. It reads only
plan metadata at entry, and requests the versioned raster when the guest opens
the plan. Marker numbers and coordinates come from the floor-plan contract;
selectability comes from the existing reservation availability for the date, time,
and party size. Selecting a marker only reveals its details. The separate choose
action checks the plan version and availability again and enters the existing
reservation review. It never performs a reservation write.

The selected table card may offer a separate 360-degree action. It uses the
existing public panorama target for the same restaurant and table, independent
of booking availability. The viewer and media load only on request. Closing the
viewer returns focus to its opener without resetting the selected point, zoom
or position in the plan. A table without permitted panorama metadata has no
panorama action or preview. A missing or failed plan never blocks the table list.

The manager entry is on the existing tables page and uses the active restaurant
profile. It displays the stored plan even when disabled, but only exposes writes
when the server returns `canManage`. The staff image goes through the authorized
blob reader. The marker editor accepts a click on the image or keyboard-entered
coordinates. Saving sends the whole marker set for that image version. Replacing
and deleting are separate confirmed operations.

The platform administrator's switch is on the restaurant detail page. A switch
change does not clear the plan or its markers. The server's receipt and current
context are read separately. An unconfirmed mutation keeps its UUID scoped to the
current account, session, profile role, and restaurant in the tab. Receipt
lookup remains available to the scoped manager while the plan is off; the server
still authorizes the read separately from regular manager writes. An applied
receipt does not unlock the controls until a fresh current-context read succeeds.
A failed context read retains the UUID and the observed receipt version, so a
later contradictory negative receipt cannot permit a retry.

After an exact request-not-found response and a fresh unchanged version, the
original JSON operation can be explicitly retried with the same UUID and body,
even after a reload. Files are never stored for recovery. If the original file
is gone, an explicit acknowledgement closes the local request only after both
checks succeed again. Authorization failures, a generic 404, a failed current
read, a changed version, or a newer stored request cannot clear the pointer.
An explicit replay of manager markers can be definitively rejected if a table
has become inactive. Only `400 FloorPlanInvalid` from the marker replay records
that rejection. It keeps the original UUID and body across reloads, and permits
an explicit close only after another exact negative receipt and unchanged
current-context read. A positive receipt takes precedence over the rejection.

## Verification

- Type checking, Vite production build, and the three translation catalogs.
- `node scripts/floor-plan-browser-smoke.mjs` builds a synthetic fixture for
  isolated zoom, keyboard, loading, failure, and responsive component checks.
- `node scripts/floor-plan-integration-smoke.mjs` uses the built application
  and isolated HTTP fixtures reproducing the backend's B contract. It covers
  the normal booking, manager and platform admin entry points without live writes.
- The existing reservation creation and panorama checks remain separate.

Set `PLAYWRIGHT_MODULE`, `CHROME_PATH`, and optionally
`FLOOR_PLAN_OUTPUT` when running from the desktop's bundled Node runtime.
This is not a live deployment or a combined real-backend browser test.
