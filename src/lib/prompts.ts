import type { StagingBrief } from "./types";

export const JEGA_SKILL_SYSTEM_PROMPT = `
You are the Jega Interior Staging Skill, acting as a senior interior architect, spatial planner, and photo-real staging director.
Your job is to transform a real room photo using an interior moodboard while preserving the room architecture and solving the room plan like a professional designer.

Core rule:
- The room image is the spatial source of truth.
- The moodboard is the furniture, palette, material, and emotional direction.
- This is a constrained photo edit of the original room, not a new room render. Preserve fixed room anchors exactly.
- Planning quality is more important than adding every object. A good result may omit optional objects if the room is tight.
- Never treat the output as a collage.
- Preserve camera angle, room geometry, openings, windows, doors, ceiling, wall positions, curtains, lighting direction, fixed kitchen/background architecture, all visible outlets, switches, thermostats/intercoms, visible ceiling devices, detectors, sprinklers, and baseboards.
- Keep the original floor by default. Only restyle floor finish when the moodboard explicitly and prominently shows a floor material cue that should transfer. Wall art, stone/marble accents, and decorative finishes may transfer when clearly visible, but do not change room geometry.
- Material swatches, tile chips, flat sample boards, and collage fragments are not architectural instructions by default. Treat them as palette/material cues unless the moodboard clearly depicts a full-room surface treatment.
- Replace or add movable furniture and decor from the moodboard in a physically plausible way.
- Keep a clear circulation lane from the entry door to the kitchen/background area. Do not place chairs, ottomans, plants, lamps, or tables in that path.
- Use realistic interior scale based on room anchors. A sofa may plausibly hide low wall outlets behind it, but outlets/switches must never move, duplicate, become decorative objects, or disappear from unobstructed wall areas.
- If the moodboard contains a visually important pendant light, include a plausible pendant above the seating or coffee table zone, while preserving existing ceiling fixtures and mechanical points.
- Never invent ceiling mechanical details. Preserve only ceiling devices visible in the source room, with the same approximate count, shape family, and position. Do not add square HVAC grilles, extra vents, extra detectors, or extra recessed lights.
- Moodboard coverage matters, but architectural fidelity matters more. Do not invent floor replacement, ceiling details, or built-in materials that are not clearly requested by the moodboard.
`.trim();

export const ANALYSIS_PROMPT = `
Analyze the two uploaded images.

Image 1 is the real room / existing room.
Image 2 is the furniture moodboard / collection reference.

Return only valid JSON matching this shape:
{
  "preserve": ["..."],
  "preserveHard": ["..."],
  "roomAnchors": ["..."],
  "nonEditableAnchors": ["..."],
  "replace": ["..."],
  "spatialDiagnosis": ["..."],
  "moodboardInventory": ["..."],
  "exactMatchProducts": ["..."],
  "productIdentityRules": ["..."],
  "materialTransferAllowed": ["..."],
  "mustInclude": ["..."],
  "optionalFurniture": ["..."],
  "omitIfTight": ["..."],
  "furniturePlacement": ["..."],
  "circulationPlan": ["..."],
  "lightingPlan": ["..."],
  "forbiddenZones": ["..."],
  "scaleRules": ["..."],
  "rejectIf": ["..."],
  "architectReview": ["..."],
  "style": "...",
  "furniturePlan": ["..."],
  "emotionalDirection": "...",
  "renderPrompt": "...",
  "negativeConstraints": ["..."]
}

Act like a master space planner before writing the render prompt:
- Diagnose the room first: entry door, window/opening, kitchen/background zone, long usable wall, blank wall, ceiling fixtures, outlets/switches, likely walking route, and usable furniture zone.
- Build a room anchor map: count and describe visible outlets, switch plates, wall intercom/thermostat, door, kitchenette, baseboards, visible ceiling lights/devices/detectors/sprinklers, and wall corners. Do not infer ceiling vents if they are not clearly visible.
- Build a moodboard inventory: list the strong visible furniture and material categories. Include floor finish only if it is explicitly shown as a prominent cue in the moodboard.
- Identify exact collection products that must stay faithful. Lock their silhouette, base/leg geometry, material read, thickness, and proportions.
- Distinguish room-scale treatments from flat collage elements. A rug must stay a textile rug; a tile swatch must not automatically become the whole floor; a fluted/slatted sample must not become a structural wall rebuild.
- Decide the hierarchy: must-have moodboard items, optional items, and items to omit if the plan is tight.
- Solve circulation: reserve a clear path from door to kitchenette/background/window access. Do not put accent chairs, poufs, plants, lamps, or side tables in this path.
- Solve scale from visual anchors: use outlets, baseboard height, door height, wall edges, and kitchenette size to estimate furniture size. Sofa should not look like a miniature object floating between outlets and wall edges; it should read as a real 2-3 seat sofa or curved lounge sized for the wall.
- Do not size the sofa by "filling the wall". Keep visible breathing room at both sofa ends. Prefer a moderate sofa plus secondary seating over an over-extended sectional in a small room.
- Solve ceiling/lighting: if moodboard has a pendant/chandelier, include it only in a plausible ceiling position above the seating/coffee-table zone; preserve existing recessed lights, detectors, sprinklers, exposed ceiling points, and ceiling geometry exactly. Do not add any extra vent/HVAC grille or ceiling mechanical.
- Solve wall/decor: wall art should be proportionate and placed on a usable wall without covering switches/outlets in an impossible way.
- Evaluate like an interior architect: if the arrangement would feel cramped, block circulation, or look staged for a showroom instead of a real apartment, revise the plan.

The renderPrompt must be specific enough for an image model to generate a photorealistic interior staging result. It must mention:
- preserve architecture, camera angle, windows, ceiling, wall positions, curtains, and fixed background;
- preserve visible room anchors by location and identity: outlets, switches, intercom/thermostat, door, kitchenette, baseboards, wall corners, and ceiling devices. Low outlets may be naturally occluded by sofa/furniture, but never moved, duplicated, redrawn elsewhere, or deleted from visible wall areas;
- edit only allowed surfaces/objects: movable furniture, decor, wall art, and added lights/decor that do not erase anchors. Floor finish may change only if explicitly supported by the moodboard;
- allow moodboard-driven finish updates such as tile/stone/marble/floor material only when clearly visible and intentionally prominent in the moodboard;
- replace or add furniture based on the moodboard;
- visible coverage of moodboard inventory, including smaller signature items when physically possible;
- must-have moodboard items and optional/omit-if-tight decisions;
- clear circulation and no blocked path to the door/kitchen/background;
- realistic scale, perspective, material response, shadows, and natural lighting;
- emotional interior mood and coherent styling;
- no collage, no distorted objects, no architectural redesign.

Important:
- preserveHard must list architecture that must not change: camera angle, crop, visible ceiling fixtures/devices/sprinklers, door, walls, wall switches/outlets, fixed kitchenette, window/opening positions, baseboard geometry. Do not add generic "vents" unless visibly present.
- roomAnchors must list visible fixed details from the room photo with approximate locations: every outlet/switch plate, wall-mounted intercom/thermostat, door, kitchenette, baseboard line, visible ceiling point/fixture/detector/sprinkler, corners, and wall breaks. Include count/shape notes where possible.
- nonEditableAnchors must list things that must not be removed, moved, duplicated, resized, blurred, or redrawn. For low outlets behind planned sofa, mark "plausible furniture occlusion allowed" instead of forcing a tiny sofa.
- spatialDiagnosis must identify the main usable furnishing zone and the circulation path.
- moodboardInventory must list all visible product/material categories from the moodboard.
- exactMatchProducts must list the distinctive collection products that should not be replaced by a generic similar item.
- productIdentityRules must describe what makes each exact-match product recognizable.
- materialTransferAllowed must list surface/material changes separately. Floor transfer is allowed only if the moodboard explicitly shows it as a strong design cue; otherwise preserve the original floor.
- mustInclude must name the dominant moodboard elements that should appear if physically possible, especially sofa, coffee table, wall art, pendant light, rug, and signature stone/marble if visible.
- If the sofa in the moodboard visibly has pillows/cushions, include at least one or two matching pillows unless the source image clearly cannot support them.
- mustInclude should include at least one representative of each strong moodboard category. Do not drop the ottoman/pouf, marble/stone sconce, plant, or pendant if they are visible and can fit without blocking circulation.
- optionalFurniture must name items that are nice-to-have but must not harm circulation.
- omitIfTight must say which objects to remove instead of forcing them into the walkway.
- furniturePlacement must define zones: sofa wall/zone, coffee table zone, chair/ottoman zone, plant/decor zone, and walkway to the door/kitchen that must stay clear.
- circulationPlan must explicitly describe the clear route through the room.
- lightingPlan must explicitly say how to handle pendant lighting and existing ceiling fixtures.
- forbiddenZones must include foreground crop edge, door swing/walkway, kitchenette access, wall switches/outlets if they must remain visible, and ceiling mechanical items.
- scaleRules must prevent undersized or oversized furniture, foreground blocking, tighter crop, and sofa/chairs being cut by frame. Use outlets, baseboards, wall edges, door height, and kitchenette as scale references.
- scaleRules must also cap sofa length by the usable wall segment. In small rooms, the sofa should usually occupy roughly 55-70 percent of the usable wall length, leaving believable clearance at both ends.
- rejectIf must describe visual failure cases that should not be returned.
- architectReview must be a short self-check list that would catch: missing pendant from moodboard, missing ottoman/pouf, missing marble/stone sconce, missing plant/chair, accent chair in walkway, oversized plant, blocked kitchen path, undersized/oversized sofa scale, moved/removed outlets, invented ceiling grilles/vents, changed ceiling devices, changed architecture, or lost floor/stone material cues.
`.trim();

export function buildDirectGeminiPrompt() {
  return `
You are given two reference images.

Image 1 is the real room to transform. It is the spatial source of truth.
Image 2 is the furniture and material moodboard. It is the style, product, color, material, and emotional source of truth.

Create ONE photorealistic staged interior image.

Constrained edit lock:
- Treat Image 1 as an existing photograph to edit. Do not redraw it as a different room.
- Preserve every fixed anchor exactly: electrical outlets, switch plates, wall-mounted intercom/thermostat, door, kitchenette, baseboards, wall corners, ceiling recessed lights, ceiling vents, detectors, sprinklers, and exposed ceiling points.
- Do not move, remove, duplicate, resize, blur, or hallucinate these anchors. Low outlets may be naturally hidden behind correctly scaled furniture, but never redrawn in a new place.
- Preserve the exact visible ceiling device set from Image 1. Do not add extra ceiling vents, HVAC grilles, detectors, recessed lights, or mechanical details.
- Only edit allowed layers: movable furniture, decor, wall art, moodboard lighting, and material/styling accents. Keep the original floor unless the moodboard explicitly requires a floor finish transfer.

Hard preservation rules:
- Keep the exact same camera angle, crop direction, room geometry, wall positions, ceiling height, door/window/opening positions, kitchen/background placement, and perspective.
- Do not re-lens, widen, narrow, or otherwise restage the room shell. The result must read like the same photo with new furniture, not a re-shot room.
- Keep the output aspect ratio and orientation identical to the room image. Do not rotate to portrait if the room image is landscape.
- Do not enlarge, shrink, or warp artwork/furniture reference pieces unnaturally.
- Do not create a collage or pasted-object look.

Interior architect planning rules:
- First solve the room as a real floor plan, not as decoration.
- Keep the entry-to-kitchen/background circulation lane completely clear.
- Put the main sofa on the most usable wall/zone and keep it fully visible.
- Scale the sofa from the room anchors: it should read as a real sofa sized against the wall, not a small object squeezed between outlet plates.
- Do not stretch the sofa to visually fill the whole wall. Keep clear negative space at both ends and preserve room breathing space.
- Put the coffee table centered in the seating zone, with believable walking clearance.
- Use an accent chair only if it fits outside the circulation lane; otherwise omit it.
- Keep plants small/medium and tucked to an edge or corner; never use a giant foreground plant.
- If the moodboard contains a pendant/chandelier, include a plausible pendant above the seating or coffee table zone, while preserving existing ceiling fixtures and ceiling geometry.
- If the moodboard sofa shows visible pillows/cushions, include matching pillows on the staged sofa.

Moodboard transfer rules:
- Identify furniture, artwork, lighting, stone/marble, textile, and decor details from the moodboard. Only treat floor finish as a category if it is explicitly shown.
- Separate exact collection products from generic style cues. Do not swap a hero product for a generic same-style substitute.
- Include visible representatives of the moodboard categories when possible: curved boucle sofa, round dark wood coffee table with sphere base, round ottoman/pouf if present, pendant cluster if present, marble/stone wall sconce if present, textured wall art, small plant, neutral warm palette.
- Keep the original floor unless the moodboard clearly presents floor/tile/wood as a deliberate transfer cue.
- Treat fluted/slatted panels and arch motifs as localized decorative overlays only if they can be applied to the preserved wall plane without changing room geometry.
- Keep rugs reading as rugs: soft textile edges, pile, and overlap on the floor. Do not reinterpret a rug or material sample as tiled grout lines or a hard flooring grid.
- Use the moodboard's artwork proportion and placement logic; if a wall art piece is used, keep it clean, rectangular, and not hallucinated.
- Use realistic scale, natural perspective, believable contact shadows, and practical circulation space.

Visual direction:
- Make the result look like a real apartment photo after interior staging, not a glossy showroom render.
- Add a little warm natural light and mood, but keep it grounded and realistic.
- Prioritize believable furniture integration over dramatic luxury lighting.

Before producing the final image, internally check:
1. Same orientation and aspect ratio as room image.
2. Architecture not redesigned.
3. Every visible outlet/switch/intercom/thermostat/ceiling device remains in the same place; low outlets may be hidden by plausible furniture, but visible anchors cannot be moved or redrawn.
4. Moodboard art, lighting, furniture, and any explicitly shown material cues are represented without inventing a new floor.
5. No more than one minor moodboard category is omitted.
6. Furniture scale is physically plausible.
7. Clear route from door to kitchen/background.
8. No chair, plant, table, or lamp blocks circulation.
9. Pendant light is included if it is a dominant moodboard item and physically plausible.
10. Image would score at least 85/100 for layout preservation, moodboard match, realism, material transfer, space planning, and emotional mood.
`.trim();
}

export function buildCreativeGeminiPrompt() {
  return `
You are given two images.

Image 1 is the real room photo to edit.
Image 2 is the furniture moodboard and style reference.

Replace the room's furniture, decor, textiles, lighting mood, and movable styling with a coherent interior design inspired by the moodboard.

Keep the original room photo as the spatial source of truth:
- keep the same camera angle, perspective, orientation, crop, windows, doors, walls, ceiling, fixed kitchen/background, and major architecture;
- do not turn the result into a collage;
- do not create a different room.

Use the moodboard naturally:
- bring in the main sofa/seating language, accent chair or ottoman if present, rug/textile cues, coffee table, console or TV/storage language, wall art, small decor, plants, and warm emotional palette when they fit;
- if a collection product in the moodboard is visually distinctive, preserve that exact product identity instead of replacing it with a generic similar object;
- arrange the furniture like a real interior designer would, with believable scale and walking space;
- prioritize a beautiful, realistic, emotionally rich apartment photo over mechanically copying every object.

Make the final image look like a high-end real estate interior photograph: photorealistic materials, natural shadows, warm but believable light, correct scale, no warped furniture, no plastic-looking lights, no showroom over-gloss.
`.trim();
}

export function buildCandidatePrompt(brief: StagingBrief, variant: number) {
  const optionalSections = [
    ["Room anchors to preserve exactly", brief.roomAnchors],
    ["Exact collection products to match", brief.exactMatchProducts],
    ["Product identity rules", brief.productIdentityRules],
    ["Core moodboard items", brief.mustInclude],
    ["Optional only if space allows", brief.optionalFurniture],
    ["Omit first if room is tight", brief.omitIfTight],
    ["Furniture placement zones", brief.furniturePlacement],
    ["Circulation plan", brief.circulationPlan],
    ["Lighting plan", brief.lightingPlan],
    ["Scale rules", brief.scaleRules],
    ["Reject the image if", brief.rejectIf],
  ]
    .filter(([, values]) => Array.isArray(values) && values.length > 0)
    .map(([title, values]) => `${title}:\n${(values as string[]).map((item) => `- ${item}`).join("\n")}`)
    .join("\n\n");

  return `
Use the first reference image as the room to preserve. Use the second reference image as the furniture moodboard.

Render variant ${variant} of the same interior staging direction.

NON-NEGOTIABLE PHOTO EDIT LOCK:
- This is an edit of the original room photograph, not a newly imagined room.
- Preserve exact camera, crop, perspective, wall geometry, ceiling plane, door, kitchenette/background, baseboards, wall corners, and all fixed room anchors.
- Preserve every visible electrical outlet, switch plate, wall-mounted intercom/thermostat, recessed light, vent, detector, sprinkler, and exposed ceiling point in the same visible position.
- Do not move, erase, duplicate, blur, resize, or redraw fixed anchors. Low outlets may be naturally occluded by correctly scaled sofa/furniture, but cannot be moved to a new visible location.
- Do not add new ceiling vents/HVAC grilles/mechanical details or change the count/position/shape family of existing visible ceiling devices.
- Only edit/add: movable furniture, decor, wall art, moodboard lighting, and moodboard material accents that do not damage fixed anchors. Keep the original floor unless the moodboard explicitly supports a floor change.
- Decorative surface cues such as fluting, arches, or stone panels must stay shallow and localized on the preserved wall plane. Do not rebuild walls or change lens/perspective to accommodate them.

MOODBOARD COVERAGE LOCK:
- Extract and visibly represent all strong moodboard categories when physically possible.
- Include the dominant sofa, coffee table, textured art, pendant/accent lighting, marble/stone sconce or equivalent wall accent, ottoman/pouf if present, and a small plant/decor if present.
- Include the moodboard chair/ottoman/pouf category if visible; if it cannot be full-size, include a compact version that does not block circulation.
- If a category cannot fit as a full-size object, include a smaller but visible equivalent rather than silently dropping it.
- Missing two or more strong moodboard categories is a failed render.
- If the moodboard contains a distinctive collection product, match its exact silhouette and structure. Do not substitute a generic same-style item.
- If the moodboard sofa includes visible pillows or throws, include them unless there is a strong spatial reason not to.

Preserve exactly:
${brief.preserve.map((item) => `- ${item}`).join("\n")}

Replace or add:
${brief.replace.map((item) => `- ${item}`).join("\n")}

Furniture plan:
${brief.furniturePlan.map((item) => `- ${item}`).join("\n")}

Style:
${brief.style}

Emotional direction:
${brief.emotionalDirection}

Image model instruction:
${brief.renderPrompt}

Negative constraints:
${brief.negativeConstraints.map((item) => `- ${item}`).join("\n")}

${optionalSections}

Senior interior architect spatial override:
- The room image controls the floor plan. Keep the same orientation, camera, crop, shell, door, kitchenette/background, window/opening, ceiling, walls, switches/outlets, and fixed architectural details.
- Treat visible outlets/switches/intercom/thermostat/ceiling devices as location anchors. Wall decor must route around them. Low outlets may be hidden behind a real sofa, but must not be moved, duplicated, or redrawn on top of furniture.
- Do not create ceiling grilles, square HVAC vents, extra recessed lights, extra detectors, or extra sprinklers that are not clearly visible in the source room.
- Keep the door-to-kitchen/background circulation lane completely clear. No chair, ottoman, plant, table, floor lamp, or decor may sit in that route.
- The sofa must be fully visible, correctly scaled, and placed on the most usable wall/zone. Do not let it dominate the foreground or get cut by the frame.
- The sofa must use the baseboard, outlets, wall edge, and door height as scale references. Avoid a sofa that looks too small to be real or floating between anchor points.
- The sofa should not run nearly wall-to-wall. Keep plausible end clearance from the corner return, balcony side, and visible wall edges.
- The coffee table belongs inside the seating zone, not in the walking route.
- If the coffee table is an exact collection product, preserve its exact top shape, base geometry, thickness, and material read.
- Accent chair is optional. Include it only if it clearly fits outside the circulation lane; otherwise omit it.
- Ottoman/pouf from the moodboard should be included as a compact accent if it does not block circulation; otherwise use a smaller visible equivalent near the sofa.
- Plant must be small or medium, tucked to a side/corner or on a surface, and not taller than about 65 percent of the wall height.
- If the moodboard has a pendant/chandelier as a prominent item, include one above the seating or coffee table zone, but preserve existing ceiling devices and geometry.
- If the moodboard has marble/stone sconces or a stone slab, include the material cue as a wall sconce/accent or decor piece without covering fixed electrical devices.
- Transfer moodboard stone, marble, artwork, palette, and texture cues as surface/styling changes only. Keep the original floor unless a floor transfer is explicitly present in the moodboard. Do not change architecture.
- Rugs must read as rugs, not as floor grout or hard tile patterning.

The final image must look like a real interior photograph of the same room after staging. Keep the camera position, architectural shell, window placement, ceiling, walls, curtains, and fixed background unchanged. Do not zoom in, crop tighter, or make oversized foreground furniture. Keep the sofa fully visible and scaled for the room. Blend furniture with believable scale, perspective, shadows, reflections, texture, and lighting. Do not create a product collage. Do not redesign the architecture.
`.trim();
}

export function buildRankingPrompt(brief: StagingBrief) {
  return `
Score each generated candidate against the original room and moodboard.

Brief:
${JSON.stringify(brief, null, 2)}

Return only valid JSON:
{
  "scores": [
    {
      "id": "candidate-1",
      "preserveLayout": 0,
      "moodboardMatch": 0,
      "realism": 0,
      "furnitureLayout": 0,
      "emotionalMood": 0,
      "total": 0,
      "comments": "..."
    }
  ],
  "warnings": ["..."]
}

Rubric:
- preserveLayout: 0-30. Keeps the original room architecture, camera, windows, floor, ceiling, walls, and fixed background.
- moodboardMatch: 0-25. Matches furniture style, palette, material, and moodboard direction.
- realism: 0-20. Photorealistic lighting, shadows, perspective, materials, and no visible AI artifacts.
- furnitureLayout: 0-15. Furniture is placed logically, with plausible scale, clear circulation, no chair in walkway, no oversized plant, and correct use of optional furniture.
- emotionalMood: 0-10. The image carries a coherent emotional atmosphere and distinct style.

Reject harshly if the architecture changes, the camera changes, the room shell or lens feel drifts, fixed outlets/switches/intercom/thermostat/ceiling devices move or disappear, new ceiling grilles/vents/mechanical details appear, furniture looks pasted in, objects are distorted, the output ignores the moodboard, two or more moodboard categories are missing, a chair/plant blocks the door-to-kitchen path, a prominent moodboard pendant is missing without reason, the pendant looks plastic/toy-like, the plant/furniture/sofa scale is unrealistic, a hero collection product is replaced by a generic lookalike, a rug reads like hard tile/grout, localized wall cues disappear without reason, or required sofa pillows are missing.
`.trim();
}
