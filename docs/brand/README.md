# Brand

A magpie whose tail is a row of clips. The gaps are cuts, and the orange clip is the one that changed: orange means the same in the app.

| File                                                     | Use                                                      |
| -------------------------------------------------------- | -------------------------------------------------------- |
| [logo-light](logo-light.svg), [logo-dark](logo-dark.svg) | Name with the mark, for light and dark backgrounds       |
| [mark-light](mark-light.svg), [mark-dark](mark-dark.svg) | The mark alone, from 32 px up                            |
| [social-preview](social-preview.png)                     | GitHub's social preview, uploaded in repository settings |
| `LogoMark` in `packages/ui`                              | The mark inside the app                                  |
| `apps/desktop/build/icon.icns`                           | App icon                                                 |

The name is set in Schibsted Grotesk Bold and saved as outlines, so no font is needed.

## Rules

- Keep the mark's colours: ink, a grey belly and one orange clip. Only the app icon has an orange background, where the clip and the belly turn white.
- The bird looks right, towards the end of the film.
- Leave a quarter of the mark's height free around it.

## Changing the mark

The mark has one shape in several files. Change it in all of them: the SVG files here, `packages/ui/src/components/logo-mark.tsx`, and the icon.

`icon.icns` is made from two drawings in `apps/desktop/build`: `icon.svg` for 128 px and larger, and the simpler `icon-small.svg` for 16, 32 and 64 px. Render each size to PNG in an `.iconset` folder and run `iconutil -c icns`.
