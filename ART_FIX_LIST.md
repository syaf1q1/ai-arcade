# Art fix list

Problems found in the three image packs, checked file by file against `ART_ASSET_LIST.md`.
The fixed pack (32 files) is now in `frontend/art-src/` and exported to `frontend/public/art/`.

## Fixed

| Game | Files | Fix |
|---|---|---|
| Quiz | `vega_talking` | Now the same size and head height as `vega_idle` |
| Fridge Wars | all `kai_*` | Full body, grey hair and beard, white suit, clipboard; `kai_tasting` is the same scale; `kai_sad` reads as sad |
| Fridge Wars | `waiter_carry` | Full body on the feet line, holding the empty bowl. **Now used** in the game (the food is drawn into his bowl) |
| Fridge Wars | `hana_writing`, `mei_checking` | Full body, matching the idle poses |
| Fridge Wars | `ray_cooking` | Full body. Slightly smaller than `ray_idle`, so the export scales it by 1.062 |
| Fridge Wars | `waiter_walk1`, `waiter_walk2` | Re-drawn; edges are sharper than before |
| Mansion | all 20 suspect portraits | Same size and crop for all five suspects; the talking hand stays inside the frame |
| Mansion | `clara_sad`, `mira_sad` | Brown eyes, like their other poses |

## Still open (all low priority, nothing breaks)

| Game | File | Problem |
|---|---|---|
| Fridge Wars | `hana_writing`, `mei_checking`, `ray_cooking`, `waiter_carry`, walk frames | Upscaled from lower-resolution art, so the edges are a little soft |
| Fridge Wars | `waiter_walk1`, `waiter_walk2` | Close but not a perfectly matched walk cycle |
| Fridge Wars | `hana_*`, `mei_*`, `diner2_*` (the first pack) | Slightly soft edges |
| Fridge Wars | `kitchen_judge.png` | Optional, not made. The judge's table is drawn in code |
| Mansion | all 20 portraits | Drawn low in the frame (eyes at about 58 % instead of 40 %). The game crops the same square from all 20, so this doesn't show |
| Mansion | `victor_*` | Full beard instead of a goatee (optional) |
| Mansion | `mira_*` | Black dress instead of navy (optional) |
