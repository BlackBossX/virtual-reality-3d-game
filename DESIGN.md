---
name: Kelaniya Campus Walk
description: A playful character lobby leading into an immersive campus walkthrough.
colors:
  menu-teal: "#075967"
  menu-cream: "#f8efd4"
  menu-peach: "#efb765"
  menu-ink: "#263b3a"
  choice-teal: "#124d55"
  choice-border: "#578b86"
  choice-active: "#f9e6bc"
  choice-active-ink: "#254b4c"
  forest-panel: "#16352f"
  game-foreground: "#f6f9f4"
  game-accent: "#d7ef97"
typography:
  display:
    fontFamily: "CampusDisplay, Georgia, serif"
    fontSize: "clamp(54px, 6.8vw, 108px)"
    fontWeight: 900
    lineHeight: 0.95
    letterSpacing: "-.04em"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    lineHeight: 1.5
  game-heading:
    fontFamily: "Georgia, serif"
    fontSize: "36px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-.025em"
rounded:
  game-control: "6px"
  game-panel: "8px"
  character-choice: "11px"
  menu-primary: "16px 11px 17px 12px"
spacing:
  compact: "12px"
  control: "16px"
  mobile-panel: "20px"
  header: "24px"
  page-edge: "30px"
components:
  button-primary:
    backgroundColor: "{colors.menu-peach}"
    textColor: "{colors.menu-ink}"
    rounded: "{rounded.menu-primary}"
    padding: "10px 26px"
  button-secondary:
    backgroundColor: "#316f70"
    textColor: "{colors.menu-cream}"
    padding: "10px 26px"
    rounded: "{rounded.menu-primary}"
  character-choice:
    backgroundColor: "{colors.choice-teal}"
    textColor: "#d4e7db"
    rounded: "{rounded.character-choice}"
    padding: "10px 14px"
  character-choice-active:
    backgroundColor: "{colors.choice-active}"
    textColor: "{colors.choice-active-ink}"
    rounded: "{rounded.character-choice}"
  game-control:
    backgroundColor: "{colors.forest-panel}"
    textColor: "{colors.game-foreground}"
    rounded: "{rounded.game-control}"
    padding: "10px 16px"
---

# Design System: Kelaniya Campus Walk

## Overview

**Creative North Star: "A playful campus adventure"**

The approved teal game-menu reference shapes the character lobby: a low-poly landscape, a faceted podium and the actual animated Quaternius characters. Warm, chunky actions and a tilted display title give the entrance a friendly game identity.

During exploration, the campus owns the viewport. Compact forest-green controls recede after starting and disappear in stereo.

**Key Characteristics:**
- Teal landscape with cream and golden peach actions.
- Live character previews before the map loads.
- Quiet, compact controls during exploration.

## Colors

### Primary
Menu teal provides the scene background and matching fog. Golden peach identifies the main lobby action; cream gives display text and the selected character a warm emphasis.

### Neutral
Dark teal supports inactive choices and the information drawer. Forest panel, pale foreground and lime action emphasis keep in-game help readable over outdoor imagery. Numbered character badges retain their individual character colors.

## Typography

CampusDisplay is the self-hosted Noto Serif Black face in `web/fonts`, with its license alongside it. The lobby title and chunky actions use this display family; supporting copy uses the system sans-serif stack. The title contracts to 49px on portrait screens and 40px on short portrait screens. Existing in-game headings use Georgia, paired with system sans-serif controls.

## Layout

Desktop places title and actions left and the character right, with a four-choice row across the lower screen. Portrait at 650px and below places the title above the preview, character selection and fixed bottom actions. Tablet and short-height rules tighten spacing and type; the information drawer scrolls independently.

In-game spacing uses 12, 16, 20, 24 and 30px steps. The entry panel collapses into Controls and scrolls within available height on smaller screens. Cardboard shows only an exit control and portrait orientation prompt.

## Elevation & Depth

The low-poly stage, palms and hills provide spatial depth. Lobby buttons have a beveled lower border and a soft shadow; the title has a downward teal text shadow. The information drawer casts a leftward shadow. The in-game panel uses a subdued ambient shadow over the campus.

## Shapes

The primary lobby button has asymmetric rounded corners, a slight tilt and a heavy lower edge. Character choices use rounded rectangular tiles with circular numbered badges. In-game controls retain small, regular corners.

## Components

- **Primary and secondary actions:** warm Play and muted teal How to play. Hover lifts the primary action; press moves it down. Loading disables Play and changes its label. CSS transitions stop for reduced-motion preferences.
- **Character choices:** four named buttons with numbered color badges. The active choice fills with cream and exposes `aria-pressed`; arrows and number keys also select. The selected character is remembered locally.
- **Preview controls:** Turn character rotates the live model; previous and next arrows cycle the choices. Loading and failure messages use a polite live status.
- **Information drawer:** a scrollable teal dialog with keyboard instructions and a return action.
- **In-game controls:** minimum 44px control height, visible lime focus rings, loading and sensor status, collapsible help and a return to character selection.

## Do's and Don'ts

### Do's
- Use the supplied character models for live previews.
- Keep selection visible through both color and pressed state.
- Keep exploration controls compact so the campus remains visible.

### Don'ts
- Do not carry the large lobby composition into the in-game controls.
- Do not replace the character preview with unrelated decorative imagery.

### Multiplayer surfaces

Menu social controls introduce Play with friends and explicit microphone enable/mute actions. The centered team setup dialog uses opaque forest surfaces and labeled name/code inputs. The waiting room reuses the teal/cream/peach palette: a copyable team code, four animated character slots, player readiness and microphone labels, and one warm ready action. Empty slots name their state. On phones the player slots form a two-column grid. Map team controls use an opaque compact lower-right panel; Cardboard keeps voice reachable through the M shortcut. Status and failure text stay on solid dark surfaces.
