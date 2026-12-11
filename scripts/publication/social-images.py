"""Render Open Graph cards using the bundled Newsreader font and Pillow."""
import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

FONT_FILE = Path(__file__).with_name("Newsreader.ttf")
WIDTH, HEIGHT = 1200, 630
INK = "#143459"
PAPER = "#f4f6ef"


def font(size):
    return ImageFont.truetype(str(FONT_FILE), size, layout_engine=ImageFont.Layout.BASIC)


def lines_for(text, face, width):
    lines = []
    for word in text.split():
        if lines and face.getlength(lines[-1] + " " + word) <= width:
            lines[-1] += " " + word
        else:
            lines.append(word)
    return lines


def save_card(skill, output):
    image = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, 19, HEIGHT), fill=INK)
    draw.text((76, 64), "People Analytics AI Atlas", font=font(43), fill=INK, anchor="lt")
    draw.line((76, 130, 1124, 130), fill="#a4b7c8", width=2)
    draw.text((76, 178), skill["area"], font=font(33), fill="#49647c", anchor="lt")
    for size in range(84, 36, -2):
        face = font(size)
        lines = lines_for(skill["title"], face, 1040)
        if len(lines) * size <= 225 and all(face.getlength(line) <= 1040 for line in lines):
            break
    for index, line in enumerate(lines):
        draw.text((72, 254 + index * size), line, font=face, fill=INK, anchor="lt")
    draw.rectangle((19, 506, WIDTH, HEIGHT), fill=INK)
    grade = skill["grade"]
    strength = "Evidence grade " + grade if len(grade) == 1 else grade
    recommendation = strength + "  ·  " + skill["stance"]
    for size in range(40, 16, -1):
        face = font(size)
        if face.getlength(recommendation) <= 1048:
            break
    draw.text((76, 550), recommendation, font=face, fill="#ffffff", anchor="lt")
    image.save(output / "skills" / skill["id"] / "share.png", compress_level=9)


if __name__ == "__main__":
    output = Path(sys.argv[1])
    for skill in json.load(sys.stdin):
        save_card(skill, output)
