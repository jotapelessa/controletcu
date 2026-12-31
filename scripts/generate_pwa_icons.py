"""
Gera os ícones PWA do TCU Auditor em alta resolução com acabamento premium (Dourado #C5A059 + Marinho Escuro #0C0E12)
Gera nas pastas public/ e public/icons/ para garantir compatibilidade total com Chrome Android (WebAPK) e iOS Safari.
"""
from PIL import Image, ImageDraw, ImageFont
import os

def draw_tcu_icon(size, is_maskable=False):
    # Cria imagem RGBA
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Cores
    bg_color = (12, 14, 18, 255)       # #0C0E12
    card_bg = (15, 23, 42, 255)        # #0F172A
    gold_main = (197, 160, 89, 255)    # #C5A059
    gold_light = (230, 200, 130, 255)  # Dourado claro
    gold_dark = (150, 115, 55, 255)    # Dourado escuro

    # Área útil
    if is_maskable:
        # Maskable precisa de margem de segurança de ~20% (safe zone = 80%)
        draw.rectangle([0, 0, size, size], fill=bg_color)
        scale_factor = 0.72
    else:
        # Fundo completo sólido (requisito estrito do Chrome WebAPK para ícones do manifest)
        draw.rectangle([0, 0, size, size], fill=bg_color)
        margin = size * 0.04
        corner_r = size * 0.22
        draw.rounded_rectangle([margin, margin, size - margin, size - margin], radius=corner_r, fill=card_bg)
        draw.rounded_rectangle([margin, margin, size - margin, size - margin], radius=corner_r, outline=gold_dark, width=max(2, int(size * 0.015)))
        scale_factor = 0.82

    center_x = size / 2
    center_y = size / 2
    base_dim = size * scale_factor

    # Círculo ou Escudo interno com gradiente / anel
    ring_radius = (base_dim / 2) * 0.92
    ring_w = max(2, int(size * 0.02))
    draw.ellipse([center_x - ring_radius, center_y - ring_radius, center_x + ring_radius, center_y + ring_radius], outline=gold_main, width=ring_w)

    inner_ring_r = ring_radius * 0.94
    draw.ellipse([center_x - inner_ring_r, center_y - inner_ring_r, center_x + inner_ring_r, center_y + inner_ring_r], fill=bg_color if is_maskable else card_bg, outline=gold_dark, width=max(1, int(size * 0.008)))

    # Haste central da balança
    scale_y_top = center_y - base_dim * 0.28
    scale_y_bottom = center_y + base_dim * 0.30
    stem_w = max(3, int(size * 0.025))
    draw.rectangle([center_x - stem_w/2, scale_y_top, center_x + stem_w/2, scale_y_bottom], fill=gold_light)

    # Base da balança
    base_w = base_dim * 0.42
    base_h = max(3, int(size * 0.03))
    draw.rounded_rectangle([center_x - base_w/2, scale_y_bottom - base_h, center_x + base_w/2, scale_y_bottom], radius=base_h/2, fill=gold_main)

    # Topo (cruzeta horizontal)
    cross_w = base_dim * 0.60
    cross_h = max(3, int(size * 0.022))
    cross_y = scale_y_top + base_dim * 0.08
    draw.rectangle([center_x - cross_w/2, cross_y - cross_h/2, center_x + cross_w/2, cross_y + cross_h/2], fill=gold_main)

    # Pratos da balança
    plate_w = base_dim * 0.20
    plate_h = max(2, int(size * 0.018))
    wire_w = max(1, int(size * 0.009))

    # Esquerda
    left_x = center_x - cross_w * 0.45
    plate_y_left = cross_y + base_dim * 0.22
    draw.line([left_x, cross_y, left_x - plate_w * 0.4, plate_y_left], fill=gold_dark, width=wire_w)
    draw.line([left_x, cross_y, left_x + plate_w * 0.4, plate_y_left], fill=gold_dark, width=wire_w)
    draw.arc([left_x - plate_w/2, plate_y_left - plate_h, left_x + plate_w/2, plate_y_left + plate_h], start=0, end=180, fill=gold_light, width=max(2, int(size * 0.018)))

    # Direita
    right_x = center_x + cross_w * 0.45
    plate_y_right = cross_y + base_dim * 0.22
    draw.line([right_x, cross_y, right_x - plate_w * 0.4, plate_y_right], fill=gold_dark, width=wire_w)
    draw.line([right_x, cross_y, right_x + plate_w * 0.4, plate_y_right], fill=gold_dark, width=wire_w)
    draw.arc([right_x - plate_w/2, plate_y_right - plate_h, right_x + plate_w/2, plate_y_right + plate_h], start=0, end=180, fill=gold_light, width=max(2, int(size * 0.018)))

    # Diamante no topo
    diamond_s = base_dim * 0.04
    draw.polygon([
        (center_x, scale_y_top - diamond_s),
        (center_x + diamond_s, scale_y_top),
        (center_x, scale_y_top + diamond_s),
        (center_x - diamond_s, scale_y_top)
    ], fill=gold_light)

    # Texto TCU
    font_size = int(size * 0.13 * scale_factor)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf", font_size)
    except:
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", font_size)
        except:
            font = ImageFont.load_default()

    text = "TCU"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    text_y = center_y + base_dim * 0.08
    draw.text((center_x - tw / 2, text_y), text, font=font, fill=gold_light)

    return img

if __name__ == "__main__":
    os.makedirs("public/icons", exist_ok=True)

    # Ícones solicitados para o Chrome WebAPK nas duas localizações
    targets = [
        # Na raiz de public/ (especificação exata do WebAPK)
        (192, False, "public/icon-192x192.png"),
        (512, False, "public/icon-512x512.png"),
        (512, True, "public/icon-maskable-512x512.png"),
        (192, True, "public/icon-maskable-192x192.png"),

        # Em public/icons/ (para compatibilidade com URLs existentes)
        (192, False, "public/icons/icon-192x192.png"),
        (512, False, "public/icons/icon-512x512.png"),
        (512, True, "public/icons/icon-maskable-512x512.png"),
        (192, False, "public/icons/icon-192.png"),
        (192, True, "public/icons/icon-192-maskable.png"),
        (512, False, "public/icons/icon-512.png"),
        (512, True, "public/icons/icon-512-maskable.png"),
        (180, False, "public/icons/apple-touch-icon.png"),
        (32, False, "public/icons/favicon-32x32.png"),
    ]

    for size, is_mask, path in targets:
        icon = draw_tcu_icon(size, is_mask)
        icon.save(path, "PNG", optimize=True)
        print(f"Gerado: {path} ({size}x{size}, maskable={is_mask})")

    print("\nTodos os ícones PWA binários gerados com sucesso!")
