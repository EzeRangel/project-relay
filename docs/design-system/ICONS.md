# Iconos

## Decisión

Relay usa **Solar Icons** a través de `@solar-icons/react`, curado en
`components/ui/icons.tsx`.

Solar es el reemplazo más cercano a **Jelly** de Font Awesome, que no se puede
usar porque es un pack **Pro+**. Ambos comparten lo que hace reconocible a
Jelly:

- Esquinas construidas con superelipses (squircle), no con radios comunes.
- Lienzo de 24px con retícula viva de 20px, así que el glifo respira y se
  siente ligeramente inflado.
- Estilos outline, duotone y fill para el mismo dibujo.

Solar agrega dos estilos más (`linear` y `broken`) y cubre 1,692 iconos.

## Alternativas evaluadas

| Pack | Licencia | A favor | En contra |
| --- | --- | --- | --- |
| **Solar** (elegido) | Iconos CC BY 4.0; código MIT | Squircle real, retícula 20/24, 6 estilos, paquete React tree-shakeable | La licencia CC BY exige atribución visible |
| Font Awesome Jelly | Pro+ | Es la referencia estética | Requiere suscripción; no se puede usar |
| MingCute | Apache 2.0 | Amable, 4,526 iconos, línea y relleno | Esquinas redondeadas, no squircle; algunos glifos muy detallados a 16px |
| Phosphor | MIT | Duotone, 9,161 variantes, muy buena cobertura | Geometría más geométrica que blanda; canvas de 256 |
| Hugeicons (free) | MIT | 6,114 iconos, trazo redondeado | Trazo base de 1.5px; el set free no trae duotone y algunos nombres no coinciden con el concepto |
| Iconoir | MIT | 1,671 iconos, sólidos incluidos | Trazo de 1.5px y menos variedad de estilos |
| Streamline Plump | Free con atribución | Estilo amable y voluminoso | Su licencia free excluye integrar los assets en la interfaz de una app |

La comparación visual de los mismos conceptos en cada familia quedó fuera del
repo a propósito; la referencia viva es `/design`, sección **Iconos**.

## Estilos y reglas

| Estilo | Uso | Notas |
| --- | --- | --- |
| `outline` | Default de la interfaz | Equivale a 2px. No acepta `strokeWidth` porque es un contorno relleno |
| `line-duotone` | Bloques editoriales: problema, estados vacíos, onboarding | Trazo de 2px con segunda capa al 50%. A 24px se pierde; úsalo desde 32px |
| `solid` | Solo sobre un relleno de color | Ejemplo: la palomita dentro del círculo salvia de pago confirmado |

- Tamaños permitidos: 16, 20, 24, 32 y 40px. El glifo ocupa 20/24 del tamaño,
  así que un icono de 24px se ve como uno de 20px de Lucide.
- No pongas iconos sueltos dentro de un cuadro de color decorativo. El color
  con relleno se reserva para estados (salvia = pagado, coral = error).
- Todo icono decorativo va con `aria-hidden`. Si comunica algo por sí solo,
  necesita texto visible o `alt`.

## Cómo agregar uno

1. Busca el nombre en <https://solar-icons.dev/icons>.
2. Expórtalo desde `components/ui/icons.tsx` con el estilo que corresponda:

```tsx
export { ClockCircleIcon } from "@solar-icons/react/outline/clock-circle";
```

3. Consúmelo desde ahí, no desde `@solar-icons/react` en rutas o componentes.

## Atribución

Los iconos son de **Solar Icons** por **480 Design**, bajo
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El código del
paquete es MIT, de Hakim Saoudi. La atribución visible está en el pie del home
y debe conservarse en cualquier superficie pública.
