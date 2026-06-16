# Moodboard Analysis Schema

Use this schema to extract a complete staging inventory from the moodboard.

## Required Output

```json
{
  "styleSummary": {
    "primaryStyle": "Japandi | soft contemporary | modern organic | minimal | luxury | other",
    "moodWords": ["warm", "serene", "tactile"],
    "palette": ["cream", "taupe", "warm wood"],
    "materialLanguage": ["boucle", "oak", "travertine", "marble", "linen"]
  },
  "inventory": [
    {
      "category": "sofa | chair | ottoman | coffee_table | side_table | console | rug | floor_finish | pendant | sconce | art | plant | decor | material_sample",
      "description": "curved cream boucle sofa",
      "visualPriority": "primary | secondary | accent",
      "mustInclude": true,
      "literalness": "literal | close_equivalent | style_only",
      "scaleGuidance": "full-size | compact | surface accent | wall accent",
      "placementGuidance": "long wall, seating zone, corner, ceiling over coffee table"
    }
  ],
  "coverageRequirements": {
    "mustInclude": ["dominant sofa", "coffee table", "signature lighting"],
    "includeIfPossible": ["ottoman", "plant", "sconce"],
    "styleOnly": ["palette swatches", "texture samples"],
    "omitIfTight": ["accent chair", "large plant", "side table"]
  },
  "negativeStyleConstraints": [
    "do not make it glossy luxury if moodboard is soft organic",
    "do not drop small signature items such as sconces or ottomans"
  ]
}
```

## Extraction Rules

- Inventory every visible category, including small signature items.
- Do not confuse a material sample with a furniture object.
- Decide whether each item is literal, close-equivalent, or style-only.
- A moodboard with labels is still visual evidence; parse labels but verify against the image.
- If a category cannot fit as a full object, request a smaller visible equivalent.

## Coverage Guidance

For a strong output, preserve at least one visible representative from each major group:

- main seating;
- table/surface;
- floor or rug/material cue;
- lighting;
- art or wall feature;
- plant/decor;
- palette/material texture.

Treat missing two or more groups as a failed render even if the image looks attractive.

## Common Moodboard Failures

- Sofa and coffee table appear, but ottoman/sconce/plant vanish.
- Palette transfers, but material identity disappears.
- Pendant becomes generic ceiling light.
- Marble/stone sample becomes random wall panel.
- Art is hallucinated instead of matching shape/texture.
