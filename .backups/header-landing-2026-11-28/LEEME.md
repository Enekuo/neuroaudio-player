# Copia del menú de la landing (28-11-2026)

Para poder volver a cómo estaba el menú (header) de la portada antes de
hacerlo fijo al bajar.

## Cómo estaba

- El menú iba encima del hero, transparente, y se iba con la página al
  desplazarse (no se quedaba arriba).
- Entraba bajando 8 px al cargar la portada.

## Qué se cambió después

- Arriba del todo, igual que antes: transparente sobre el hero y se va con
  la página al bajar. Pasados 110 px (la segunda vuelta de la rueda del
  ratón), entra deslizándose desde arriba y se queda fijo, con fondo
  blanco, una línea y una sombra muy suaves, y más compacto (de 104 a 68 px
  a 1440 px). Al volver por encima de 110 px, vuelve a su sitio.
- En móvil, al bajar, cabe en una sola fila: logo más pequeño y, por debajo
  de 420 px, solo «Empezar gratis».
- Solo en la portada: las páginas legales usan el mismo menú, pero no fijo.

## Volver atrás

Copia estos tres archivos encima de los actuales:

- `NavLanding.tsx` → `src/components/landing/NavLanding.tsx`
- `HeroSection.tsx` → `src/components/landing/HeroSection.tsx`
- `landing-hero.css` → `src/styles/landing-hero.css`
