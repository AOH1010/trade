# Room Analysis Schema

Use this schema to analyze the source room image before any render prompt.

## Required Output

```json
{
  "roomType": "living room | bedroom | studio | dining | other",
  "camera": {
    "orientation": "landscape | portrait | square",
    "crop": "describe what is visible at each edge",
    "angle": "wide | normal | telephoto | unknown",
    "viewDirection": "describe camera position and direction",
    "mustPreserve": ["camera angle", "crop", "perspective"]
  },
  "architecture": {
    "walls": ["wall planes, corners, columns, niches"],
    "floor": ["existing finish, grid, seams, level changes"],
    "ceiling": ["plane, lights, vents, detectors, sprinklers, exposed points"],
    "openings": ["doors, windows, balconies, curtains"],
    "fixedBuiltIns": ["kitchenette, cabinets, plumbing, counters"],
    "baseboardsAndTrim": ["baseboards, skirting, door frames"]
  },
  "fixedAnchors": [
    {
      "id": "anchor-1",
      "type": "outlet | switch | intercom | thermostat | vent | detector | light | sprinkler | door | fixed cabinet | baseboard | wall corner",
      "approxLocation": "left wall lower third, near sofa zone",
      "preserveRule": "do not move/remove/duplicate/blur/redraw",
      "occlusionPolicy": "hard_visible_preserve | plausible_low_furniture_occlusion | hidden_behind_furniture_allowed"
    }
  ],
  "editableLayers": {
    "replaceable": ["movable furniture, decor, loose lamps"],
    "surfaceEditAllowed": ["floor finish, wall paint/texture, wall art area"],
    "hardPreserve": ["architecture, anchors, camera, fixed built-ins"]
  },
  "spatialDiagnosis": {
    "mainUsableZone": "where main furniture can sit",
    "circulationPaths": ["primary path, secondary path"],
    "forbiddenZones": ["door swing, kitchen access, walkway, foreground crop edge"],
    "riskNotes": ["anchor conflict, narrow path, crop risk"]
  }
}
```

## Anchor Rules

Treat these as non-editable unless the user explicitly asks otherwise:

- outlets, switches, intercoms, thermostats, AC controls;
- door, window, curtain track, fixed cabinet, kitchenette, plumbing fixtures;
- ceiling lights, vents, sprinklers, detectors, smoke alarms, exposed wire points;
- wall corners, columns, niches, baseboards, floor/wall boundary lines.

Use anchor-specific occlusion:

- `hard_visible_preserve`: high switches, intercoms, thermostats, door hardware, visible ceiling devices, wall corners, and fixed cabinets stay visible.
- `plausible_low_furniture_occlusion`: low wall outlets may be hidden by a correctly scaled sofa, console, bed, or cabinet.
- `hidden_behind_furniture_allowed`: anchors behind planned furniture can disappear only because real furniture covers them, never because the wall was redrawn.

Do not shrink furniture just to keep every low outlet visible. Do not allow wall art, sconces, plants, or shadows to hide anchors.

For ceilings, preserve only devices clearly visible in the source image. Do not infer extra vents. Record count, shape family, and approximate position. Reject square HVAC grilles or extra recessed lights if they were not in the source.

## Circulation Heuristics

- Primary walking route: 900-1200 mm.
- Secondary route: 600-900 mm.
- Temporary squeeze: 450 mm minimum, not for a main path.
- Sofa to coffee table: 450-500 mm.
- Dining chair push-back: about 900 mm.
- Keep door swing and cabinet access clear.

## Common Room Failures

- Render changes the camera and hides layout mistakes.
- Ceiling gets extra vents or moved detectors.
- Ceiling gets new square HVAC grilles that were not visible in the source.
- Outlets disappear under wall art.
- Sofa becomes miniature because prompt over-protected low outlets.
- Kitchenette/door position drifts.
- Furniture fills the foreground and breaks the source photo scale.
- Moodboard surface changes become architectural redesign.
