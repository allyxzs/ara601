#!/usr/bin/env python3
"""Gera assets/print.png e assets/demo.gif (820x460) do ARA 601.

Cena: dois armários de arquivo frente a frente com fichas espelhadas
(dados reais da demonstração) e, no GIF, a ficha novo-a.txt
atravessando o corredor do armário A para o B em 12 quadros.
Só PIL + fontes DejaVu do sistema; determinístico.
"""
import os

from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ASSETS = os.path.join(RAIZ, "assets")
W, H = 820, 460

SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SERIF_R = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def fonte(caminho, tamanho):
    return ImageFont.truetype(caminho, tamanho)


# (ficha A, ficha B, selo do corredor, cor do selo) — demo real, 6 linhas
LINHAS = [
    ("docs/relatorio.md", "docs/relatorio.md", "atualizar →", (46, 111, 142)),
    ("docs/orcamento.csv", "docs/orcamento.csv", "← atualizar", (176, 125, 43)),
    ("fotos/praia.jpg", "fotos/praia.jpg", "= igual", (125, 139, 116)),
    ("notas/ideias.txt", "notas/ideias.txt", "⚠ conflito", (163, 22, 33)),
    ("novo-a.txt", "— sem ficha —", "copiar →", (46, 111, 142)),
    ("— sem ficha —", "novo-b.txt", "← copiar", (176, 125, 43)),
]


def armario(d, x, cor, titulo, sub):
    d.rounded_rectangle([x, 96, x + 292, 398], radius=10, fill=cor,
                        outline=(30, 28, 24), width=3)
    d.text((x + 146, 112), titulo, font=fonte(SERIF, 19),
           fill=(240, 234, 214), anchor="mm")
    d.text((x + 146, 134), sub, font=fonte(SERIF_R, 12),
           fill=(213, 205, 178), anchor="mm")
    # gaveta: puxador de latão + porta-etiqueta
    d.rounded_rectangle([x + 109, 148, x + 183, 157], radius=4,
                        fill=(176, 141, 62), outline=(120, 92, 34))
    d.rectangle([x + 96, 163, x + 196, 181], fill=(239, 230, 204),
                outline=(154, 123, 52))
    d.text((x + 146, 172), "FICHAS", font=fonte(MONO, 11),
           fill=(60, 52, 36), anchor="mm")


def ficha(d, x, y, texto, vazia=False, destaque=False, largura=262):
    if vazia:
        d.rounded_rectangle([x, y, x + 262, y + 27], radius=3,
                            outline=(220, 212, 186), width=1)
        d.text((x + 12, y + 14), texto, font=fonte(MONO, 12),
               fill=(220, 212, 186), anchor="lm")
        return
    d.rounded_rectangle([x, y, x + largura, y + 27], radius=3,
                        fill=(251, 247, 234),
                        outline=(163, 22, 33) if destaque else (203, 191, 156),
                        width=2 if destaque else 1)
    d.rectangle([x, y, x + 5, y + 27], fill=(176, 141, 62))
    d.text((x + 13, y + 14), texto, font=fonte(MONO, 12.5),
           fill=(43, 43, 38), anchor="lm")


def cena(quadro=6, total=12):
    img = Image.new("RGB", (W, H), (58, 54, 48))
    d = ImageDraw.Draw(img)
    for x in range(0, W, 90):  # parede da sala de arquivo
        d.line([x, 0, x, H], fill=(55, 51, 45), width=2)
    d.text((W // 2, 30), "ARA 601 · Sincronizador de Arquivos",
           font=fonte(SERIF, 25), fill=(232, 223, 200), anchor="mm")
    d.text((W // 2, 58), "dois armários frente a frente, fichas espelhadas",
           font=fonte(SERIF_R, 14), fill=(201, 191, 164), anchor="mm")
    d.text((W // 2, 80), "10 caminhos · 6 ações · 2 conflitos · 3450 bytes a copiar",
           font=fonte(MONO, 12.5), fill=(216, 205, 170), anchor="mm")

    armario(d, 36, (87, 99, 79), "ARMÁRIO A", "notebook · 8 arquivos")
    armario(d, 492, (71, 88, 106), "ARMÁRIO B", "pasta local montada · 7 arquivos")

    y0, passo = 192, 34
    for i, (fa, fb, selo, cor) in enumerate(LINHAS):
        y = y0 + i * passo
        ficha(d, 51, y, fa, vazia=fa.startswith("—"))
        ficha(d, 507, y, fb, vazia=fb.startswith("—"))
        d.rounded_rectangle([340, y + 2, 480, y + 25], radius=11, fill=cor)
        d.text((410, y + 14), selo, font=fonte(MONO_B, 11.5),
               fill=(255, 248, 230), anchor="mm")

    # ficha viajante: novo-a.txt atravessa o corredor (linha 5)
    t = quadro / max(total - 1, 1)
    vx = int(51 + t * (507 + 104 - 51))
    vy = y0 + 4 * passo - int(26 * 4 * t * (1 - t))  # arco leve
    if 0 < quadro < total - 1:
        ficha(d, vx, vy, "novo-a.txt 280 B", destaque=True, largura=158)
    elif quadro == total - 1:
        ficha(d, 507, y0 + 4 * passo, "novo-a.txt", destaque=True)

    d.text((W // 2, 424),
           "manual com base de três vias · conflitos só listados · offline, sem credenciais",
           font=fonte(SERIF_R, 13), fill=(169, 158, 128), anchor="mm")
    d.text((W // 2, 444), "127.0.0.1:6010 · TypeScript, zero dependências",
           font=fonte(MONO, 11.5), fill=(140, 132, 108), anchor="mm")
    return img


def main():
    os.makedirs(ASSETS, exist_ok=True)
    cena(6).save(os.path.join(ASSETS, "print.png"))
    quadros = [cena(i) for i in range(12)]
    quadros[0].save(
        os.path.join(ASSETS, "demo.gif"),
        save_all=True,
        append_images=quadros[1:],
        duration=140,
        loop=0,
    )
    print("assets/print.png e assets/demo.gif (820x460, 12 quadros) gerados")


if __name__ == "__main__":
    main()
