export function materialIcon(name: string, size = 24): string {
  return `<span aria-hidden="true" style="font-family:'Material Symbols Rounded';font-weight:400;font-size:${size}px;line-height:1;display:inline-block;font-feature-settings:'liga';-webkit-font-smoothing:antialiased;user-select:none;font-variation-settings:'FILL' 0,'wght' 400,'GRAD' 0,'opsz' ${size};">${name}</span>`;
}
