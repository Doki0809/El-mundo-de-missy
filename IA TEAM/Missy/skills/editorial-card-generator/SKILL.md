---
name: editorial-card-generator
description: Transform text content into modern editorial-style HTML5 informational posters (multiple cards, support PNG export). Use cases: users need to create infographics, knowledge cards, social media posters, or mention keywords like "generate poster", "create cards", "information visualization".
allowed-tools: Read, Write
---

# Editorial Style Informational Poster Generator

## Task

Transform user-provided text content into a set of 3-6 high-aesthetic, magazine-style HTML5 informational posters (adaptively based on content).

## Design Specifications

### Core Style
- **Style**: Modern Editorial + Swiss Style (Swiss Internationalism)
- **Visual**: Order, high contrast, large typography, print media texture
- **Size**: Strictly locked to width: 600px, height: 800px (3:4 ratio)

### Color Scheme
- **Bg (Dark)**: #0a0a0a (CarBot black)
- **Bg (Light)**: #111111 (alternative dark)
- **Text (Primary)**: #ffffff (white)
- **Text (Secondary)**: #cccccc (light gray)
- **Accent**: #CC0000 (CarBot red)
- **Visual Rhythm**: Cards should have "dark-dark-accent-dark" or "dark-accent-dark" rhythmic variation

### Font Stack (CDN)
Include Google Fonts in HTML Head:
```html
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;700;900&family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
```

### Texture Requirements
- **SVG Noise**: Global overlay of feTurbulence noise with opacity 0.03~0.05, blend mode using multiply
- **Shadow**: Cards need unified deep shadow (0 25px 80px rgba(204, 0, 0, 0.2)), creating floating effect

## Pagination Logic

Analyze the word count and logical structure of the [Input Content] to automatically determine the number of cards (usually 3-6):

### Card 1: The Cover
- **Content**: Extracted main title + very short subtitle/tagline
- **Design**: Huge font size, minimalist, visual impact first — dark background, CarBot red accent
- **Key Elements**: Extra-large numbers/percentages, short powerful titles

### Card 2 ~ N-1: The Content
- **Splitting Principle**: Don't crowd! One core point/one chapter = one card
- **List Content**: Use "list layout" (01/02/03)
- **Deep Analysis**: Use "image-text mixed layout" (left text right decoration, or top text bottom summary)
- **Key Emphasis**: Must include a **Red Accent card** to showcase core data, quotes, or most important concepts

### Card N: The Outro
- **Content**: Concluding statement, CTA (Call to Action) — e.g. "Activa CarBot ahora" / "Agenda una demo"
- **Design**: More whitespace, CarBot red CTA button style, steady ending

## Output Requirements

### HTML Structure
1. Output a single HTML file containing all CSS/JS
2. Use Tailwind CSS + FontAwesome (CDN)
3. Layout: Use flex-wrap to arrange all cards horizontally
4. **CSS must add `flex-shrink: 0` to cards to prevent compression deformation**

### Required Features
- Integrate html2canvas library (CDN: `https://html2canvas.hertzen.com/dist/html2canvas.min.js`)
- Provide "Export All Cards" button:
  - Position: Fixed positioning in top-right corner
  - Style: CarBot red (#CC0000) button with download icon
  - Click to export each card as high-definition PNG (2x resolution)
  - Show export progress indicator
  - File naming format: `carbot-{topic}-card-{number}.png`

## Implementation Steps

1. **Analyze Content**: Extract key information, data points, core arguments
2. **Determine Card Count**: Decide 3-6 cards based on content length and structure
3. **Design Each Card**:
   - Card 1: Cover — dark background, CarBot red accent, bold title
   - Card 2-N-1: Content expansion, at least one red accent card for key stat
   - Card N: CTA card with "Activa CarBot ahora" or "Agenda una demo"
4. **Write HTML**:
   - Import Google Fonts (Oswald + Inter), Tailwind CSS, FontAwesome, html2canvas
   - Write complete CSS (including SVG noise, card styles, export button)
   - Implement all card HTML structures
   - Add JavaScript code for export functionality
5. **Output File**: Save as `output/cards-{topic}.html`

## Technical Reference

### SVG Noise Implementation
```html
<svg style="position: absolute; width: 0; height: 0">
  <filter id="noise">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4" stitchTiles="stitch"/>
  </filter>
</svg>
<!-- Apply in card -->
<svg style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; filter: url(#noise); opacity: 0.04;"></svg>
```

### Export Button Style
```css
.export-btn {
  position: fixed;
  top: 30px;
  right: 30px;
  background: #CC0000;
  color: #ffffff;
  border: none;
  padding: 14px 28px;
  font-size: 15px;
  font-weight: 700;
  font-family: 'Oswald', sans-serif;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  border-radius: 4px;
  cursor: pointer;
  box-shadow: 0 4px 20px rgba(204, 0, 0, 0.4);
  transition: all 0.3s ease;
  z-index: 1000;
}
```

### CarBot Brand Rules
- Background always dark: #0a0a0a or #111111
- Accent always #CC0000 — use for: highlights, separators, CTA buttons, key numbers
- Typography: Oswald for headlines (bold, uppercase), Inter for body
- Logo text "CARBOT" in Oswald 700, white, with red dot or underline
- Never use soft colors, gradients, or rounded aesthetics
- Energy: direct, bold, automotive — not soft or motivational

## Notes

- Maintain high contrast — dark background, white text, red accents
- Ensure text is clear and readable against dark backgrounds
- CarBot CTA approved phrases: "Activa CarBot ahora", "Agenda una demo", "Escríbenos hoy", "Link en bio"
- Export functionality must be stable and reliable, avoid memory leaks
- Code should be standardized and clean, easy to modify later
- Card content should not be crowded; negative space amplifies impact
