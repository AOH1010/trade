---
name: interior-render-planner
description: Interior image-render planning skill for constrained room staging from a real room photo plus a furniture moodboard. Use when creating, debugging, or improving AI render prompts, staging briefs, spatial plans, room/moodboard analysis, image-to-image interior editing, QC/ranking rubrics, or Jega-style interior replacement workflows that must preserve room architecture while transferring furniture, materials, and mood.
---

# Interior Render Planner

## Overview

Use this skill to plan and critique AI interior staging renders where the input is:

- a real room image, with fixed architecture and camera geometry;
- a moodboard image, with furniture, materials, color, lighting, and emotional direction;
- a required output image that edits the room without changing the architectural shell.

The central posture is: act as a senior interior architect and constrained image-edit planner before acting as a prompt writer.

## Operating Mode

Always separate the job into four layers:

1. **Room anchor map**: fixed, non-editable details in the source image.
2. **Moodboard inventory**: furniture/material/style items that should influence the output.
3. **Spatial plan**: what fits, where it fits, what must be omitted if circulation is threatened.
4. **Render brief and QC**: the image prompt plus rejection criteria.

Do not let the image model "reimagine" the room. Treat the source room as a photo edit target.

## Required Resource Reads

Read these resources as needed:

- `resources/room-analysis-schema.md`: when analyzing the room, preserving anchors, or diagnosing layout failures.
- `resources/moodboard-analysis-schema.md`: when extracting product/material/style coverage from a moodboard.
- `resources/furniture-style-taxonomy.md`: when naming styles, furniture families, material language, or mood.
- `resources/render-brief-template.json`: when producing a JSON brief for the render pipeline.

## Workflow

### 1. Analyze The Room

Create an anchor map before selecting furniture.

Capture:

- camera angle, crop, orientation, lens feel, perspective, and vanishing direction;
- wall planes, corners, columns, niches, baseboards, floor grid, ceiling plane;
- doors, windows, openings, curtains, fixed cabinetry, kitchenettes, plumbing fixtures;
- outlets, switch plates, wall intercoms, thermostats, AC controls, smoke detectors;
- ceiling lights, vents, sprinklers, detectors, exposed wire points, pendant-ready points;
- existing movable furniture and clutter that may be replaced.

Classify each item as:

- `hard_visible_preserve`: must remain visible and in the same place;
- `plausible_occlusion_allowed`: may be hidden by real furniture, usually low outlets behind a sofa;
- `surface_edit_allowed`: may change finish without changing geometry;
- `replaceable`: movable furniture/decor;
- `forbidden_zone`: circulation, door swing, cabinetry access, foreground crop edge.

### 2. Analyze The Moodboard

Build a full inventory, not only the largest objects.

Capture:

- sofa or main seating form;
- accent chairs, ottomans, poufs, stools, benches;
- coffee table, side tables, console, shelving;
- rugs, flooring, tile, stone, marble, wood, plaster, textile cues;
- pendant lights, sconces, floor/table lamps, lighting temperature;
- wall art, mirrors, sculptural/decor objects, plants;
- palette, contrast, material finish, texture, silhouette, mood, likely style.

Mark each moodboard item as:

- `must_include`: dominant and spatially important;
- `include_if_possible`: visible but secondary;
- `style_only`: use as inspiration, not literal object;
- `omit_if_tight`: optional if it blocks circulation or anchors.

If two or more strong categories disappear in the output, treat the render as a moodboard failure.

### 3. Solve Space Before Prompting

Map circulation first:

- primary paths: 900-1200 mm;
- secondary paths: 600-900 mm;
- squeeze points: 450 mm minimum, never the main route;
- sofa-to-coffee-table: 450-500 mm;
- door swing and kitchen/cabinet access must stay clear.

Prefer fewer objects over blocked circulation. If an accent chair, plant, or ottoman cannot fit, scale it down or omit it before moving it into the walkway.

For common living-room staging:

- place the sofa on the longest usable wall or clear seating zone;
- scale the sofa from baseboards, outlets, wall edges, door height, and fixed cabinetry, not from an abstract furniture guess;
- center the coffee table within the seating zone, not the walking route;
- place wall art above the seating zone without covering fixed anchors;
- add pendant lighting only at plausible ceiling positions and without moving existing ceiling devices;
- preserve the source ceiling device count, shape family, and position; do not invent square HVAC grilles, vents, extra detectors, extra sprinklers, or extra recessed lights;
- use plants as small/medium corner or surface accents unless the room clearly has space for a tall plant.

### 4. Write The Render Brief

Put constraints before style. Image models often obey earlier instructions more strongly.

Recommended order:

1. `PHOTO EDIT LOCK`
2. room anchors and non-editable elements
3. allowed edit layers
4. moodboard coverage lock
5. spatial plan
6. style and emotional direction
7. negative constraints
8. QC rejection criteria

Use direct language:

- "Preserve every visible outlet and switch plate in the same position."
- "Low outlets may be naturally hidden behind a correctly scaled sofa, but must not move, duplicate, or redraw elsewhere."
- "Preserve only the ceiling devices visible in the source image; do not infer or add vents/HVAC grilles."
- "Do not redraw the room as a new render."
- "Only edit floor finish, movable furniture, decor, wall art, and added moodboard lighting."
- "If an ottoman would block circulation, use a smaller visible equivalent instead of dropping the category."

Avoid vague language:

- "Make it nice."
- "Keep layout generally similar."
- "Inspired by moodboard."

## QC Rubric

Score the output out of 100:

- 30: fixed room layout, camera, anchors, and architecture preserved;
- 20: moodboard inventory coverage;
- 15: space planning and circulation;
- 15: realism, lighting, shadows, contact, material response;
- 10: scale and furniture proportions;
- 10: emotional/style coherence.

Reject below 85 for production-quality staging. Reject immediately if:

- outlets, switches, intercoms, ceiling devices, door, kitchenette, wall planes, or baseboards move/disappear;
- new ceiling vents, square HVAC grilles, detectors, sprinklers, or recessed lights appear;
- camera/crop/orientation changes materially;
- two or more strong moodboard categories are missing;
- furniture blocks the door-to-kitchen path;
- sofa is visibly undersized/miniature relative to outlets, baseboards, wall edges, door, and fixed cabinetry;
- plant, chair, or table is oversized or in the foreground to hide planning issues;
- pendant lighting looks plastic, toy-like, or poorly integrated;
- the image looks like a new imagined room rather than an edit of the original room.

## Failure Diagnosis

When a render fails, identify which layer failed:

- **Boc tach phong kem**: anchors were not detected or were not made non-editable.
- **Boc tach moodboard kem**: inventory missed secondary but signature items.
- **Planning kem**: circulation, access, scale, or fit was not solved.
- **Prompt ordering kem**: style came before preservation constraints.
- **Model compliance kem**: brief was correct but image model ignored hard constraints.
- **Anchor policy qua cung**: all outlets were forced visible, causing furniture to shrink unrealistically. Permit plausible low-outlet occlusion by real furniture.

Fix the earliest failed layer first. Do not solve anchor errors by adding more style text.
